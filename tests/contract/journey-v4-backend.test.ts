import {afterAll,beforeAll,expect,it} from 'vitest';
import {randomUUID} from 'node:crypto';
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
beforeAll(async()=>{
  db=openJourneyD1();api=await startApi({pgPort:55861,apiPort:55862});
  await api.db.client.query('insert into journey_private_v4.bridge_secret(secret_hex) values($1)',[key]);
});
afterAll(async()=>{if(api)await api.stop();db?.close();});

async function call(body:Envelope,owner=a,origin='https://tanghongliang1024-boop.github.io'){
  const token=tokenFor(owner);
  return handleJourneyRequest(new Request('https://gaojiu-journey-api.tanghongliang1024.chatgpt.site/api/journey/v4',{
    method:'POST',headers:{authorization:'Bearer '+token,origin},body:JSON.stringify(body)
  }),{DB:db,SUPABASE_URL:'http://127.0.0.1:'+55862,SUPABASE_PUBLISHABLE_KEY:'synthetic',JOURNEY_BRIDGE_KEY:key},async(input,init)=>{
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
