import {beforeAll,afterAll,expect,test} from 'vitest';
import {mkdir,writeFile} from 'node:fs/promises';
// @ts-expect-error Node-only local service helper.
import {startApi,tokenFor} from '../../scripts/test/api-server.mjs';
let api:Awaited<ReturnType<typeof startApi>>;
const a='00000000-0000-4000-8000-000000000001',b='00000000-0000-4000-8000-000000000002';
const p={stage:'university',education:'unknown',major:'API合成资料',term:'2026-秋',goals:[{careerId:'software-testing',regionCodes:['420100']}],travel:'unknown',shifts:'unknown',evidence:[],taskStates:{},taskNotes:{}};
const rpc=(name:string,body:Record<string,unknown>={},token=tokenFor(a))=>fetch(api.url+'/rpc/'+name,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(name==='save_growth_profile'?{p_privacy_consent:true,...body}:body)});
beforeAll(async()=>{api=await startApi();});afterAll(async()=>{if(api)await api.stop();});
test('FR-005/007 real HTTP PostgREST RPC persists authoritative snapshot',async()=>{
  const save=await rpc('save_growth_profile',{p_profile:p,p_expected_revision:0});expect(save.status).toBe(200);const doc=await save.json();expect(doc.revision).toBe(1);expect(doc.current.assessment.items.map((x:{state:string})=>x.state)).toEqual(['unknown','unknown','unknown']);
  const read=await rpc('read_growth_profile');expect(await read.json()).toEqual(doc);
});
test('FR-006 JWT signature/expiry/anonymous rejected; private schema unexposed',async()=>{
  for(const token of ['',tokenFor(a,{exp:1}),tokenFor(a).slice(0,-8)+'tampered',tokenFor(a,{is_anonymous:true})]) {const r=await rpc('read_growth_profile',{},token);expect([401,403]).toContain(r.status);}
  const forged=await rpc('read_growth_profile',{user_id:a},tokenFor(b));expect(forged.status).toBe(404);
  const bRead=await rpc('read_growth_profile',{},tokenFor(b));expect((await bRead.json()).current).toBeNull();
  for(const path of ['/profiles','/versions','/growth_private.profiles'])expect((await fetch(api.url+path,{headers:{Authorization:'Bearer '+tokenFor(a)}})).status).toBe(404);
  const expose=await fetch(api.url+'/profiles',{headers:{Authorization:'Bearer '+tokenFor(a),'Accept-Profile':'growth_private'}});expect(expose.status).toBe(406);
});
test('FR-004/005 validation and conflicts return HTTP errors, not success',async()=>{
  const noConsent=await rpc('save_growth_profile',{p_profile:p,p_expected_revision:1,p_privacy_consent:false});expect(noConsent.status).toBe(403);
  const validation=await rpc('save_growth_profile',{p_profile:{...p,user_id:b},p_expected_revision:1});expect(validation.status).toBe(400);
  const conflict=await rpc('save_growth_profile',{p_profile:{...p,major:'别的修改'},p_expected_revision:0});expect(conflict.status).toBe(500);expect((await conflict.json()).code).toBe('40001');
});
test('NFR-001 two users each complete 20 real HTTP read/save cycles with p95 below 3s',async()=>{
  const durations:number[]=[];
  await Promise.all([a,b].map(async user=>{let record=await (await rpc('read_growth_profile',{},tokenFor(user))).json();for(let i=0;i<20;i++){
    const start=performance.now();
    const save=await rpc('save_growth_profile',{p_profile:{...p,major:'合成负载'+i},p_expected_revision:record.revision},tokenFor(user));expect(save.status).toBe(200);record=await save.json();
    const read=await rpc('read_growth_profile',{},tokenFor(user));expect(read.status).toBe(200);expect((await read.json()).revision).toBe(record.revision);durations.push(performance.now()-start);
  }}));
  durations.sort((x,y)=>x-y);const p95=durations[Math.ceil(durations.length*.95)-1]!;expect(p95).toBeLessThan(3000);
  await mkdir('artifacts/performance',{recursive:true});await writeFile('artifacts/performance/api.json',JSON.stringify({environment:'Local Windows PostgreSQL 17.12 + PostgREST 16.6, loopback',users:2,cyclesPerUser:20,requests:80,p95RoundTripPairMs:p95,maxMs:durations.at(-1),measuredAt:new Date().toISOString()},null,2));
});
test('FR-015 delete removes snapshots via actual endpoint and rejects late save',async()=>{
  const revision=(await (await rpc('read_growth_profile')).json()).revision;
  const response=await rpc('delete_growth_profile',{p_expected_revision:revision});expect(response.status).toBe(200);expect(await response.json()).toEqual({revision:revision+1,deleted:true,current:null,history:[]});
  const late=await rpc('save_growth_profile',{p_profile:p,p_expected_revision:revision});expect((await late.json()).code).toBe('40001');
});
