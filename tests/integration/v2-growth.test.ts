import { beforeAll,beforeEach,afterAll,expect,test } from 'vitest';
import { Client } from 'pg';
import { overlappingWrites } from '../fixtures/overlapping-writes';
import { randomUUID } from 'node:crypto';
// @ts-expect-error Node-only local infrastructure.
import { startDatabase } from '../../scripts/test/local-db.mjs';
import type { GrowthCommandV2,GrowthMutationResultV2,GrowthWorkspaceV2 } from '../../src/contracts/growth-v2';
import { a,b,profile,release,evidence,plan } from './v2-fixtures';
const port=55450;let db:Awaited<ReturnType<typeof startDatabase>>;
async function query(sql:string,args:unknown[]=[],user=a){const c=new Client({host:'127.0.0.1',port,user:'authenticator',password:'synthetic-local-test-only',database:'postgres'});await c.connect();try{await c.query('begin');await c.query('set local role authenticated');await c.query("select set_config('request.jwt.claims',$1,true)",[JSON.stringify({sub:user,email:'v2@example.test',role:'authenticated',is_anonymous:false})]);const result=await c.query(sql,args);await c.query('commit');return result.rows;}catch(e){await c.query('rollback');throw e;}finally{await c.end();}}
const read=async(user=a):Promise<GrowthWorkspaceV2>=>(await query('select public.read_growth_v2() as value',[],user))[0].value;
const mutate=async(command:GrowthCommandV2,revision:number,id=randomUUID(),consent=true,user=a):Promise<GrowthMutationResultV2>=>(await query('select public.mutate_growth_v2($1::jsonb,$2,$3::uuid,$4) as value',[JSON.stringify(command),revision,id,consent],user))[0].value;
const activate=()=>mutate({type:'upgrade',profile:profile(),catalogVersion:'test-v2-1'},0);
beforeAll(async()=>{db=await startDatabase(port);await db.migrate();for(const r of [release(),release('test-v2-2')])await db.client.query('insert into growth_private.catalog(version,content) values($1,$2::jsonb) on conflict(version) do nothing',[r.version,JSON.stringify(r)]);});
beforeEach(async()=>{await db.client.query('truncate growth_private.profiles cascade');});
afterAll(async()=>{if(db)await db.stop();});
test('read never upgrades; explicit consent and upgrade are required',async()=>{
  expect((await read()).needsUpgrade).toBe(true);expect((await db.client.query('select * from growth_private.profiles')).rows).toHaveLength(0);
  await expect(mutate({type:'upgrade',profile:profile(),catalogVersion:'test-v2-1'},0,randomUUID(),false)).rejects.toMatchObject({hint:'consent'});
  await expect(mutate({type:'profile.save',profile:profile()},0)).rejects.toMatchObject({hint:'upgrade_required'});
  const result=await activate();expect(result.workspace.schemaVersion).toBe(2);expect(result.workspace.tasks).toEqual([]);expect(result.workspace.revision).toBe(1);
});
test('command retries are idempotent and command-id payload reuse is rejected',async()=>{
  await activate();const id=randomUUID(),cmd=plan();const one=await mutate(cmd,1,id),retry=await mutate(cmd,1,id);
  expect(retry.replayed).toBe(true);expect(retry.appliedRevision).toBe(one.appliedRevision);expect(retry.workspace.plans).toHaveLength(1);
  await expect(mutate({...cmd,title:'different'},one.appliedRevision,id)).rejects.toMatchObject({hint:'conflict'});
});
test('persisted tasks require confirmation and remain unique across releases',async()=>{
  let r=await activate();expect(r.workspace.assessment?.suggestions.length).toBeGreaterThan(0);expect(r.workspace.tasks).toHaveLength(0);
  r=await mutate(plan(),r.appliedRevision);const planId=r.workspace.plans[0]!.id;
  r=await mutate({type:'task.confirm',planId,templateKey:'dev-code-practice'},r.appliedRevision);const taskId=r.workspace.tasks[0]!.id;
  r=await mutate({type:'task.update',id:taskId,status:'doing',note:'保留本人进度',dueDate:'2027-01-10'},r.appliedRevision);
  r=await mutate({type:'reassess',catalogVersion:'test-v2-2'},r.appliedRevision);
  r=await mutate({type:'task.confirm',planId,templateKey:'dev-code-practice'},r.appliedRevision);
  expect(r.workspace.tasks).toHaveLength(1);expect(r.workspace.tasks[0]).toMatchObject({id:taskId,status:'doing',note:'保留本人进度',catalogVersion:'test-v2-1'});
});
test('multiple structured evidence records link to one ability without certification',async()=>{
  let r=await activate();const p=profile();p.claims={'dev-code':'has'};r=await mutate({type:'profile.save',profile:p},r.appliedRevision);
  r=await mutate({type:'evidence.save',id:null,evidence:{...evidence(),contribution:''}},r.appliedRevision);
  expect(r.workspace.assessment?.items.find(i=>i.requirementId==='dev-code')?.state).toBe('unknown');
  r=await mutate({type:'evidence.save',id:null,evidence:evidence()},r.appliedRevision);
  expect(r.workspace.evidence).toHaveLength(2);expect(r.workspace.assessment?.items.find(i=>i.requirementId==='dev-code')).toMatchObject({state:'met',verified:false});
  p.claims={'dev-code':'lacks'};r=await mutate({type:'profile.save',profile:p},r.appliedRevision);
  expect(r.workspace.assessment?.items.find(i=>i.requirementId==='dev-code')).toMatchObject({state:'gap',conflict:true,verified:false});
});
test('new publication leaves pinned assessment untouched until explicit reassessment',async()=>{
  const r=await activate();expect(r.workspace.catalog?.version).toBe('test-v2-1');expect(r.workspace.availableCatalogs.some(c=>c.version==='test-v2-2')).toBe(true);
  expect((await read()).assessment?.catalogVersion).toBe('test-v2-1');
  const next=await mutate({type:'reassess',catalogVersion:'test-v2-2'},r.appliedRevision);expect(next.workspace.assessment?.catalogVersion).toBe('test-v2-2');
});
test('carry creates one linked task, defers the original, and refuses completed tasks',async()=>{
  let r=await activate();r=await mutate(plan(),r.appliedRevision);const first=r.workspace.plans[0]!.id;
  r=await mutate({type:'task.confirm',planId:first,templateKey:'dev-code-practice'},r.appliedRevision);const original=r.workspace.tasks[0]!.id;
  r=await mutate(plan('2027-spring'),r.appliedRevision);const target=r.workspace.plans.find(p=>p.id!==first)!.id;
  r=await mutate({type:'task.carry',id:original,targetPlanId:target},r.appliedRevision);
  expect(r.workspace.tasks.find(t=>t.id===original)?.status).toBe('deferred');const copied=r.workspace.tasks.find(t=>t.id!==original)!;expect(copied.carriedFromTaskId).toBe(original);
  r=await mutate({type:'task.update',id:copied.id,status:'done',note:'合成完成记录',dueDate:''},r.appliedRevision);
  await expect(mutate({type:'task.carry',id:copied.id,targetPlanId:first},r.appliedRevision)).rejects.toMatchObject({hint:'validation'});
});
test('archived plans are immutable and existing facts cannot be deleted',async()=>{
  let r=await activate();r=await mutate(plan(),r.appliedRevision);const p=r.workspace.plans[0]!;
  r=await mutate({type:'task.confirm',planId:p.id,templateKey:'dev-code-practice'},r.appliedRevision);const task=r.workspace.tasks[0]!;
  r=await mutate({type:'task.update',id:task.id,status:'doing',note:'已有进度',dueDate:''},r.appliedRevision);
  await expect(mutate({type:'task.delete',id:task.id},r.appliedRevision)).rejects.toMatchObject({hint:'validation'});
  await expect(mutate({type:'plan.delete',id:p.id},r.appliedRevision)).rejects.toMatchObject({hint:'validation'});
  r=await mutate({...plan(),id:p.id,status:'archived'},r.appliedRevision);
  await expect(mutate({type:'task.update',id:task.id,status:'done',note:'',dueDate:''},r.appliedRevision)).rejects.toMatchObject({hint:'validation'});
  await expect(mutate({...plan(),id:p.id},r.appliedRevision)).rejects.toMatchObject({hint:'validation'});
});
test('history anchors exclude concurrent later writes, and detail is owner-scoped',async()=>{
  let r=await activate();r=await mutate(plan(),r.appliedRevision);
  const page=(await query('select public.list_growth_history_v2(null,null,1) as value'))[0].value;
  expect(page.anchorRevision).toBe(r.appliedRevision);expect(page.items).toHaveLength(1);
  r=await mutate({type:'profile.save',profile:{...profile(),major:'新专业'}},r.appliedRevision);
  const next=(await query('select public.list_growth_history_v2($1,$2,1) as value',[page.anchorRevision,page.nextBeforeRevision]))[0].value;
  expect(next.items[0].revision).toBeLessThan(page.items[0].revision);
  expect((await query('select public.get_growth_snapshot_v2(1) as value'))[0].value.schemaVersion).toBe(2);
  await expect(query('select public.get_growth_snapshot_v2(1)',[],b)).rejects.toMatchObject({hint:'not_found'});
});
test('new owner relationships and forged client fields are rejected',async()=>{
  let r=await activate();r=await mutate(plan(),r.appliedRevision);const id=r.workspace.plans[0]!.id;
  const other=await mutate({type:'upgrade',profile:profile(),catalogVersion:'test-v2-1'},0,randomUUID(),true,b);
  await expect(mutate({type:'task.confirm',planId:id,templateKey:'dev-code-practice'},other.appliedRevision,randomUUID(),true,b)).rejects.toMatchObject({hint:'not_found'});
  await expect(mutate({type:'profile.save',profile:{...profile(),user_id:b}} as never,r.appliedRevision)).rejects.toBeDefined();
  expect((await query('select * from growth_private.semester_plans where user_id=$1',[a],b))).toEqual([]);
});
test('feedback accepts explicit public context only and client cannot select processing status',async()=>{
  let r=await activate();const feedback={category:'bug' as const,message:'测试反馈',clientVersion:'test',publicRoute:'#growth',publicJobId:''};
  r=await mutate({type:'feedback.submit',feedback},r.appliedRevision);expect(r.workspace.feedback[0]?.status).toBe('received');
  await expect(mutate({type:'feedback.submit',feedback:{...feedback,status:'resolved'}} as never,r.appliedRevision)).rejects.toBeDefined();
});
test('delete purges every V1/V2 payload and receipts while stale commands cannot resurrect',async()=>{
  let r=await activate();r=await mutate(plan(),r.appliedRevision);r=await mutate({type:'evidence.save',id:null,evidence:evidence()},r.appliedRevision);
  r=await mutate({type:'feedback.submit',feedback:{category:'bug',message:'将被删除',clientVersion:'test',publicRoute:'#growth',publicJobId:''}},r.appliedRevision);
  const previous=r.appliedRevision;r=await mutate({type:'delete'},previous,randomUUID(),false);expect(r.workspace.deleted).toBe(true);expect(r.workspace.schemaVersion).toBe(2);
  for(const table of ['versions','semester_plans','plan_tasks','evidence_items','evidence_links','feedback_reports','mutation_receipts'])expect((await db.client.query(`select count(*)::int as n from growth_private.${table}`)).rows[0].n).toBe(0);
  await expect(mutate({type:'upgrade',profile:profile(),catalogVersion:'test-v2-1'},previous)).rejects.toMatchObject({code:'40001'});
  expect((await read()).profile).toBeNull();
});
test('explicit V1 upgrade keeps original snapshot and only migrates explicit tasks and self-reported materials',async()=>{
  const key='growth-2026-12-v1|2026-秋|software-development|dev-git';
  const legacy={stage:'university',education:'bachelor',major:'软件工程',term:'2026-秋',goals:profile().goals,travel:'unknown',shifts:'unknown',evidence:[{requirementId:'dev-code',state:'has',title:'旧课程',note:'本人完成一个合成课程练习并记录输入输出以及调试过程。',url:'',date:''}],taskStates:{[key]:'done'},taskNotes:{[key]:'旧进度'}};
  const before=(await query('select public.save_growth_profile($1::jsonb,0,true) as value',[JSON.stringify(legacy)]))[0].value;
  expect((await read()).legacyProfile).toEqual(legacy);expect((await read()).needsUpgrade).toBe(true);
  const result=await mutate({type:'upgrade',profile:profile(),catalogVersion:'test-v2-1'},before.revision);
  expect(result.workspace.tasks).toHaveLength(1);expect(result.workspace.tasks[0]).toMatchObject({origin:'legacy',status:'done',note:'旧进度'});
  expect(result.workspace.evidence).toHaveLength(1);expect(result.workspace.evidence[0]).toMatchObject({origin:'legacy',verified:false,contribution:'',verification:''});
  expect(result.workspace.assessment?.items.find(i=>i.requirementId==='dev-code')?.state).toBe('unknown');
  const old=(await query('select public.get_growth_snapshot_v2(1) as value'))[0].value;expect(old.schemaVersion).toBe(1);expect(old.snapshot).toEqual(before.current);
  await expect(query('select public.save_growth_profile($1::jsonb,$2,true)',[JSON.stringify(legacy),result.appliedRevision])).rejects.toMatchObject({hint:'upgrade_required'});
  const removed=(await query('select public.delete_growth_profile($1) as value',[result.appliedRevision]))[0].value;expect(removed.deleted).toBe(true);
  await expect(query('select public.save_growth_profile($1::jsonb,$2,true)',[JSON.stringify(legacy),removed.revision])).rejects.toMatchObject({hint:'upgrade_required'});
});
test('two concurrent different commands with the same revision allow exactly one commit',async()=>{
  const r=await activate();
  const writes=[plan('first'),plan('second')] as const;
  const keys=[randomUUID(),randomUUID()] as const;
  const submit=(i:0|1)=>mutate(writes[i],r.appliedRevision,keys[i]);
  const attempts=await overlappingWrites(db.client,a,'growth',[()=>submit(0),()=>submit(1)]);
  expect(attempts.filter(x=>x.status==='fulfilled')).toHaveLength(1);const rejected=attempts.find(x=>x.status==='rejected');expect(rejected?.status==='rejected'&&rejected.reason.code).toBe('40001');expect((await read()).plans).toHaveLength(1);
  const winner=attempts[0]!.status==='fulfilled'?0:1;
  const retry=await submit(winner);
  expect(retry).toMatchObject({replayed:true,appliedRevision:2});
  expect((await read()).plans.map(p=>p.termKey)).toEqual([writes[winner].termKey]);
  expect((await db.client.query('select revision from growth_private.versions where user_id=$1 order by revision',[a])).rows.map((v:{revision:string})=>Number(v.revision))).toEqual([1,2]);
});
test('SQL enforces plan, evidence and feedback caps without creating a snapshot on rejection',async()=>{
  const r=await activate();
  await db.client.query("insert into growth_private.semester_plans(user_id,term_key,title,status) select $1,'fixture-'||n,'合成计划','active' from generate_series(1,50) n",[a]);
  await expect(mutate(plan('overflow'),r.appliedRevision)).rejects.toMatchObject({hint:'limit'});
  await db.client.query("insert into growth_private.evidence_items(user_id,kind,title,description,contribution,verification,url,occurred_on,origin) select $1,'other','合成材料','','','','','','student' from generate_series(1,200)",[a]);
  await expect(mutate({type:'evidence.save',id:null,evidence:evidence()},r.appliedRevision)).rejects.toMatchObject({hint:'limit'});
  await db.client.query("insert into growth_private.feedback_reports(user_id,category,message,client_version,public_route,public_job_id) select $1,'bug','合成反馈','test','#growth','' from generate_series(1,200)",[a]);
  await expect(mutate({type:'feedback.submit',feedback:{category:'bug',message:'超过限制',clientVersion:'test',publicRoute:'#growth',publicJobId:''}},r.appliedRevision)).rejects.toMatchObject({hint:'limit'});
  expect((await read()).revision).toBe(r.appliedRevision);expect((await db.client.query('select count(*)::int n from growth_private.versions')).rows[0].n).toBe(1);
});
test('invalid dates, array enums and over-nine associations roll back atomically',async()=>{
  const r=await activate();
  for(const changed of [{phase:['foundation']},{admissionDate:'2026-02-30'},{admissionDate:'2030-09-01',expectedGraduationDate:'2029-09-01'},{claims:{'dev-code':['has']}}])await expect(mutate({type:'profile.save',profile:{...profile(),...changed}} as never,r.appliedRevision)).rejects.toBeDefined();
  await expect(mutate({type:'evidence.save',id:null,evidence:{...evidence(),links:Array.from({length:10},()=>evidence().links[0]!) }},r.appliedRevision)).rejects.toBeDefined();
  expect((await read()).revision).toBe(r.appliedRevision);
});
test('private SQL grants cannot set feedback status, resurrect archived plans or insert after deletion',async()=>{
  let r=await activate();r=await mutate(plan(),r.appliedRevision);const p=r.workspace.plans[0]!;
  await expect(query("insert into growth_private.feedback_reports(user_id,category,message,client_version,public_route,public_job_id,status) values($1,'bug','合成','','','','resolved')",[a])).rejects.toBeDefined();
  r=await mutate({...plan(),id:p.id,status:'archived'},r.appliedRevision);
  await expect(query("update growth_private.semester_plans set status='active' where user_id=$1 and id=$2",[a,p.id])).rejects.toBeDefined();
  r=await mutate({type:'delete'},r.appliedRevision,randomUUID(),false);
  await expect(query("insert into growth_private.semester_plans(user_id,term_key,title,status) values($1,'late','迟到','active')",[a])).rejects.toBeDefined();
});
test('published release content cannot be changed in place even by a release operator',async()=>{
  await expect(db.client.query("update growth_private.catalog set content=jsonb_set(content,'{engineVersion}','\"forged\"') where version='test-v2-1'")).rejects.toBeDefined();
});
test('a previously started task cannot erase its fact by returning to todo and clearing its note',async()=>{
  let r=await activate();r=await mutate(plan(),r.appliedRevision);r=await mutate({type:'task.confirm',planId:r.workspace.plans[0]!.id,templateKey:'dev-code-practice'},r.appliedRevision);const id=r.workspace.tasks[0]!.id;
  r=await mutate({type:'task.update',id,status:'doing',note:'记录过进度',dueDate:''},r.appliedRevision);
  r=await mutate({type:'task.update',id,status:'todo',note:'',dueDate:''},r.appliedRevision);
  await expect(mutate({type:'task.delete',id},r.appliedRevision)).rejects.toMatchObject({hint:'validation'});
});
test('the per-plan 100-task limit does not remove or replace existing records',async()=>{
  let r=await activate();r=await mutate(plan(),r.appliedRevision);const id=r.workspace.plans[0]!.id;
  await db.client.query("insert into growth_private.plan_tasks(user_id,plan_id,template_key,career_id,requirement_id,title,description,phase,priority,status,origin,catalog_version,source) select $1,$2,'fixture-'||n,'software-development','dev-code','合成容量任务','','foundation',1,'todo','legacy','test-v2-1',$3::jsonb from generate_series(1,100) n",[a,id,JSON.stringify(release().taskTemplates[0]!.source)]);
  await expect(mutate({type:'task.confirm',planId:id,templateKey:'dev-code-practice'},r.appliedRevision)).rejects.toMatchObject({hint:'limit'});expect((await read()).tasks).toHaveLength(100);
});
test('unsafe URL backslashes and empty-host query fragments cannot be stored',async()=>{
  const r=await activate();
  for(const url of ['https://?x','https://example.test\\private'])await expect(mutate({type:'evidence.save',id:null,evidence:{...evidence(),url}},r.appliedRevision)).rejects.toBeDefined();
});
test('a manually deferred task can carry, but one original cannot silently carry into multiple semesters',async()=>{
  let r=await activate();r=await mutate(plan(),r.appliedRevision);r=await mutate({type:'task.confirm',planId:r.workspace.plans[0]!.id,templateKey:'dev-code-practice'},r.appliedRevision);const id=r.workspace.tasks[0]!.id;
  r=await mutate({type:'task.update',id,status:'deferred',note:'延期后续安排',dueDate:''},r.appliedRevision);
  r=await mutate(plan('next'),r.appliedRevision);const target=r.workspace.plans.find(p=>p.termKey==='next')!.id;
  r=await mutate({type:'task.carry',id,targetPlanId:target},r.appliedRevision);expect(r.workspace.tasks.find(t=>t.planId===target)?.carriedFromTaskId).toBe(id);
  r=await mutate({type:'task.carry',id,targetPlanId:target},r.appliedRevision);expect(r.workspace.tasks).toHaveLength(2);
  r=await mutate(plan('third'),r.appliedRevision);const third=r.workspace.plans.find(p=>p.termKey==='third')!.id;
  await expect(mutate({type:'task.carry',id,targetPlanId:third},r.appliedRevision)).rejects.toMatchObject({hint:'conflict'});
});
test('carry into an independently confirmed target reports conflict and preserves both records',async()=>{
  let r=await activate();r=await mutate(plan(),r.appliedRevision);r=await mutate({type:'task.confirm',planId:r.workspace.plans[0]!.id,templateKey:'dev-code-practice'},r.appliedRevision);const original=r.workspace.tasks[0]!.id;
  r=await mutate({type:'task.update',id:original,status:'doing',note:'原任务的进度',dueDate:''},r.appliedRevision);
  r=await mutate(plan('next'),r.appliedRevision);const target=r.workspace.plans.find(p=>p.termKey==='next')!.id;
  r=await mutate({type:'task.confirm',planId:target,templateKey:'dev-code-practice'},r.appliedRevision);const existing=r.workspace.tasks.find(t=>t.planId===target)!;
  r=await mutate({type:'task.update',id:existing.id,status:'done',note:'目标已有完成事实',dueDate:''},r.appliedRevision);
  const prior=r.workspace;
  const outcome=await mutate({type:'task.carry',id:original,targetPlanId:target},r.appliedRevision).then(()=>({accepted:true,hint:''}),(e:{hint:string})=>({accepted:false,hint:e.hint}));
  expect(outcome).toEqual({accepted:false,hint:'conflict'});expect((await read()).tasks).toEqual(prior.tasks);expect((await read()).revision).toBe(prior.revision);
});
test('explicit upgrade preserves over-fifty legal V1 historical terms without spending the new-plan quota',async()=>{
  const taskStates=Object.fromEntries(Array.from({length:51},(_,i)=>[`growth-2026-12-v1|历史学期${i}|software-development|dev-code`,'done']));
  const legacy={stage:'university',education:'bachelor',major:'软件工程',term:'历史学期0',goals:profile().goals,travel:'unknown',shifts:'unknown',evidence:[],taskStates,taskNotes:{}};
  const old=(await query('select public.save_growth_profile($1::jsonb,0,true) as value',[JSON.stringify(legacy)]))[0].value;
  let r=await mutate({type:'upgrade',profile:profile(),catalogVersion:'test-v2-1'},old.revision);
  expect(r.workspace.plans).toHaveLength(51);expect(r.workspace.tasks).toHaveLength(51);expect(r.workspace.tasks.every(t=>t.origin==='legacy'&&t.status==='done')).toBe(true);
  r=await mutate(plan('new-standard-term'),r.appliedRevision);expect(r.workspace.plans).toHaveLength(52);
});
test('an actual command queued on the owner lock behind deletion cannot restore data',async()=>{
  const r=await activate();
  const connect=async()=>{const c=new Client({host:'127.0.0.1',port,user:'authenticator',password:'synthetic-local-test-only',database:'postgres'});await c.connect();await c.query('begin');await c.query('set local role authenticated');await c.query("select set_config('request.jwt.claims',$1,true)",[JSON.stringify({sub:a,email:'queued@example.test',is_anonymous:false})]);return c;};
  const deleter=await connect(),writer=await connect();let pending:Promise<unknown>|undefined;
  try{
    const pid=(await writer.query('select pg_backend_pid() as pid')).rows[0].pid;
    await deleter.query('select public.mutate_growth_v2($1::jsonb,$2,$3::uuid,false)',[JSON.stringify({type:'delete'}),r.appliedRevision,randomUUID()]);
    pending=writer.query('select public.mutate_growth_v2($1::jsonb,$2,$3::uuid,true)',[JSON.stringify({type:'profile.save',profile:{...profile(),major:'迟到请求'}}),r.appliedRevision,randomUUID()]);
    const outcome=pending.then(()=>({accepted:true,code:''}),(e:{code:string})=>({accepted:false,code:e.code}));
    let blocked=false;for(let i=0;i<100&&!blocked;i++)blocked=(await db.client.query('select wait_event_type from pg_stat_activity where pid=$1',[pid])).rows[0]?.wait_event_type==='Lock';
    expect(blocked).toBe(true);await deleter.query('commit');expect(await outcome).toEqual({accepted:false,code:'40001'});
  }finally{await deleter.query('rollback');if(pending)await pending.catch(()=>{});await writer.query('rollback');await deleter.end();await writer.end();}
  const w=await read();expect(w.deleted).toBe(true);expect(w.profile).toBeNull();expect(w.plans).toEqual([]);expect((await db.client.query('select count(*)::int n from growth_private.mutation_receipts')).rows[0].n).toBe(0);
});
