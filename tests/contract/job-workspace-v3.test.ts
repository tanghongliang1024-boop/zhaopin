import { beforeAll, beforeEach, afterAll, expect, test } from 'vitest';
import { randomUUID } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { Client } from 'pg';
import { overlappingWrites } from '../fixtures/overlapping-writes';
// @ts-expect-error Local, disposable PostgreSQL/PostgREST fixture.
import { startApi, tokenFor } from '../../scripts/test/api-server.mjs';
import { a, b } from '../integration/v2-fixtures';
import { profile, release } from '../integration/v2-fixtures';

let api: Awaited<ReturnType<typeof startApi>>;
beforeAll(async () => { api = await startApi({pgPort:55721,apiPort:55722}); });
beforeEach(async () => {
  await api.db.client.query('truncate job_private.owners,job_private.postings,job_private.posting_reviews,job_private.report_history,job_private.operators cascade');
});
afterAll(async () => { if (api) await api.stop(); });
async function rpc(name:string, args:object={}, user:string|null=a) {
  return fetch(api.url+'/rpc/'+name, {method:'POST',headers:{'Content-Type':'application/json',...(user?{Authorization:'Bearer '+tokenFor(user)}:{})},body:JSON.stringify(args)});
}
const write=(command:object, rev:number, user=a, id=randomUUID()) => rpc('mutate_job_workspace_v3',{p_command:command,p_expected_revision:rev,p_command_id:id},user);
async function value(r:Response) { const data=await r.json(); expect(r.status,JSON.stringify(data)).toBe(200); return data; }
async function seed() {
  await api.db.client.query("insert into job_private.postings(job_id,batch,version,published_at,terms) values ('one','2027','v1','2026-01-01','{\"title\":\"original\",\"careerIds\":[\"software-development\"],\"regionCodes\":[\"430100\"]}') on conflict do nothing");
}
async function seedUpdate() {
  await api.db.client.query("insert into job_private.postings values ('one','2027','v2','2026-02-01','{\"title\":\"amended\",\"careerIds\":[\"software-development\"],\"legacyKeys\":[\"historical\"]}') on conflict do nothing");
}
test('a permanent account reads an empty workspace; anonymous requests cannot read',async()=>{
  expect(await value(await rpc('read_job_workspace_v3'))).toMatchObject({revision:0,applications:[],statsConsent:false,outcome:null,growthLink:null});
  expect((await rpc('read_job_workspace_v3',{},null)).ok).toBe(false);
  await seed();
  expect((await write({type:'job.view',jobId:'one',batch:'2027'},0)).ok).toBe(true);
  expect((await api.db.client.query('select count(*)::int n from job_private.receipts')).rows[0].n).toBe(0);
});
test('A05/A06 concurrent adds and first confirmation preserve one authoritative snapshot',async()=>{
  await seed();
  const add={type:'application.add',jobId:'one',batch:'2027'};
  const results=await overlappingWrites(api.db.client,a,'first-application',[()=>write(add,0),()=>write(add,0)]);
  const [first,second]=await Promise.all(results.map(result=>{
    if(result.status==='rejected')throw result.reason;
    return value(result.value);
  }));
  expect([first.revision,second.revision]).toEqual([1,1]);
  expect(first.applications).toHaveLength(1); expect(first.applications[0].id).toBe(second.applications[0].id);
  const id=first.applications[0].id, key=randomUUID();
  const cmd={type:'application.update',id,stage:'已投递',confirmCurrent:true,version:'v1',intent:'深圳',reason:'可轮班'};
  const confirmed=await value(await write(cmd,first.revision,a,key));
  expect(confirmed.applications[0].snapshot).toMatchObject({terms:{title:'original'},applicationTermsRetained:true,version:'v1',reason:'可轮班',intent:'深圳'});
  expect((await value(await write(cmd,first.revision,a,key))).revision).toBe(confirmed.revision);
  expect((await api.db.client.query(
    'select id,job_id,batch,attempt,snapshot from job_private.applications where user_id=$1',[a]
  )).rows).toEqual([{id,job_id:'one',batch:'2027',attempt:1,snapshot:confirmed.applications[0].snapshot}]);
  await seedUpdate();
  const edited=await value(await write({type:'application.update',id,stage:'面试',interviewAt:'2026-12-08T10:00'},confirmed.revision));
  expect(edited.applications[0].snapshot).toEqual(confirmed.applications[0].snapshot);
  const erased=await value(await write({type:'application.update',id,stage:'面试',reason:''},edited.revision));
  expect(erased.applications[0].snapshot).not.toHaveProperty('reason');
  expect(erased.applications[0].snapshot.terms).toEqual(confirmed.applications[0].snapshot.terms);
  expect((await write({type:'application.update',id,stage:'已结束'},0,b)).ok).toBe(false);
  expect((await value(await rpc('read_job_workspace_v3',{},b))).applications).toEqual([]);
  const again=await value(await write({...add,again:true},erased.revision));expect(again.applications).toHaveLength(2);
  expect(again.applications[0]).toEqual(erased.applications[0]);
  expect(again.applications[1]).toMatchObject({jobId:'one',batch:'2027',attempt:2,stage:'待投递'});
  expect(again.applications[1].id).not.toBe(id);
});
test('A05/R07 same job in two batches has separate applications, confirmations and retries',async()=>{
  await seed();
  await api.db.client.query(`insert into job_private.postings(job_id,batch,version,published_at,terms)
    values ('one','2028','v1','2026-01-01','{"title":"later batch","careerIds":["software-development"]}')`);
  const add={type:'application.add',jobId:'one',batch:'2027'};
  const next={...add,batch:'2028'};
  const firstKey=randomUUID(), nextKey=randomUUID();
  const first=await value(await write(add,0,a,firstKey));
  const one=first.applications[0].id;
  expect((await write(next,1,a,firstKey)).status).toBe(409);
  const second=await value(await write(next,1,a,nextKey));
  expect(second.applications).toHaveLength(2);
  const two=second.applications.find((x:{batch:string})=>x.batch==='2028').id;
  expect(two).not.toBe(one);
  const confirm=(id:string)=>({type:'application.update',id,stage:'已投递',confirmCurrent:true,version:'v1'});
  const confirmKey=randomUUID();
  await value(await write(confirm(one),2,a,confirmKey));
  const confirmed=await value(await write(confirm(two),3));
  expect(confirmed.revision).toBe(4);
  expect(confirmed.applications).toMatchObject([
    {id:one,jobId:'one',batch:'2027',attempt:1,snapshot:{version:'v1',terms:{title:'original'}}},
    {id:two,jobId:'one',batch:'2028',attempt:1,snapshot:{version:'v1',terms:{title:'later batch'}}}
  ]);
  expect(await value(await write(add,0,a,firstKey))).toEqual(confirmed);
  expect(await value(await write(next,1,a,nextKey))).toEqual(confirmed);
  expect(await value(await write(confirm(one),2,a,confirmKey))).toEqual(confirmed);
  expect(await value(await rpc('read_job_workspace_v3'))).toEqual(confirmed);
});
test('A07/A08/A09 withdraw independently, reject stale writes and forged owner',async()=>{
  const start=await value(await rpc('read_job_workspace_v3',{},b));
  const intent=await value(await write({type:'intent.save',region:'长沙'},start.revision,b));
  const s=await value(await write({type:'consent.stats',enabled:true},intent.revision,b));
  const dest={type:'outcome.save',status:'employed',workRegion:'广州',month:'2026-12',source:'external'};
  const saved=await value(await write(dest,s.revision,b));expect(saved.outcome).toMatchObject({status:'employed',workRegion:'广州'});
  const savedTime=async()=> (await api.db.client.query("select min(seen_at)::text t from job_private.events where user_id=$1 and kind='outcome'",[b])).rows[0].t;
  const before=await savedTime();
  const corrected=await value(await write({...dest,workRegion:'长沙'},saved.revision,b));
  expect(await savedTime()).toBe(before);
  expect((await api.db.client.query("select count(*)::int n from job_private.events where user_id=$1 and kind='outcome'",[b])).rows[0].n).toBe(2);
  const opted=await value(await write({type:'consent.stats',enabled:false},corrected.revision,b));
  expect(opted.outcome).toEqual(corrected.outcome);
  const deleted=await value(await write({type:'outcome.withdraw'},opted.revision,b));expect(deleted.outcome).toBeNull();
  expect((await write(dest,s.revision,b)).status).toBe(409);
  expect((await write({...dest,user_id:a},deleted.revision,b)).ok).toBe(false);
  expect((await rpc('read_job_metrics_v3',{p_month:'2026-01-01'},b)).status).toBe(403);
});
test('A13/A14 operator monthly cohorts distinguish suppression, exactly 30 days and withdrawal',async()=>{
  await api.db.client.query('insert into job_private.operators values ($1)',[a]);
  for(const [month,size,filled] of [['2025-01',9,4],['2025-03',12,2],['2025-05',20,10]] as const) {
    for(let i=0;i<size;i++){
      const uid=randomUUID();
      await api.db.client.query('insert into auth.users(id) values($1)',[uid]);
      await api.db.client.query('insert into job_private.owners(user_id,stats_consent) values($1,true)',[uid]);
      const at=month+'-01T00:00:00+08:00';
      await api.db.client.query("insert into job_private.events(user_id,command_id,kind,seen_at,career,region) values($1,$2,'interview',$3,'a','430100'),($1,$4,'interview',$3,'a','430100')",[uid,randomUUID(),at,randomUUID()]);
      const after=i<filled?'29 days 23 hours':'30 days';
      await api.db.client.query("insert into job_private.events(user_id,command_id,kind,seen_at) values($1,$2,'outcome',$3::timestamptz+$4::interval)",[uid,randomUUID(),at,after]);
    }
    const data=await value(await rpc('read_job_metrics_v3',{p_month:month+'-01'}));
    const cell=data.groups.find((c:{metric:string;group:string})=>c.metric==='interviewToOutcome' && c.group==='全部');
    if(size===20) {
      expect(cell).toMatchObject({status:'ok',numerator:10,denominator:20});
      expect(data.groups).toEqual(expect.arrayContaining([
        expect.objectContaining({metric:'interviewToOutcome',dimension:'career',group:'a',denominator:20}),
        expect.objectContaining({metric:'interviewToOutcome',dimension:'region',group:'430100',numerator:10})
      ]));
    } else {
      expect(cell.status).toBe('suppressed');expect(cell).not.toHaveProperty('denominator');
    }
  }
  const owner=(await api.db.client.query("select user_id from job_private.events where kind='outcome' and seen_at='2025-05-30 23:00+08' limit 1")).rows[0].user_id;
  await value(await write({type:'consent.stats',enabled:false},0,owner));
  const revised=await value(await rpc('read_job_metrics_v3',{p_month:'2025-05-01'}));
  expect(revised.groups.find((c:{metric:string})=>c.metric==='interviewToOutcome')).toMatchObject({status:'suppressed'});
});
test('R10 editorial correction rate deduplicates repeated reviews of the same public posting version',async()=>{
  await seed();await seedUpdate();
  await api.db.client.query('insert into job_private.operators values ($1)',[a]);
  await api.db.client.query("insert into job_private.posting_reviews(job_id,batch,version,reviewed_at,incorrect) values('one','2027','v1','2025-05-04',false),('one','2027','v1','2025-05-05',true),('one','2027','v2','2025-05-05',false)");
  expect((await value(await rpc('read_job_metrics_v3',{p_month:'2025-05-01'}))).correctionRate).toEqual({status:'ok',numerator:1,denominator:2});
  expect((await value(await rpc('read_job_metrics_v3',{p_month:'2025-02-01'}))).correctionRate).toEqual({status:'empty',numerator:0,denominator:0});
});
test('R10 released December ledger includes the removed battery posting once while it remains untrackable',async()=>{
  const file=(await readdir('supabase/migrations')).find(n=>n.endsWith('_job_postings_seed_v3.sql'))!;
  await api.db.client.query(await readFile('supabase/migrations/'+file,'utf8'));
  await api.db.client.query('insert into job_private.operators values ($1)',[a]);
  expect((await value(await rpc('read_job_metrics_v3',{p_month:'2026-12-01'}))).correctionRate).toEqual({status:'ok',numerator:1,denominator:1});
  expect((await api.db.client.query("select count(*)::int n from job_private.postings where job_id='gp-222257123029943954'")).rows[0].n).toBe(0);
});
test('A08/A16 V2 deletion and explicit revocation purge revision links while legacy progress is isolated',async()=>{
  await seedUpdate();
  await api.db.client.query('insert into growth_private.catalog(version,content) values($1,$2)',[release().version,JSON.stringify(release())]);
  const growth=await value(await rpc('mutate_growth_v2',{p_command:{type:'upgrade',profile:profile(),catalogVersion:release().version},p_expected_revision:0,p_command_id:randomUUID(),p_privacy_consent:true}));
  let w=await value(await rpc('read_job_workspace_v3'));
  const link={type:'consent.growth',revision:growth.appliedRevision,careerId:'software-development'};
  expect((await write({...link,careerId:'other'},w.revision)).ok).toBe(false);
  w=await value(await write(link,w.revision));
  w=await value(await write({type:'application.add',jobId:'one',batch:'2027'},w.revision));
  const app=w.applications[0];
  w=await value(await write({type:'application.update',id:app.id,stage:'笔试'},w.revision));
  expect(w.applications.find((r:{id:string})=>r.id===app.id).snapshot).toMatchObject({applicationTermsRetained:false,growthLink:{revision:growth.appliedRevision}});
  await value(await rpc('mutate_growth_v2',{p_command:{type:'delete'},p_expected_revision:growth.appliedRevision,p_command_id:randomUUID(),p_privacy_consent:false}));
  w=await value(await rpc('read_job_workspace_v3'));
  expect(w.growthLink).toBeNull();
  expect(w.applications.find((r:{id:string})=>r.id===app.id).snapshot).not.toHaveProperty('growthLink');
  expect((await write(link,w.revision)).ok).toBe(false);
  const legacy={p_key:'xiangqi:application:1:historical',p_expected_revision:0,p_value:{stage:'面试',job:{title:'历史记录',batch:'2027'}}};
  await value(await rpc('save_gaojiu_choice',legacy,b));
  const base=await value(await rpc('read_job_workspace_v3',{},b));
  await value(await rpc('save_gaojiu_choice',{...legacy,p_key:'xiangqi:application:1:different'},b));
  expect((await write({type:'legacy.link',legacyKey:'different',jobId:'one',batch:'2027'},base.revision,b)).ok).toBe(false);
  const imported=await value(await write({type:'legacy.link',legacyKey:'historical',jobId:'one',batch:'2027'},base.revision,b));
  expect(imported.applications[0]).toMatchObject({stage:'面试',snapshot:{applicationTermsRetained:false}});
  const oldWrite=await rpc('save_gaojiu_choice',{...legacy,p_expected_revision:1,p_value:{stage:'面试',snapshot:{growthLink:link},outcome:{status:'employed'}}},b);
  expect(oldWrite.ok).toBe(false);
  await api.db.client.query('update job_private.release_flags set writes_enabled=false');
  try{
    expect((await write({type:'intent.save',region:'武汉'},imported.revision,b)).status).toBe(503);
    expect((await write({type:'outcome.withdraw'},imported.revision,b)).ok).toBe(true);
  } finally {await api.db.client.query('update job_private.release_flags set writes_enabled=true');}
});
test('A05/A08 a writer blocked on an actual row lock cannot restore a withdrawn destination',async()=>{
  const connect=async()=>{
    const client=new Client({host:'127.0.0.1',port:55721,user:'authenticator',database:'postgres',password:'synthetic-local-test-only'});
    await client.connect();await client.query('begin');await client.query('set local role authenticated');
    await client.query("select set_config('request.jwt.claims',$1,true)",[JSON.stringify({sub:b,email:'fixture@example.test',is_anonymous:false})]);
    return client;
  };
  const state=await value(await rpc('read_job_workspace_v3',{},b));
  const save={type:'outcome.save',status:'seeking'};
  const active=await value(await write(save,state.revision,b));
  const deleting=await connect(),stale=await connect();
  const sql='select public.mutate_job_workspace_v3($1,$2,$3::jsonb)';
  try{
    await deleting.query(sql,[randomUUID(),active.revision,JSON.stringify({type:'outcome.withdraw'})]);
    const pid=(await stale.query('select pg_backend_pid() pid')).rows[0].pid;
    const result=stale.query(sql,[randomUUID(),active.revision,JSON.stringify(save)]).then(()=>'',(e:{code:string})=>e.code);
    let waiting=false;
    for(let i=0;i<100&&!waiting;i++)waiting=(await api.db.client.query("select wait_event_type='Lock' locked from pg_stat_activity where pid=$1",[pid])).rows[0].locked;
    expect(waiting).toBe(true);
    await deleting.query('commit');expect(await result).toBe('PT409');
  } finally { await deleting.query('rollback');await stale.query('rollback');await deleting.end();await stale.end(); }
  expect((await value(await rpc('read_job_workspace_v3',{},b))).outcome).toBeNull();
});
test('V1 growth target can be selected by exact owner and revision and detached independently',async()=>{
  const legacy={stage:'university',education:'bachelor',major:'软件工程',term:'2026春',goals:profile().goals,travel:'unknown',shifts:'unknown',evidence:[],taskStates:{},taskNotes:{}};
  const saved=await value(await rpc('save_growth_profile',{p_profile:legacy,p_expected_revision:0,p_privacy_consent:true},b));
  const cmd={type:'consent.growth',revision:saved.revision,careerId:'software-development'};
  expect((await write({...cmd,careerId:'electrical-automation'},0,b)).ok).toBe(false);
  const selected=await value(await write(cmd,0,b));
  expect(selected.growthLink).toEqual({revision:saved.revision,careerId:'software-development'});
  expect((await value(await write({type:'consent.growth',enabled:false},selected.revision,b))).growthLink).toBeNull();
});

test('A04 two published batches of the same position preserve separate original professional directories and terms',async()=>{
  const jobId='test-public-criterion';
  let revision=0;
  const batches=[
    {batch:'合成教师春招',version:'v1',major:'本批按汉语言文学核对',professionalDirectory:'2026 年附件甲'},
    {batch:'合成教师秋招',version:'v2',major:'本批按中国语言文学类核对',professionalDirectory:'2026 年附件乙'}
  ];
  for(const b of batches){
    const terms={...b,title:'合成语文岗',careerIds:['school-teacher'],regionCodes:['430100']};
    await api.db.client.query('insert into job_private.postings(job_id,batch,version,published_at,terms) values ($1,$2,$3,$4,$5)',
      [jobId,b.batch,b.version,'2026-01-01',terms]);
    const pending=await value(await write({type:'application.add',jobId,batch:b.batch},revision));
    const id=pending.applications.find((row:{batch:string})=>row.batch===b.batch)!.id;
    const sent=await value(await write({type:'application.update',id,stage:'已投递',confirmCurrent:true,version:b.version},pending.revision));
    revision=sent.revision;
  }
  await api.db.client.query('insert into job_private.postings(job_id,batch,version,published_at,terms) values ($1,$2,$3,$4,$5)',
    [jobId,batches[0]!.batch,'v3','2026-10-01',{title:'合成语文岗',professionalDirectory:'新修订',major:'已变更'}]);
  const data=await value(await rpc('read_job_workspace_v3'));
  expect(data.applications).toHaveLength(2);
  for(const b of batches)expect(data.applications.find((row:{batch:string})=>row.batch===b.batch)?.snapshot)
    .toMatchObject({version:b.version,applicationTermsRetained:true,terms:b});
});
