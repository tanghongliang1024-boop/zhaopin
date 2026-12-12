import { beforeAll, afterAll, expect, test } from 'vitest';
import { Client } from 'pg';
import { overlappingWrites } from '../fixtures/overlapping-writes';
// @ts-expect-error Test infrastructure is a Node ESM helper, not domain code.
import { startDatabase } from '../../scripts/test/local-db.mjs';
import type { Profile } from '../../src/contracts/growth';
let db: Awaited<ReturnType<typeof startDatabase>>;
const a='00000000-0000-4000-8000-000000000001', b='00000000-0000-4000-8000-000000000002';
const base=():Profile=>({stage:'university',education:'unknown',major:'',term:'2026-秋',goals:[{careerId:'software-development',regionCodes:['430100']}],travel:'unknown',shifts:'unknown',evidence:[],taskStates:{},taskNotes:{}});
async function asUser(user:string, sql:string, values:unknown[]=[]) {
  const c=new Client({host:'127.0.0.1',port:55433,user:'authenticator',password:'synthetic-local-test-only',database:'postgres'});await c.connect();
  try {await c.query('begin');await c.query('set local role authenticated');await c.query("select set_config('request.jwt.claims',$1,true)",[JSON.stringify({sub:user,role:'authenticated',email:`${user}@example.test`,is_anonymous:false})]);const r=await c.query(sql,values);await c.query('commit');return r.rows;} catch(e){await c.query('rollback');throw e;}finally{await c.end();}
}
beforeAll(async()=>{db=await startDatabase(55433);await db.migrate();});
afterAll(async()=>{if(db) await db.stop();});
test('FR-005/007 真PostgreSQL保存并生成权威四态与不可变历史',async()=>{
  const saved=(await asUser(a,'select public.save_growth_profile($1::jsonb,0,true) as value',[JSON.stringify(base())]))[0].value;
  expect(saved.revision).toBe(1);expect(saved.current.assessment.items.map((i:{state:string})=>i.state)).toEqual(['unknown','unknown','unknown']);expect(saved.history).toHaveLength(1);
  const reread=(await asUser(a,'select public.read_growth_profile() as value'))[0].value;expect(reread).toEqual(saved);
  const duplicate=(await asUser(a,'select public.save_growth_profile($1::jsonb,0,true) as value',[JSON.stringify(base())]))[0].value;expect(duplicate.revision).toBe(1);
});
test('FR-006 A/B所有私人载荷隔离、匿名拒绝、历史不能篡改',async()=>{
  expect((await asUser(b,'select public.read_growth_profile() as value'))[0].value.current).toBeNull();
  expect(await asUser(b,'select * from growth_private.profiles where user_id=$1',[a])).toEqual([]);
  expect(await asUser(b,'select * from growth_private.versions where user_id=$1',[a])).toEqual([]);
  await expect(asUser(b,'update growth_private.profiles set user_id=$1 where user_id=$2',[a,b])).rejects.toBeDefined();
  await expect(asUser(a,"update growth_private.versions set snapshot='{}' where user_id=$1",[a])).rejects.toBeDefined();
  await db.client.query('set role anon');try {await expect(db.client.query('select public.read_growth_profile()')).rejects.toBeDefined();} finally {await db.client.query('reset role');}
});
test('FR-005 相同revision并发只能一个提交，另一个明确冲突',async()=>{
  const one=base(),two=base();one.major='计算机';two.major='软件工程';
  const save=(profile:Profile)=>asUser(a,'select public.save_growth_profile($1::jsonb,1,true) as value',[JSON.stringify(profile)]);
  const results=await overlappingWrites(db.client,a,'growth',[()=>save(one),()=>save(two)]);
  expect(results.filter(r=>r.status==='fulfilled')).toHaveLength(1);const fail=results.find(r=>r.status==='rejected');expect(fail?.status==='rejected'&&fail.reason.code).toBe('40001');
  const saved=(await asUser(a,'select public.read_growth_profile() as value'))[0].value;
  expect(saved.revision).toBe(2);
  const winner=results[0]!.status==='fulfilled'?one:two;
  expect(saved.current.profile.major).toBe(winner.major);
  expect(saved.history).toHaveLength(2);
  expect((await save(winner))[0].value).toEqual(saved);
});
test('FR-004/006 客户端伪造字段和错关联被服务端拒绝，版本不增长',async()=>{
  for(const malicious of [{...base(),assessment:{items:[{state:'met'}]}},{...base(),goals:[{careerId:'software-development',regionCodes:['999999']}]},{...base(),evidence:[{requirementId:'qa-design',state:'has',title:'',note:'',url:'javascript:alert(1)',date:''}]}]) await expect(asUser(a,'select public.save_growth_profile($1::jsonb,2,true)',[JSON.stringify(malicious)])).rejects.toBeDefined();
  expect((await asUser(a,'select public.read_growth_profile() as value'))[0].value.revision).toBe(2);
});
test('FR-015 删除清除当前历史，迟到保存不复活；其他用户不受影响',async()=>{
  await asUser(b,'select public.save_growth_profile($1::jsonb,0,true)',[JSON.stringify(base())]);
  const removed=(await asUser(a,'select public.delete_growth_profile(2) as value'))[0].value;
  expect(removed).toEqual({revision:3,deleted:true,current:null,history:[]});
  await expect(asUser(a,'select public.save_growth_profile($1::jsonb,2,true)',[JSON.stringify(base())])).rejects.toMatchObject({code:'40001'});
  expect((await asUser(a,'select public.delete_growth_profile(2) as value'))[0].value).toEqual(removed);
  expect((await asUser(b,'select public.read_growth_profile() as value'))[0].value.current).not.toBeNull();
  expect((await db.client.query('select snapshot from growth_private.versions where user_id=$1',[a])).rows).toEqual([]);
  expect((await db.client.query('select profile,assessment from growth_private.profiles where user_id=$1',[a])).rows[0]).toEqual({profile:null,assessment:null});
});
