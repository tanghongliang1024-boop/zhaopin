import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { Client } from 'pg';
// @ts-expect-error Isolated real PostgreSQL infrastructure is a Node ESM helper.
import { startDatabase } from '../../scripts/test/local-db.mjs';
import type { Evidence, GrowthRecord, Profile } from '../../src/contracts/growth';

const port=55435,a='00000000-0000-4000-8000-000000000001',b='00000000-0000-4000-8000-000000000002';
let db:Awaited<ReturnType<typeof startDatabase>>;
const base=():Profile=>({stage:'university',education:'unknown',major:'',term:'2026-秋',goals:[{careerId:'software-development',regionCodes:['430100']}],travel:'unknown',shifts:'unknown',evidence:[],taskStates:{},taskNotes:{}});
const evidence=(overrides:Partial<Evidence>={}):Evidence=>({requirementId:'dev-code',state:'has',title:'独立QA合成成果',note:'设计正常输入和边界输入，执行测试并记录预期与实际结果以及个人贡献。',url:'',date:'2026-01-01',...overrides});
async function connection(user=a){
  const c=new Client({host:'127.0.0.1',port,user:'authenticator',password:'synthetic-local-test-only',database:'postgres'});await c.connect();await c.query('begin');await c.query('set local role authenticated');
  await c.query("select set_config('request.jwt.claims',$1,true)",[JSON.stringify({sub:user,role:'authenticated',email:`${user}@example.test`,is_anonymous:false})]);return c;
}
async function query(sql:string,values:unknown[]=[],user=a){
  const c=await connection(user);try{const r=await c.query(sql,values);await c.query('commit');return r.rows;}catch(e){await c.query('rollback');throw e;}finally{await c.end();}
}
const save=async(p:unknown,revision=0,user=a):Promise<GrowthRecord> => (await query('select public.save_growth_profile($1::jsonb,$2,true) as value',[JSON.stringify(p),revision],user))[0].value;
const read=async(user=a):Promise<GrowthRecord> => (await query('select public.read_growth_profile() as value',[],user))[0].value;
const remove=async(revision=0,user=a):Promise<GrowthRecord> => (await query('select public.delete_growth_profile($1) as value',[revision],user))[0].value;

beforeAll(async()=>{db=await startDatabase(port);await db.migrate();});
beforeEach(async()=>{await db.client.query('truncate growth_private.versions,growth_private.profiles cascade');});
afterAll(async()=>{if(db)await db.stop();});

describe('independent QA: real PostgreSQL permissions, history and deletion',()=>{
  test.each([
    'select public.save_growth_profile($1::jsonb,0)',
    'select public.save_growth_profile($1::jsonb,0,false)',
  ])('FR-006 explicit privacy consent is required: %s',async sql=>{
    const outcome=await query(sql,[JSON.stringify(base())]).then(()=>({accepted:true,code:''}),(error:{code:string})=>({accepted:false,code:error.code}));
    expect(outcome).toEqual({accepted:false,code:'42501'});expect((await read()).current).toBeNull();
  });
  test('FR-006/015 consent version and server time remain private and are erased on deletion',async()=>{
    const saved=await save(base());
    const row=(await db.client.query('select privacy_consent_version,privacy_consented_at from growth_private.profiles where user_id=$1',[a])).rows[0];
    expect(row.privacy_consent_version).toBe('growth-privacy-2026-12-v1');expect(row.privacy_consented_at).toBeInstanceOf(Date);
    expect(JSON.stringify(saved)).not.toContain('privacy_consent_version');expect(JSON.stringify(saved)).not.toContain('privacy_consented_at');
    expect(saved.current?.assessment.engineVersion).toBe('growth-rules-1.0.0');
    await remove(saved.revision);
    expect((await db.client.query('select privacy_consent_version,privacy_consented_at from growth_private.profiles where user_id=$1',[a])).rows[0]).toEqual({privacy_consent_version:null,privacy_consented_at:null});
  });
  test('FR-006 runs as a non-owner, non-bypass role and RLS is active',async()=>{
    const rows=await query("select current_user as role,rolsuper,rolbypassrls from pg_roles where rolname=current_user");
    expect(rows[0]).toEqual({role:'authenticated',rolsuper:false,rolbypassrls:false});
    const tables=await db.client.query("select relname,relrowsecurity from pg_class where oid in ('growth_private.profiles'::regclass,'growth_private.versions'::regclass)");
    expect(tables.rows).toHaveLength(2);expect(tables.rows.every((r:{relrowsecurity:boolean})=>r.relrowsecurity)).toBe(true);
  });
  test('FR-006 A cannot overwrite B by inserting a forged owner, or mutate historical snapshots',async()=>{
    const saved=await save(base());await save(base(),0,b);
    await expect(query('insert into growth_private.profiles(user_id,profile) values($1,$2::jsonb)',[b,JSON.stringify(base())])).rejects.toBeDefined();
    expect(await query('select * from growth_private.versions where user_id=$1',[b])).toEqual([]);
    await expect(query("update growth_private.versions set snapshot='{}'::jsonb where user_id=$1",[a])).rejects.toBeDefined();
    await expect(query("insert into growth_private.versions(user_id,revision,snapshot) values($1,999,'{}')",[a])).rejects.toBeDefined();
    expect(await read()).toEqual(saved);
  });
  test('FR-005/011 retries do not create or mutate historical snapshots',async()=>{
    const p=base(),first=await save(p);p.major='软件工程';const second=await save(p,first.revision);
    const duplicate=await save(p,first.revision);expect(duplicate).toEqual(second);expect(duplicate.history).toHaveLength(2);
    expect(duplicate.history.find(s=>s.revision===first.revision)).toEqual(first.current);
    expect(duplicate.current?.assessment.items.every(i=>i.state==='unknown')).toBe(true);
  });
  test.each(['\u00a0','\u3000','\t\n'])('FR-007/010 server rejects whitespace-only has evidence (%j)',async space=>{
    const p=base();p.evidence=[evidence({title:space,note:space.repeat(30)})];
    await expect(save(p)).rejects.toMatchObject({code:'22023'});expect((await read()).current).toBeNull();
  });
  test('FR-003 server rejects a major over the PRD 100-character maximum',async()=>{
    const p=base();p.major='学'.repeat(101);await expect(save(p)).rejects.toMatchObject({code:'22023'});
  });
  test('FR-010 Unicode title maximum and short explanation follow character counts',async()=>{
    const p=base();p.evidence=[evidence({title:'🙂'.repeat(100),note:'🙂'.repeat(10)})];const result=await save(p);
    expect(result.current?.assessment.items.find(i=>i.requirementId==='dev-code')?.state).toBe('unknown');
    p.evidence=[evidence({title:'🙂'.repeat(101)})];await expect(save(p,result.revision)).rejects.toMatchObject({code:'22023'});
  });
  test('FR-010 future occurrence dates and invalid calendar days cannot persist',async()=>{
    for(const date of ['9999-12-31','2026-02-30']){const p=base();p.evidence=[evidence({date})];await expect(save(p)).rejects.toBeDefined();}
    expect((await read()).current).toBeNull();
  });
  test('FR-006/009 wrong career-to-requirement task keys reject while old-term completion remains',async()=>{
    const bad=base();bad.taskStates['growth-2026-12-v1|2026-秋|software-development|qa-design']='done';await expect(save(bad)).rejects.toMatchObject({code:'22023'});
    const p=base(),key='growth-2026-12-v1|2026-秋|software-development|dev-code';p.term='2027-春';p.taskStates[key]='done';p.taskNotes[key]='旧学期完成事实';const result=await save(p);
    expect(result.current?.profile.taskStates[key]).toBe('done');expect(result.current?.profile.taskNotes[key]).toBe('旧学期完成事实');
    expect(result.current?.assessment.tasks.every(t=>t.status==='todo'&&t.id.includes('|2027-春|'))).toBe(true);
  });
  test('FR-015 deleting before the first delayed save creates a tombstone that rejects revision zero',async()=>{
    const removed=await remove(0);expect(removed.deleted).toBe(true);
    await expect(save(base(),0)).rejects.toMatchObject({code:'40001'});
    expect((await read()).current).toBeNull();
  });
  test('FR-015 a save queued behind deletion cannot resurrect an existing profile',async()=>{
    const first=await save(base()),deleter=await connection(),writer=await connection();
    try{
      await deleter.query('select public.delete_growth_profile($1)',[first.revision]);
      const changed=base();changed.major='迟到旧请求';
      const pending=writer.query('select public.save_growth_profile($1::jsonb,$2,true)',[JSON.stringify(changed),first.revision]);
      const rejection=expect(pending).rejects.toMatchObject({code:'40001'});
      await deleter.query('commit');await rejection;await writer.query('rollback');
    }finally{await deleter.end();await writer.end();}
    const result=await read();expect(result.deleted).toBe(true);expect(result.current).toBeNull();expect(result.history).toEqual([]);
  });
  test('FR-015 deliberate rebuilding uses the deletion revision and does not restore old history',async()=>{
    const first=await save({...base(),major:'old-private-value'}),removed=await remove(first.revision);const fresh=await save(base(),removed.revision);
    expect(fresh.current?.profile.major).toBe('');expect(fresh.history).toHaveLength(1);expect(JSON.stringify(fresh)).not.toContain('old-private-value');
    await expect(save({...base(),major:'stale'},first.revision)).rejects.toMatchObject({code:'40001'});
  });
});
