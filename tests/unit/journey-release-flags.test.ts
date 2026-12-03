import {expect,it,vi} from 'vitest';
import {serveJourneyWorker} from '../../hosting/journey-api/worker';
const url='https://gaojiu-journey-api.tanghongliang1024.chatgpt.site/api/journey/v4';
const env={DB:{} as never,SUPABASE_URL:'https://test.invalid',SUPABASE_PUBLISHABLE_KEY:'public'};
const origin='https://tanghongliang1024-boop.github.io';
it('returns unavailable when only the first database migration exists and the remote bridge is unconfigured',async()=>{
  const incomplete={DB:{prepare:()=>({first:async()=>({name:'admission_workspaces'})})} as never,SUPABASE_URL:'',SUPABASE_PUBLISHABLE_KEY:''};
  const r=await serveJourneyWorker(new Request('https://service.test/health'),incomplete);
  expect(r.status).toBe(503);
  expect(await r.json()).toMatchObject({ready:false});
});
const post=(payload:unknown)=>new Request(url,{method:'POST',headers:{origin,Authorization:'Bearer test-only','Content-Type':'application/json'},body:JSON.stringify(payload)});
const input=(type:string,data:Record<string,unknown>={})=>({op:'mutate',domain:'career',command:{type,data}});
it('publishes four independent, read-only flags to a guest across frontend origins',async()=>{
  const r=await serveJourneyWorker(new Request(url+'/features',{headers:{origin}}),{...env,JOURNEY_DISABLE_TRANSFER:'true'});
  expect(r.status).toBe(200);
  expect(await r.json()).toEqual({recommendations:true,transfer:false,notifications:true,schoolReports:true});
  expect(r.headers.get('Access-Control-Allow-Origin')).toBe('*');
});
it('pausing each function blocks new work but allows independent records, access, revocation and erasure',async()=>{
  const service=vi.fn(async()=>Response.json({revision:4,records:{},notifications:[{id:'x'}],consents:{}},{headers:{'Access-Control-Allow-Origin':origin}}));
  const flags={...env,JOURNEY_DISABLE_TRANSFER:'1',JOURNEY_DISABLE_NOTIFICATIONS:'1',JOURNEY_DISABLE_SCHOOL_REPORTS:'1',JOURNEY_DISABLE_RECOMMENDATIONS:'1'};
  for(const body of [input('transfer.apply'),input('growth.use'),input('application.save',{profileId:'old',profileVersion:1}),input('consent.set',{purpose:'transfer',enabled:true}),input('subscription.save'),{op:'report',audience:'school'},{op:'mutate',domain:'admissions',command:{type:'decision.save',data:{scores:{P:90}}}}]){
    const res=await serveJourneyWorker(post(body),flags,service);
    expect(res.status).toBe(503);expect(res.headers.get('Access-Control-Allow-Origin')).toBe(origin);
  }
  expect(service).not.toHaveBeenCalled();
  for(const body of [{op:'read',domain:'career'},input('growth.revoke'),input('consent.set',{purpose:'transfer',enabled:false}),input('domain.clear',{confirm:true}),input('account.erase',{confirm:true}),input('subscription.remove')]){
    const res=await serveJourneyWorker(post(body),flags,service);
    expect(res.status).toBe(200);expect(await res.json()).toMatchObject({revision:4,notifications:[]});
  }
});
