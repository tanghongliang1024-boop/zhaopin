import {afterAll,beforeAll,expect,it} from 'vitest';
import {randomUUID} from 'node:crypto';
import {calibrationLabels,evaluateCalibration,readCalibrationOutcomes,registerCalibration,type EvaluationPlan} from '../../src/modules/journey-store-v4/calibration';
// @ts-expect-error Existing disposable PostgreSQL and PostgREST fixture.
import {startApi,tokenFor} from '../../scripts/test/api-server.mjs';
// @ts-expect-error Real SQLite implementing the Cloudflare D1 statement and transaction contract.
import {openJourneyD1} from '../../scripts/test/journey-v4-backend-sqlite.mjs';
import {handleJourneyRequest} from '../../src/modules/journey-store-v4/handler';
import type {Command,Domain,Envelope,Workspace} from '../../src/modules/journey-store-v4';

let api: Awaited<ReturnType<typeof startApi>>;
let db:ReturnType<typeof openJourneyD1>;
const a='00000000-0000-4000-8000-000000000001',b='00000000-0000-4000-8000-000000000002';
const key='ac'.repeat(32);
const pgPort=Number(process.env.V4_CONTRACT_PG_PORT??55861),apiPort=Number(process.env.V4_CONTRACT_REST_PORT??55862);
beforeAll(async()=>{
  db=openJourneyD1();api=await startApi({pgPort,apiPort});
  await api.db.client.query('insert into journey_private_v4.bridge_secret(secret_hex) values($1)',[key]);
});
afterAll(async()=>{if(api)await api.stop();db?.close();});

async function call(body:Envelope,owner=a,origin='https://tanghongliang1024-boop.github.io'){
  const token=tokenFor(owner);
  return handleJourneyRequest(new Request('https://gaojiu-journey-api.tanghongliang1024.chatgpt.site/api/journey/v4',{
    method:'POST',headers:{authorization:'Bearer '+token,origin},body:JSON.stringify(body)
  }),{DB:db,SUPABASE_URL:'http://127.0.0.1:'+apiPort,SUPABASE_PUBLISHABLE_KEY:'synthetic',JOURNEY_BRIDGE_KEY:key},async(input,init)=>{
    const u=new URL(String(input));
    if(u.pathname==='/auth/v1/user')return Response.json({id:owner,email:'synthetic@example.test',is_anonymous:false});
    u.pathname=u.pathname.replace('/rest/v1','');return fetch(u,init);
  });
}
async function ok(r:Response):Promise<Workspace>{const data=await r.json();expect(r.status,JSON.stringify(data)).toBe(200);return data;}
const mutate=(domain:Domain,expectedRevision:number,command:Command,commandId=randomUUID()):Envelope=>({op:'mutate',domain,expectedRevision,commandId,command});

it('refuses direct authenticated access to the journey gateway, including a claimed owner', async()=>{
  const result=await fetch(api.url+'/rpc/journey_workspace_v4',{method:'POST',headers:{Authorization:'Bearer '+tokenFor(),'Content-Type':'application/json'},body:JSON.stringify({p_body:'{"subject":"forged"}',p_mac:'invalid'})});
  expect(result.status,await result.text()).toBe(403);
});

it('keeps decision content in SQLite; transfers only explicitly selected fields, retracts copies and tolerates a replay',async()=>{
  let ad=await ok(await call({op:'read',domain:'admissions'}));
  let career=await ok(await call({op:'read',domain:'career'}));
  expect(ad.records).toEqual({});expect(career.consents.operations).toBe(false);
  const id=randomUUID(),decision=mutate('admissions',ad.revision,{type:'decision.save',id,data:{careerIds:['software-development','software-testing'],primaryCareer:'software-testing',major:'合成专业',region:'430100',reason:'私人决策说明',rank:1234}});
  ad=await ok(await call(decision));expect(ad.records.decision?.[0]?.data.rank).toBe(1234);
  expect((await ok(await call(decision))).revision).toBe(ad.revision);
  const raw=await api.db.client.query('select to_jsonb(w) t from journey_private_v4.workspaces w');
  expect(JSON.stringify(raw.rows)).not.toContain('私人决策说明');expect(JSON.stringify(raw.rows)).not.toContain('合成专业');
  expect(db.sql.prepare('select records from admission_workspaces').get().records).toContain('私人决策说明');
  expect((await ok(await call({op:'read',domain:'admissions'},b))).records).toEqual({});
  const linked={type:'transfer.apply',data:{decisionId:id,version:1,careerId:'software-testing',fields:['major','region']}};
  expect((await call(mutate('career',career.revision,linked))).status).toBe(403);
  career=await ok(await call(mutate('career',career.revision,{type:'consent.set',data:{purpose:'transfer',enabled:true}})));
  const transfer=mutate('career',career.revision,linked);career=await ok(await call(transfer));
  expect(career.records.transfer?.[0]?.data.fields).toEqual({major:'合成专业',region:'430100'});
  const app=randomUUID();career=await ok(await call(mutate('career',career.revision,{type:'application.save',id:app,data:{title:'合成职位',careerId:'software-testing',stage:'已投递',origin:'external'}})));
  career=await ok(await call(mutate('career',career.revision,{type:'consent.set',data:{purpose:'transfer',enabled:false}})));
  expect((await ok(await call(transfer))).records.transfer).toBeUndefined();expect(career.records.application?.[0]?.id).toBe(app);
  await ok(await call(mutate('admissions',ad.revision,{type:'domain.clear',data:{confirm:true}})));
  expect(db.sql.prepare('select count(*) n from admission_workspaces').get().n).toBe(0);
  expect((await ok(await call(decision))).records.decision).toBeUndefined();
  expect((await ok(await call({op:'read',domain:'career'}))).records.application?.[0]?.id).toBe(app);
  expect((await call({op:'read',domain:'career'},a,'https://elsewhere.example')).status).toBe(403);
});

it('rejects a caller-supplied verified claim and unauthorized monthly reports',async()=>{
  const s=await ok(await call({op:'read',domain:'career'},b));
  const rejected=await call(mutate('career',s.revision,{type:'evidence.save',data:{title:'演示',careerId:'software-testing',contribution:'本人编写',verification:'verified'}}),b);
  expect(rejected.status).toBe(400);
  expect((await call({op:'report',audience:'school',scope:'school/one',period:'2025-06'},b)).status).toBe(403);
});

it('lazily migrates private admissions drafts by owner, preserves old revisions and fences stale legacy writes after a clear',async()=>{
  const key='gaojiu:admissions-plans:1',unmigrated='00000000-0000-4000-8000-00000000000c';
  await api.db.client.query('insert into auth.users(id,email) values($1,$2)',[unmigrated,'unmigrated@example.test']);
  await api.db.client.query('insert into public.gaojiu_choices(user_id,choice_key,value,revision) values($1,$3,$4,7),($2,$3,$5,4)',[unmigrated,b,key,{title:'甲的草稿'},{title:'乙的草稿'}]);
  const read:Envelope={op:'legacy.read'};
  const downloaded=await call(read,b);expect(downloaded.status,await downloaded.clone().text()).toBe(200);
  expect(await downloaded.json()).toEqual({choices:[{choice_key:key,value:{title:'乙的草稿'},revision:4}]});
  expect((await api.db.client.query('select user_id from public.gaojiu_choices where choice_key=$1',[key])).rows).toEqual([{user_id:unmigrated}]);
  const save:Envelope={op:'legacy.save',key,value:{title:'新草稿'},expectedRevision:4,commandId:randomUUID()};
  const saved=await call(save,b);expect(saved.status,await saved.clone().text()).toBe(200);expect(await saved.json()).toEqual({revision:5});
  expect(await (await call(save,b)).json()).toEqual({revision:5});
  expect((await call({...save,commandId:randomUUID()},b)).status).toBe(409);
  const stale=await fetch(api.url+'/rpc/save_gaojiu_choice',{method:'POST',headers:{Authorization:'Bearer '+tokenFor(b),'Content-Type':'application/json'},body:JSON.stringify({p_key:key,p_value:{title:'旧页重传'},p_expected_revision:0})});
  expect(stale.ok).toBe(false);
  const snapshot=await ok(await call({op:'read',domain:'admissions'},b));
  await ok(await call(mutate('admissions',snapshot.revision,{type:'domain.clear',data:{confirm:true}}),b));
  const after=await (await call(read,b)).json();expect(after.choices.find((x:{choice_key:string})=>x.choice_key===key)).toMatchObject({value:null,revision:6});
  expect((await call({...save,expectedRevision:0,commandId:randomUUID()},b)).status).toBe(409);
  expect((await api.db.client.query('select value from public.gaojiu_choices where user_id=$1',[unmigrated])).rows[0].value.title).toBe('甲的草稿');
});

it('uses operator credentials, permission-specific event ledgers and immutable disclosure history',async()=>{
  const user='00000000-0000-4000-8000-00000000000d';
  await api.db.client.query('insert into auth.users(id,email) values($1,$2)',[user,'purpose@example.test']);
  let c=await ok(await call({op:'read',domain:'career'},user));
  await api.db.client.query("insert into journey_private_v4.memberships values($1,'s','d','g','c')",[user]);
  c=await ok(await call(mutate('career',c.revision,{type:'consent.set',data:{purpose:'school',enabled:true}}),user));
  c=await ok(await call(mutate('career',c.revision,{type:'study.enter'}),user));
  expect((await api.db.client.query('select purpose,kind from journey_private_v4.events where owner=$1',[user])).rows).toEqual([{purpose:'school',kind:'study'}]);
  await api.db.client.query("insert into journey_private_v4.roles values($1,'counselor','s/d/g/c')",[user]);
  expect((await call({op:'report',audience:'school',scope:'s/d/g/other',period:'2020-01'},user)).status).toBe(403);
  const school=await call({op:'report',audience:'school',scope:'s/d/g/c',period:'2020-01'},user);
  expect(school.status,await school.clone().text()).toBe(200);expect((await school.json()).groups).toHaveLength(5);
  await ok(await call(mutate('career',c.revision,{type:'consent.set',data:{purpose:'school',enabled:false}}),user));
  expect((await api.db.client.query('select count(*)::int n from journey_private_v4.events where owner=$1',[user])).rows[0].n).toBe(0);
});

it('requires independent evaluation cases before a reviewer may approve a candidate; labels from the client cannot certify a rule',async()=>{
  const p='00000000-0000-4000-8000-00000000000e',r='00000000-0000-4000-8000-00000000000f',q='00000000-0000-4000-8000-000000000010',id=randomUUID();
  await api.db.client.query("insert into auth.users(id,email) values($1,'editor@example.test'),($2,'reviewer@example.test')",[p,r]);
  await api.db.client.query("insert into journey_private_v4.roles values($1,'editor','all'),($2,'reviewer','all')",[p,r]);
  await api.db.client.query("insert into auth.users (id,email) values($1,'publisher@example.test')",[q]);await api.db.client.query("insert into journey_private_v4.roles values($1,'publisher','all')",[q]);
  const editor=await ok(await call({op:'read',domain:'career'},p)),reviewer=await ok(await call({op:'read',domain:'career'},r));
  await ok(await call(mutate('career',editor.revision,{type:'calibration.propose',id,data:{title:'候选',sourceUrl:'https://example.edu/rules',ruleVersion:'candidate',baseline:'train',holdout:'later',phase:'career',weights:{P:40,C:30,S:20,R:10}}}),p));
  const review=()=>call(mutate('career',reviewer.revision,{type:'calibration.review',id,data:{validation:'passed'}}),r);
  expect((await review()).status).toBe(403);
  await api.db.client.query("insert into journey_private_v4.evaluation_protocol(rule_id,min_cases,tolerated_loss,groups,baseline_set,holdout_set) values($1,1,0,array['college'],'train','later')",[id]);
  await api.db.client.query("insert into journey_private_v4.evaluation_cases(rule_id,partition,sample_key,group_id,source,actual,baseline,candidate) values($1,'train','duplicate','college','official-fixture',1,0.4,0.8),($1,'holdout','duplicate','college','official-fixture',1,0.4,0.8)",[id]);
  expect((await review()).status).toBe(403);
  await api.db.client.query("update journey_private_v4.evaluation_cases set sample_key='independent' where rule_id=$1 and partition='holdout'",[id]);
  expect((await review()).status).toBe(200);
  const pub=await ok(await call({op:'read',domain:'career'},q));
  const published=await ok(await call(mutate('career',pub.revision,{type:'calibration.publish',id,data:{}}),q));
  const publicPolicy=async()=>(await fetch(api.url+'/rpc/read_journey_policy_v4',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).json();
  expect((await publicPolicy()).career).toEqual({id,ruleVersion:'candidate',phase:'career',weights:{P:40,C:30,S:20,R:10}});
  await ok(await call(mutate('career',published.revision,{type:'calibration.rollback',id,data:{}}),q));expect((await publicPolicy()).career).toBeNull();
});

it('deduplicates published opportunity revisions and does not deliver a reschedule whose reminder time is already past',async()=>{
  const editor='00000000-0000-4000-8000-00000000000e',u='00000000-0000-4000-8000-000000000001';
  let sw=await ok(await call({op:'read',domain:'career'},editor)),uw=await ok(await call({op:'read',domain:'career'},u));
  const eventId=randomUUID(),when=(ms:number)=>new Date(Date.now()+ms).toISOString();
  const data={title:'合成宣讲',careerId:'electrical-automation',region:'430100',sourceUrl:'https://example.edu/event',startAt:when(7*86400000),endAt:when(8*86400000),status:'active'};
  sw=await ok(await call(mutate('career',sw.revision,{type:'opportunity.save',id:eventId,data}),editor));
  uw=await ok(await call(mutate('career',uw.revision,{type:'subscription.save',data:{eventId,version:1,leadHours:48}}),u));
  expect(uw.notifications).toEqual([]);
  sw=await ok(await call(mutate('career',sw.revision,{type:'opportunity.save',id:eventId,data:{...data,startAt:when(3600000),endAt:when(86400000),version:1}}),editor));
  const checked=await ok(await call({op:'read',domain:'career'},u));
  expect(checked.notifications).toEqual([]);expect(sw.opportunities.find(x=>x.id===eventId)?.version).toBe(2);
});

it('empty legacy migration is concurrent with first decision and cannot change the visible revision or physical D1 head',async()=>{
  const fresh='00000000-0000-4000-8000-000000000011';await api.db.client.query("insert into auth.users(id,email) values($1,'fresh@example.test')",[fresh]);
  const prior=await ok(await call({op:'read',domain:'admissions'},fresh));expect(prior.revision).toBe(0);
  const [left,right]=await Promise.all([call({op:'legacy.read'},fresh),call({op:'legacy.read'},fresh)]);
  expect(left.status,await left.clone().text()).toBe(200);expect(right.status,await right.clone().text()).toBe(200);
  const [state]= (await api.db.client.query('select legacy_migrated,head,admission_revision::int,stamp::int from journey_private_v4.workspaces where owner=$1',[fresh])).rows;
  expect(state).toEqual({legacy_migrated:true,head:null,admission_revision:0,stamp:0});
  const confirm=mutate('admissions',prior.revision,{type:'decision.save',data:{careerIds:['software-development']}});
  const saved=await ok(await call(confirm,fresh));expect(saved.revision).toBe(1);
});

it('persists an immediately unreadable erasure fence if the second store fails, then retries without leaving documents or resurrecting a superseded command',async()=>{
  const u='00000000-0000-4000-8000-000000000012';await api.db.client.query("insert into auth.users(id,email) values($1,'erase@example.test')",[u]);
  const ad=await ok(await call({op:'read',domain:'admissions'},u));
  const old=mutate('admissions',ad.revision,{type:'decision.save',data:{careerIds:['electrical-automation'],major:'已删除原件'}});
  await ok(await call(old,u));
  const career=await ok(await call({op:'read',domain:'career'},u));
  const clear=mutate('career',career.revision,{type:'account.erase',data:{confirm:true}});
  const actual=db.batch.bind(db);db.batch=async()=>{throw Error('Synthetic D1 cleanup failure');};
  try{
    expect((await call(clear,u)).status).toBe(503);
    expect((await call({op:'read',domain:'admissions'},u)).status).toBe(503);
    expect((await api.db.client.query('select erasing,pending from journey_private_v4.workspaces where owner=$1',[u])).rows).toEqual([{erasing:true,pending:true}]);
  }finally{db.batch=actual;}
  const erased=await call(clear,u);expect(erased.status,await erased.clone().text()).toBe(200);expect(await erased.json()).toEqual({erased:true});
  expect((await api.db.client.query('select count(*)::int n from auth.users where id=$1',[u])).rows[0].n).toBe(0);
  expect(db.sql.prepare("select count(*) n from admission_workspaces where records like '%已删除原件%'").get().n).toBe(0);
  expect((await call(old,u)).status).toBe(403);
});

it('returns 10/20 for a consented interview-independent risk cohort and suppresses the old report after a contributor leaves',async()=>{
  const op='00000000-0000-4000-8000-000000000010';
  await api.db.client.query("insert into journey_private_v4.roles values($1,'operator','all') on conflict do nothing",[op]);
  const students=Array.from({length:20},(_,i)=>'00000000-0000-4000-8000-'+(256+i).toString(16).padStart(12,'0'));
  for(const [i,owner] of students.entries()){
    await api.db.client.query("insert into auth.users(id,email) values($1,$2)",[owner,'metric'+i+'@example.test']);
    await api.db.client.query("insert into journey_private_v4.workspaces(owner,consents) values($1,'{\"operations\":true,\"school\":false,\"transfer\":false,\"calibration\":false}')",[owner]);
    await api.db.client.query("insert into journey_private_v4.events(owner,purpose,source_domain,command_id,kind,at,facts) values($1,'operations','career',$2,'warning','2025-01-02T00:00Z',$3)",[owner,randomUUID(),{category:'risk',context:'job',objectId:'j'}]);
    if(i<10)await api.db.client.query("insert into journey_private_v4.events(owner,purpose,source_domain,command_id,kind,at,facts) values($1,'operations','career',$2,'change','2025-01-30T00:00Z',$3)",[owner,randomUUID(),{context:'job',objectId:'j'}]);
  }
  const fetchReport=async()=>{const response=await call({op:'report',audience:'operations',period:'2025-01'},op);expect(response.status,await response.clone().text()).toBe(200);return (await response.json()).groups.find((g:{metric:string})=>g.metric==='changedAfterWarning');};
  expect(await fetchReport()).toEqual({metric:'changedAfterWarning',status:'ready',numerator:10,denominator:20,unknown:0});
  const owner=students[0]!;await ok(await call(mutate('career',0,{type:'consent.set',data:{purpose:'operations',enabled:false}}),owner));
  expect(await fetchReport()).toEqual({metric:'changedAfterWarning',status:'suppressed'});
});
it('records only authorized admissions risk impressions, in their own domain and without changing a personal decision revision',async()=>{
  const owner=randomUUID();await api.db.client.query("insert into auth.users(id,email) values($1,'risk@example.test')",[owner]);
  const career=await ok(await call({op:'read',domain:'career'},owner));
  const warn={type:'warning.seen',data:{objectId:'public-plan-a',context:'admissions',category:'constraint',ruleVersion:'v1'}};
  await ok(await call(mutate('admissions',0,warn),owner));
  const counts=async()=>(await api.db.client.query('select purpose,kind from journey_private_v4.events where owner=$1 order by kind',[owner])).rows;
  expect(await counts()).toEqual([]);
  await api.db.client.query("insert into journey_private_v4.memberships values($1,'r','dept','grade','class')",[owner]);
  const granted=await ok(await call(mutate('career',career.revision,{type:'consent.set',data:{purpose:'school',enabled:true}}),owner));
  const original=mutate('admissions',0,warn);
  const result=await ok(await call(original,owner));expect(result.revision).toBe(0);expect(result.records).toEqual({});
  await ok(await call(original,owner));expect((await call(mutate('career',granted.revision,warn),owner)).status).toBe(400);
  await ok(await call(mutate('admissions',0,{type:'choice.change',data:{objectId:'public-plan-a',context:'admissions'}}),owner));
  expect(await counts()).toEqual([{purpose:'school',kind:'change'},{purpose:'school',kind:'warning'}]);
});

it('rejects invalid or ambiguous opportunity dates and states and cannot subscribe to finished, recalled, or stale revisions',async()=>{
  const editor='00000000-0000-4000-8000-00000000000e',student='00000000-0000-4000-8000-000000000001',id=randomUUID();
  let staff=await ok(await call({op:'read',domain:'career'},editor));
  const base={sourceUrl:'https://example.edu/talk',title:'行为时间校验',startAt:'2099-02-28T12:00:00+08:00',status:'published'};
  const publish=(data:Record<string,unknown>)=>call(mutate('career',staff.revision,{type:'opportunity.save',id,data:{...base,...data}}),editor);
  for(const invalid of [{endAt:'未定'},{endAt:'2099-02-30T13:00:00+08:00'},{startAt:'2099-02-28'},{startAt:'2099-02-30T12:00:00Z'},{status:'随便填写'}])
    expect((await publish(invalid)).status,JSON.stringify(invalid)).toBe(400);
  staff=await ok(await publish({startAt:'2020-02-27T00:00:00Z',endAt:'2020-02-28T00:00:00Z'}));
  const me=await ok(await call({op:'read',domain:'career'},student));
  const subscribe=(version:number)=>call(mutate('career',me.revision,{type:'subscription.save',data:{eventId:id,version,leadHours:0}}),student);
  expect((await subscribe(1)).status).toBe(400);expect((await publish({})).status).toBe(409);
  staff=await ok(await publish({status:'withdrawn',version:1}));expect((await subscribe(2)).status).toBe(400);
  staff=await ok(await publish({version:2}));expect((await subscribe(2)).status).toBe(400);expect((await subscribe(3)).status).toBe(200);
});
it('only carries explicitly selected growth revisions into an application, and retracts derived data from every application without removing independent applications',async()=>{
  const owner=randomUUID(),profile=randomUUID(),proof=randomUUID(),app=randomUUID(),second=randomUUID();
  await api.db.client.query("insert into auth.users(id,email) values($1,'growthgrant@example.test')",[owner]);
  let state=await ok(await call({op:'read',domain:'career'},owner));
  const invoke=(type:string,id:string|undefined,data:Record<string,unknown>)=>call(mutate('career',state.revision,{type,...(id?{id}:{}),data}),owner);
  const save=async(type:string,id:string|undefined,data:Record<string,unknown>)=>{state=await ok(await invoke(type,id,data));};
  const target={careerId:'school-teacher',directionId:'primary-chinese'},term='2026秋';
  await save('evidence.save',proof,{...target,term,title:'试讲教案',contribution:'本人编写的材料'});
  await save('profile.save',profile,{...target,term});
  await save('evidence.save',proof,{...target,term,title:'私人新材料',contribution:'未授权的新版本'});
  const info={...target,title:'外部语文教师岗位',origin:'external',stage:'已投递',reason:'我的独立理由',keywords:['本人手工录入的词']};
  const version={profileId:profile,profileVersion:1};
  const grant={...version,...target,evidenceRefs:[{id:proof,version:1}]};
  expect((await invoke('application.save',app,{...info,...version})).status).toBe(403);
  expect((await invoke('growth.use',undefined,{...grant,evidenceRefs:[{id:proof,version:2}]})).status).toBe(400);
  expect((await invoke('growth.use',undefined,{...grant,careerId:'electrical-automation'})).status).toBe(400);
  await save('growth.use',undefined,grant);
  expect(state.records.jobGrowth?.[0]?.data.evidence).toEqual([{id:proof,version:1,title:'试讲教案',contribution:'本人编写的材料'}]);
  expect((await invoke('application.save',app,{...info,...version,directionId:'mathematics'})).status).toBe(403);
  await save('application.save',app,{...info,...version});await save('application.save',app,{...info,...version,stage:'面试'});
  await save('application.save',second,{...info,reason:'本人另一条独立申请'});
  const history=state.records.application!;expect(history.filter(x=>x.id===app)).toHaveLength(2);
  expect(history.filter(x=>x.id===app).every(x=>JSON.stringify(x.data.growthSource).includes('试讲教案'))).toBe(true);
  expect(JSON.stringify(history)).not.toContain('未授权的新版本');
  await save('growth.revoke',undefined,{});
  expect(state.records.jobGrowth??[]).toEqual([]);
  const remaining=state.records.application!;expect(new Set(remaining.map(x=>x.id)).size).toBe(2);
  expect(remaining.filter(x=>x.id===app).every(x=>!('growthSource'in x.data)&&!('profileVersion'in x.data)&&x.data.reason==='我的独立理由')).toBe(true);
  expect(remaining.find(x=>x.id===app)?.data.keywords).toEqual(['本人手工录入的词']);
  expect(remaining.find(x=>x.id===app)?.data.applicationSnapshot).toBeTruthy();
  expect(state.records.evidence).toHaveLength(2);
  await save('growth.use',undefined,grant);await save('evidence.remove',proof,{});
  expect(state.records.jobGrowth??[]).toEqual([]);expect(state.records.application).toHaveLength(3);
});
it('computes a protected major-to-occupation-to-actual-city cohort through signed APIs and removes a published cohort on withdrawal',async()=>{
  const staff=randomUUID(),members=Array.from({length:20},()=>randomUUID()),scope='example-school/faculty/year/class';
  await api.db.client.query("insert into auth.users(id,email) values($1,'flowstaff@example.test')",[staff]);
  await api.db.client.query("insert into journey_private_v4.roles values($1,'counselor',$2)",[staff,scope]);
  await api.db.client.query("insert into journey_private_v4.calendars values('2025-09',$1,$2)",[scope,{cohort:2025,academicStart:'2024-09-01',graduationDay:'2025-06-30',term:'春',termStart:'2025-02-01',termEnd:'2025-07-01'}]);
  for(let i=0;i<members.length;i++){
    const owner=members[i]!;
    await api.db.client.query('insert into auth.users(id,email) values($1,$2)',[owner,'flow'+i+'@example.test']);
    await api.db.client.query("insert into journey_private_v4.memberships values($1,'example-school','faculty','year','class')",[owner]);
    let state=await ok(await call({op:'read',domain:'career'},owner));
    state=await ok(await call(mutate('career',state.revision,{type:'consent.set',data:{purpose:'school',enabled:true}}),owner));
    state=await ok(await call(mutate('career',state.revision,{type:'profile.save',data:{careerId:'software-testing',cohort:2025,term:'春',major:'软件技术',education:'college'}}),owner));
    if(i<10)await ok(await call(mutate('career',state.revision,{type:'outcome.save',data:{status:'employed',careerId:'software-testing',region:'430100'}}),owner));
  }
  // Replay only these synthetic server events into a closed cohort.
  await api.db.client.query("update journey_private_v4.events set at=case when kind='outcome' then '2025-06-15'::timestamptz else '2025-03-01'::timestamptz end where owner=any($1::uuid[])",[members]);
  const report=async()=>await (await call({op:'report',audience:'school',period:'2025-09',scope},staff)).json();
  expect((await report()).flows).toEqual({status:'ready',cohort:2025,scope,total:20,unknown:10,rows:[{major:'college|510203',career:'software-testing',region:'430100',count:10}]});
  const departing=members[0]!,state=await ok(await call({op:'read',domain:'career'},departing));
  await ok(await call(mutate('career',state.revision,{type:'consent.set',data:{purpose:'school',enabled:false}}),departing));
  expect((await report()).flows).toEqual({status:'suppressed',cohort:2025,scope});
});
it('audits explicit changes of purpose with server times and preserves only the school ledger’s class membership',async()=>{
  const owner=randomUUID();await api.db.client.query("insert into auth.users(id,email) values($1,'audit@example.test')",[owner]);
  await api.db.client.query("insert into journey_private_v4.memberships values($1,'secret-school','dept','grade','class')",[owner]);
  let state=await ok(await call({op:'read',domain:'career'},owner));
  expect(state.consentHistory??[]).toEqual([]);
  for(const purpose of ['school','operations']){
    const action=mutate('career',state.revision,{type:'consent.set',data:{purpose,enabled:true}});
    state=await ok(await call(action,owner));await ok(await call(action,owner));
  }
  state=await ok(await call(mutate('career',state.revision,{type:'study.enter'}),owner));
  state=await ok(await call(mutate('career',state.revision,{type:'consent.set',data:{purpose:'school',enabled:false}}),owner));
  expect(state.consentHistory?.map(row=>[row.purpose,row.enabled])).toEqual([['school',true],['operations',true],['school',false]]);
  expect(state.consentHistory?.every(row=>row.policyVersion&&Number.isFinite(Date.parse(row.at)))).toBe(true);
  expect((await api.db.client.query('select purpose,school from journey_private_v4.events where owner=$1',[owner])).rows).toEqual([{purpose:'operations',school:null}]);
  const app=randomUUID(),primary=randomUUID();
  state=await ok(await call(mutate('career',state.revision,{type:'application.save',id:app,data:{title:'本人申请',careerId:'school-teacher',stage:'已投递',origin:'external'}}),owner));
  state=await ok(await call(mutate('career',state.revision,{type:'primary.save',id:primary,data:{applicationId:app}}),owner));
  state=await ok(await call(mutate('career',state.revision,{type:'primary.remove',id:primary,data:{}}),owner));
  expect(state.records.primary??[]).toEqual([]);expect(state.records.application?.[0]?.id).toBe(app);
  state=await ok(await call(mutate('career',state.revision,{type:'outcome.save',data:{status:'seeking'}}),owner));
  state=await ok(await call(mutate('career',state.revision,{type:'outcome.withdraw',data:{}}),owner));
  expect((await api.db.client.query("select count(*)::int n from journey_private_v4.events where owner=$1 and kind='outcome'",[owner])).rows[0].n).toBe(0);
  expect((await api.db.client.query("select count(*)::int n from journey_private_v4.events where owner=$1 and kind='primaryJob'",[owner])).rows[0].n).toBe(0);
  state=await ok(await call(mutate('career',state.revision,{type:'domain.clear',data:{confirm:true}}),owner));
  expect(state.consentHistory??[]).toEqual([]);
});

it('binds a primary selection to the latest submitted application, freezes its target and revision, and retracts a reverted submission',async()=>{
  const owner=randomUUID(),app=randomUUID(),primary=randomUUID();
  await api.db.client.query("insert into auth.users(id,email) values($1,'primary-version@example.test')",[owner]);
  let state=await ok(await call({op:'read',domain:'career'},owner));
  const apply=(type:string,id:string,data:Record<string,unknown>)=>call(mutate('career',state.revision,{type,id,data}),owner);
  const save=async(type:string,id:string,data:Record<string,unknown>)=>{state=await ok(await apply(type,id,data));};
  await save('consent.set',randomUUID(),{purpose:'operations',enabled:true});
  const job={careerId:'school-teacher',directionId:'chinese',jobId:'teacher-x',batch:'2026秋',version:'公告一',title:'长沙语文教师',origin:'external'};
  expect((await apply('application.save',app,{...job,stage:'其他'})).status).toBe(400);
  await save('application.save',app,{...job,stage:'planned'});
  expect((await apply('primary.save',primary,{applicationId:app})).status).toBe(400);
  await save('application.save',app,{...job,stage:'已投递'});
  await save('primary.save',primary,{applicationId:app});
  const selected=state.records.primary![0]!;
  expect(selected.data).toMatchObject({applicationId:app,applicationVersion:2,careerId:'school-teacher',directionId:'chinese',jobId:'teacher-x',batch:'2026秋',jobVersion:'公告一',title:'长沙语文教师'});
  expect(Number.isFinite(Date.parse(selected.createdAt!))).toBe(true);
  for(const changed of [{careerId:'electrical-automation'},{directionId:'math'},{jobId:'teacher-y'},{batch:'2027春'},{version:'公告二'}])
    expect((await apply('application.save',app,{...job,...changed,stage:'面试'})).status).toBe(400);
  for(const stage of ['笔试','面试','已获录用','已结束'])await save('application.save',app,{...job,stage});
  expect(state.records.primary?.[0]).toEqual(selected);
  await save('application.save',app,{...job,stage:'待投递'});
  expect(state.records.primary??[]).toEqual([]);expect((await apply('primary.save',primary,{applicationId:app})).status).toBe(400);
  expect((await api.db.client.query("select count(*)::int n from journey_private_v4.events where owner=$1 and kind='primaryJob'",[owner])).rows[0].n).toBe(0);
  expect(state.records.application?.length).toBe(7);
});


it('A07/M04: binds independent cohorts to prospective predictions and consented API outcomes, then republishes only after review',async()=>{
  const train=randomUUID(),holdout=randomUUID(),other=randomUUID(),late=randomUUID(),editor=randomUUID(),reviewer=randomUUID(),publisher=randomUUID();
  const client=api.db.client;
  for(const owner of [train,holdout,other,late,editor,reviewer,publisher]){
    await client.query('insert into auth.users(id,email) values($1,$2)',[owner,owner+'@example.test']);
  }
  await client.query("insert into journey_private_v4.roles values($1,'editor','all'),($2,'reviewer','all'),($3,'publisher','all')",[editor,reviewer,publisher]);
  await client.query("insert into journey_private_v4.memberships values($1,'campus','section','2028','school-only')",[other]);
  const action=async(owner:string,type:string,data:Record<string,unknown>,id?:string)=>{
    const current=await ok(await call({op:'read',domain:'career'},owner));
    return mutate('career',current.revision,{type,data,...(id?{id}:{})});
  };
  const submit=async(owner:string,type:string,data:Record<string,unknown>,id?:string)=>
    ok(await call(await action(owner,type,data,id),owner));
  const grant=(u:string,enabled:boolean,purpose='calibration')=>submit(u,'consent.set',{purpose,enabled});
  const target='school-teacher';
  const outcome=(cohort:number,careerId=target)=>({status:'employed',careerId,region:'430100',cohort,origin:'external'});
  const eligible=async()=> (await readCalibrationOutcomes(client)).filter(x=>new Set<string>([train,holdout,other,late]).has(x.owner));
  await grant(train,true);await grant(holdout,true);await grant(other,true,'school');
  await grant(late,true,'operations');
  await submit(other,'outcome.save',outcome(2028));
  await submit(late,'outcome.save',outcome(2028));
  expect((await client.query("select purpose from journey_private_v4.events where owner in ($1,$2) order by purpose",[other,late])).rows)
    .toEqual([{purpose:'operations'},{purpose:'school'}]);
  await grant(late,true);
  expect(await eligible()).toEqual([]);

  const ruleId=randomUUID();
  const plan:EvaluationPlan={ruleId,minCases:1,toleratedLoss:0,groups:['college','technician'],trainCohort:2027,holdoutCohort:2028,
    forecasts:[
      {owner:train,cohort:2027,group:'college',career:target,baseline:0.4,candidate:0.8},
      {owner:holdout,cohort:2028,group:'college',career:target,baseline:0.4,candidate:0.8},
      {owner:late,cohort:2028,group:'technician',career:target,baseline:0.6,candidate:0.2},
    ]};
  const proposal={title:'合成候选',sourceUrl:'https://example.edu/protocol',phase:'career',ruleVersion:'r7',weights:{P:40,C:30,S:20,R:10},...calibrationLabels(plan)};
  await submit(editor,'calibration.propose',proposal,ruleId);
  const review=async()=> call(await action(reviewer,'calibration.review',{},ruleId),reviewer);
  const publish=async()=>call(await action(publisher,'calibration.publish',{},ruleId),publisher);
  await expect(registerCalibration(client,{...plan,trainCohort:2028})).rejects.toThrow(/cohort/);
  await expect(registerCalibration(client,{...plan,forecasts:[...plan.forecasts,{...plan.forecasts[1]!,owner:train}]})).rejects.toThrow(/owner/);
  await registerCalibration(client,plan);
  expect((await review()).status).toBe(403);
  await submit(train,'outcome.save',outcome(2027));
  const confirmation=await action(holdout,'outcome.save',outcome(2028));
  const original=await ok(await call(confirmation,holdout));
  expect((await ok(await call(confirmation,holdout))).revision).toBe(original.revision);
  expect((await eligible()).map(x=>x.owner).sort()).toEqual([train,holdout].sort());
  const incomplete={...plan,forecasts:plan.forecasts.map(x=>x.owner===holdout?{...x,cohort:2027}:x)};
  await expect(evaluateCalibration(client,incomplete)).rejects.toThrow('Insufficient forecast population');
  const polluted={...incomplete,forecasts:incomplete.forecasts.map(x=>x.owner===train?{...x,cohort:2028}:x)};
  await expect(evaluateCalibration(client,polluted)).rejects.toThrow(/protocol/);
  expect((await publish()).status).toBe(403);
  expect(await evaluateCalibration(client,plan)).toEqual({train:1,holdout:1,passed:false});
  expect((await review()).status).toBe(403);
  await submit(late,'outcome.save',outcome(2027));
  await expect(evaluateCalibration(client,plan)).rejects.toThrow('Outcome cohort does not match forecast');
  expect((await review()).status).toBe(403);
  await submit(late,'outcome.save',outcome(2028));
  // College improves by 0.32 but the technician group regresses by 0.48.
  expect(await evaluateCalibration(client,plan)).toEqual({train:1,holdout:2,passed:false});
  expect((await review()).status).toBe(403);
  await submit(late,'outcome.save',outcome(2028,'electrical-automation'));
  expect(await evaluateCalibration(client,plan)).toEqual({train:1,holdout:2,passed:true});
  expect(await evaluateCalibration(client,plan)).toEqual({train:1,holdout:2,passed:true});
  const cases=await client.query('select partition,group_id,actual from journey_private_v4.evaluation_cases where rule_id=$1 order by partition,group_id',[ruleId]);
  expect(cases.rows).toEqual([{partition:'holdout',group_id:'college',actual:1},{partition:'holdout',group_id:'technician',actual:0},{partition:'train',group_id:'college',actual:1}]);
  expect((await publish()).status).toBe(403);
  await ok(await review());await ok(await publish());
  const policy=async()=>(await fetch(api.url+'/rpc/read_journey_policy_v4',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).json();
  expect((await policy()).career?.id).toBe(ruleId);
  await submit(publisher,'calibration.rollback',{},ruleId);
  expect((await policy()).career).toBeNull();
  await grant(holdout,false);
  await submit(train,'outcome.withdraw',{});
  expect((await eligible()).map(x=>x.owner)).toEqual([late]);
  expect((await client.query('select owner from journey_private_v4.evaluation_cases where rule_id=$1',[ruleId])).rows).toEqual([{owner:late}]);
  await grant(holdout,true);
  expect((await eligible()).map(x=>x.owner)).toEqual([late]);
  await grant(late,false,'operations');
  const personal=await submit(late,'application.save',{title:'自填岗位',careerId:'school-teacher',stage:'已投递',origin:'external'});
  expect(personal.records.application).toHaveLength(1);
  expect((await eligible()).map(x=>x.owner)).toEqual([late]);
},30000);

it.each([
  ['cohort','proposed'],
  ['occupation','reviewed'],
  ['seeking','published'],
] as const)('A07/refresh: %s changes invalidate the %s evaluation even before a repeat evaluation',async(change,stage)=>{
  const client=api.db.client;
  const train=randomUUID(),first=randomUUID(),second=randomUUID(),editor=randomUUID(),reviewer=randomUUID(),publisher=randomUUID();
  for(const owner of [train,first,second,editor,reviewer,publisher]){
    await client.query('insert into auth.users(id,email) values($1,$2)',[owner,owner+'@example.test']);
  }
  await client.query("insert into journey_private_v4.roles values($1,'editor','all'),($2,'reviewer','all'),($3,'publisher','all')",[editor,reviewer,publisher]);
  const ruleId=randomUUID();
  const send=async(owner:string,type:string,data:Record<string,unknown>)=>{
    const current=await ok(await call({op:'read',domain:'career'},owner));
    return call(mutate('career',current.revision,{type,data,...(type.startsWith('calibration.')?{id:ruleId}:{})}),owner);
  };
  const review=()=>send(reviewer,'calibration.review',{});
  const publish=()=>send(publisher,'calibration.publish',{});
  const policy=async()=>(await fetch(api.url+'/rpc/read_journey_policy_v4',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).json();
  const passes=async()=>(await client.query('select journey_private_v4.evaluation_passes($1) as passed',[ruleId])).rows[0].passed;
  const state=async()=>(await client.query('select state from journey_private_v4.rules where id=$1',[ruleId])).rows[0].state;
  const sample=async()=>(await client.query('select count(*)::int as n from journey_private_v4.evaluation_cases where rule_id=$1 and owner=$2',[ruleId,first])).rows[0].n;
  const plan:EvaluationPlan={ruleId,minCases:1,toleratedLoss:0,groups:['technician'],trainCohort:2027,holdoutCohort:2028,
    forecasts:[train,first,second].map(owner=>({owner,cohort:owner===train?2027:2028,group:'technician',career:'electrical-automation',baseline:0.3,candidate:0.9}))};
  for(const owner of [train,first,second])await ok(await send(owner,'consent.set',{purpose:'calibration',enabled:true}));
  await ok(await send(editor,'calibration.propose',{title:'校准版本',sourceUrl:'https://example.edu/source',phase:'career',ruleVersion:'v8',
    weights:{P:40,C:30,S:20,R:10},...calibrationLabels(plan)}));
  await registerCalibration(client,plan);
  const employed={status:'employed',careerId:'electrical-automation',region:'430100',cohort:2028};
  for(const f of plan.forecasts)await ok(await send(f.owner,'outcome.save',{...employed,cohort:f.cohort}));
  expect(await evaluateCalibration(client,plan)).toEqual({train:1,holdout:2,passed:true});
  expect(await sample()).toBe(1);
  if(stage!=='proposed')await ok(await review());
  if(stage==='published'){await ok(await publish());expect((await policy()).career.id).toBe(ruleId);}
  expect(await state()).toBe(stage);
  await ok(await send(first,'outcome.save',change==='cohort'?{...employed,cohort:2027}:
    change==='occupation'?{...employed,careerId:'school-teacher'}:{status:'seeking',cohort:2028}));
  expect.soft(await sample()).toBe(0);
  expect.soft(await passes()).toBe(false);
  expect.soft(await state()).toBe(stage==='proposed'?'proposed':'needs-review');
  expect.soft((await policy()).career).toBeNull();
  if(stage==='proposed'){
    await expect(evaluateCalibration(client,plan)).rejects.toThrow('Outcome cohort does not match forecast');
    expect.soft(await passes()).toBe(false);
  }
  expect.soft((await review()).status).toBe(403);
  expect.soft((await publish()).status).toBe(403);
  if(stage==='proposed'){
    await ok(await send(first,'outcome.save',employed));
    expect((await review()).status).toBe(403);
    expect((await evaluateCalibration(client,plan)).passed).toBe(true);
    await ok(await review());await ok(await publish());
    await ok(await send(publisher,'calibration.rollback',{}));
  }
},30000);

it('A07/refresh migration: retains an independent valid release for the same owner and revokes execution grants',async()=>{
  const {readFile}=await import('node:fs/promises');
  const upgrade=await readFile('supabase/migrations/20261212140500_calibration_outcome_refresh.sql','utf8');
  const client=api.db.client,owner=randomUUID(),latest=randomUUID(),obsolete=randomUUID();
  await client.query('begin');
  try{
    await client.query(`
      drop trigger journey_expire_outcome_evaluation on journey_private_v4.events;
      drop function journey_private_v4.on_outcome_event();
      drop function journey_private_v4.expire_outcome_evaluation(uuid,text);`);
    await client.query("insert into auth.users(id,email) values($1,'legacy-eval@example.test')",[owner]);
    await client.query("insert into journey_private_v4.workspaces(owner,consents) values($1,'{\"calibration\":true}')",[owner]);
    await client.query(`insert into journey_private_v4.events(owner,purpose,source_domain,command_id,kind,at,facts)
      values($1,'calibration','career',$2,'outcome','2026-06-02','{}'),
            ($1,'calibration','career',$3,'outcome','2026-06-01','{}')`,[owner,latest,obsolete]);
    for(const [id,command] of [['migration-latest',latest],['migration-obsolete',obsolete]]){
      await client.query("insert into journey_private_v4.rules(id,entry,state) values($1,'{}','published')",[id]);
      await client.query("insert into journey_private_v4.evaluation_protocol(rule_id,min_cases,tolerated_loss,groups,baseline_set,holdout_set) values($1,1,0,array['college'],'train','later')",[id]);
      await client.query(`insert into journey_private_v4.evaluation_cases(rule_id,partition,sample_key,group_id,owner,source,actual,baseline,candidate)
        values($1,'holdout','participant','college',$2,$3,1,0.4,0.8)`,[id,owner,'outcome:'+command]);
    }
    await client.query(upgrade);
    expect((await client.query("select id,state from journey_private_v4.rules where id like 'migration-%' order by id")).rows).toEqual([
      {id:'migration-latest',state:'published'},{id:'migration-obsolete',state:'needs-review'}]);
    expect((await client.query('select rule_id from journey_private_v4.evaluation_cases where owner=$1',[owner])).rows).toEqual([{rule_id:'migration-latest'}]);
    for(const role of ['anon','authenticated']){
      const check=await client.query(`select has_function_privilege($1,'journey_private_v4.expire_outcome_evaluation(uuid,text)','execute') as allowed`,[role]);
      expect(check.rows).toEqual([{allowed:false}]);
    }
  }finally{await client.query('rollback');}
});

// A08: the consent box names title and personal contribution. Only id/version
// establish provenance. Independent material, including verification notes, stays intact.
async function growthFixture(){
  const owner=randomUUID(),profile=randomUUID(),id=randomUUID(),application=randomUUID();
  const client=api.db.client;
  await client.query('insert into auth.users(id,email) values($1,$2)',[owner,owner+'@example.test']);
  const read=async()=>ok(await call({op:'read',domain:'career'},owner));
  let state=await read();
  const send=(type:string,data:Record<string,unknown>,id?:string)=>call(mutate('career',state.revision,{type,...(id?{id}:{}),data}),owner);
  const save=async(type:string,data:Record<string,unknown>,id?:string)=>(state=await ok(await send(type,data,id)));
  const target={careerId:'school-teacher',directionId:'junior-chinese'},version=1;
  const ref={id,version},copy={...ref,title:'合成教案',contribution:'课堂演练'};
  const original={...target,title:copy.title,contribution:copy.contribution,verificationMethod:'私有核验文字',url:'https://example.test/owner-only',term:'2027年春'};
  await save('evidence.save',original,id);
  await save('profile.save',{...target,term:original.term},profile);
  const locator={profileId:profile,profileVersion:1};
  const grant={...locator,...target,evidenceRefs:[ref]};
  const job={...target,origin:'external',stage:'已投递',title:'语文岗',reason:'本人独立说明'};
  const getStored=async()=>(await client.query('select records,stamp,revision from journey_private_v4.workspaces where owner=$1',[owner])).rows[0];
  function verify(records:Workspace['records']){
    expect(records.evidence?.[0]?.data).toMatchObject(original);
    const data=records.jobGrowth?.[0]?.data;
    expect(data).toEqual({...grant,grantedAt:expect.any(String),evidence:[copy]});
    expect(records.application).toHaveLength(2);
    for(const row of records.application!){
      expect(row.data.reason).toBe(job.reason);
      expect(row.data.growthSource).toEqual({...grant,grantId:records.jobGrowth![0]!.id,grantedAt:data?.grantedAt,evidence:[copy]});
    }
  }
  const grantRequest=mutate('career',state.revision,{type:'growth.use',data:grant});
  const replay=async()=>ok(await call(grantRequest,owner));
  async function linked(){
    state=await replay();
    await save('application.save',{...job,...locator},application);
    await save('application.save',{...job,stage:'面试'},application);
  }
  async function legacy(){
    await linked();
    const {records}=await getStored();
    const polluted={...copy,verificationMethod:original.verificationMethod,url:original.url,extra:'未获授权的备注'};
    for(const payload of [records.jobGrowth[0].data,...records.application.map((e:{data:{growthSource:unknown}})=>e.data.growthSource)]){
      payload.evidence=[polluted,{...copy,version:2,title:'未选择的版本'}];
      payload.evidenceRefs=[{...ref,privateNote:'旧引用夹带的文字'}];
      payload.unselected='旧副本多余字段';
    }
    await client.query('update journey_private_v4.workspaces set records=$2 where owner=$1',[owner,records]);
    return records;
  }
  return {read,send,save,grant,ref,copy,verify,linked,legacy,getStored,application,job,replay};
}

it('A08/minimum: only authorized evidence keys reach active and historical application copies and the stored rows',async()=>{
  const f=await growthFixture();
  await f.linked();
  f.verify((await f.read()).records);
  f.verify((await f.getStored()).records);
});
it('A08/minimum: evidenceRefs cannot introduce a client note into a derived copy',async()=>{
  const f=await growthFixture();
  const reply=await f.send('growth.use',{...f.grant,evidenceRefs:[{...f.ref,privateNote:'仅供本人核实'}]});
  expect(reply.status).toBe(400);
  expect((await f.read()).records.jobGrowth).toBeUndefined();
  expect((await f.getStored()).records.jobGrowth).toBeUndefined();
});
it('A08/minimum: legacy copies stay private on read or resave, and withdrawal leaves independent originals',async()=>{
  const f=await growthFixture();
  const source=await f.legacy();
  f.verify((await f.read()).records);
  f.verify((await f.replay()).records);
  const updated=await f.save('application.save',{...f.job,stage:'已结束'},f.application);
  expect(updated.records.application).toHaveLength(3);
  const clean=await f.getStored();
  for(const records of [updated.records,clean.records]){
    expect(records.jobGrowth[0].data.evidence).toEqual([f.copy]);
    expect(records.application).toHaveLength(3);
    for(const row of records.application){
      expect(row.data.growthSource.evidenceRefs).toEqual([f.ref]);
      expect(row.data.growthSource.evidence).toEqual([f.copy]);
      expect(row.data.growthSource).not.toHaveProperty('unselected');
    }
  }
  await f.save('growth.revoke',{});
  for(const records of [(await f.read()).records,(await f.replay()).records,(await f.getStored()).records]){
    expect(records.jobGrowth).toBeUndefined();
    expect(records.application).toHaveLength(3);
    for(const row of records.application){
      expect(row.data).not.toHaveProperty('growthSource');
      expect(row.data).not.toHaveProperty('profileId');
      expect(row.data.reason).toBe('本人独立说明');
    }
    expect(records.evidence).toEqual(source.evidence);
    expect(records.profile).toEqual(source.profile);
  }
});

it('A08/minimum: upgrading old workspaces rewrites only derived copies once and invalidates stale revisions',async()=>{
  const {readFile}=await import('node:fs/promises');
  const f=await growthFixture();
  const source=await f.legacy();
  const before=await f.getStored();
  const upgrade=await readFile('supabase/migrations/20261213073100_growth_minimal_copies.sql','utf8');
  await api.db.client.query(upgrade);
  const after=await f.getStored();
  f.verify(after.records);
  expect(after.records.profile).toEqual(source.profile);
  expect(after.records.evidence).toEqual(source.evidence);
  const originalRows=source.application.map((e:{data:{applicationSnapshot:unknown}})=>e.data.applicationSnapshot);
  expect(after.records.application.map((e:{data:{applicationSnapshot:unknown}})=>e.data.applicationSnapshot)).toEqual(originalRows);
  expect(Number(after.revision)).toBe(Number(before.revision)+1);
  expect(Number(after.stamp)).toBe(Number(before.stamp)+1);
  expect((await f.send('application.save',{...f.job,stage:'已结束'},f.application)).status).toBe(409);
  await api.db.client.query(upgrade);
  expect(await f.getStored()).toEqual(after);
});
