import {beforeAll,beforeEach,afterAll,test,expect} from 'vitest';
import {Client} from 'pg';
// @ts-expect-error Test-only actual PostgreSQL helper.
import {startDatabase} from '../../scripts/test/local-db.mjs';
import {GROWTH_CATALOG_V2} from '../../src/modules/careers/domain/catalog-v2';
import {assessV2,validateEvidenceV2} from '../../src/modules/learning/domain/engine-v2';
import type {GrowthCommandV2,GrowthProfileV2,GrowthWorkspaceV2,EvidenceInputV2} from '../../src/contracts/growth-v2';
const port=55470,user='00000000-0000-4000-8000-000000000001';
let db:Awaited<ReturnType<typeof startDatabase>>,serial=0;
const profile=():GrowthProfileV2=>({stage:'university',education:'college',major:'合成专业',goals:GROWTH_CATALOG_V2.catalog.careers.map(c=>({careerId:c.id,regionCodes:['430100']})),travel:'unknown',shifts:'unknown',phase:'foundation',admissionDate:'2025-09-01',expectedGraduationDate:'2028-06-30',claims:{}});
const material=():EvidenceInputV2=>({kind:'project',title:'合成程序',description:'实现课程练习',contribution:'实现校验',verification:'边界值复现',url:'',occurredOn:'2026-11-01',links:[{careerId:'software-development',requirementId:'dev-code'}]});
async function mutate(command:GrowthCommandV2,revision:number):Promise<GrowthWorkspaceV2>{
  const client=new Client({host:'127.0.0.1',port,user:'authenticator',password:'synthetic-local-test-only',database:'postgres'});await client.connect();
  try{await client.query('begin');await client.query('set local role authenticated');await client.query("select set_config('request.jwt.claims',$1,true)",[JSON.stringify({sub:user,role:'authenticated',email:'parity@example.test',is_anonymous:false})]);
    const result=await client.query('select public.mutate_growth_v2($1::jsonb,$2,$3::uuid,true) as result',[JSON.stringify(command),revision,'00000000-0000-4000-9000-'+String(++serial).padStart(12,'0')]);
    await client.query('commit');return result.rows[0].result.workspace as GrowthWorkspaceV2;
  }catch(error){await client.query('rollback');throw error;}finally{await client.end();}
}
beforeAll(async()=>{db=await startDatabase(port);await db.migrate();});
beforeEach(async()=>{await db.client.query('truncate growth_private.versions,growth_private.profiles cascade');});
afterAll(async()=>{if(db)await db.stop();});
type Scenario={name:string;change:(p:GrowthProfileV2)=>void;materials:()=>EvidenceInputV2[];truth:Record<string,string>;conflict?:boolean;count:number};
const scenarios:Scenario[]=[
  {name:'unknown and current phase remain conservative',change:()=>{},materials:()=>[],truth:{'dev-code':'unknown','qa-design':'unknown','electrical-safety':'unknown'},count:5},
  {name:'complete material is not verification and supports multiple requirements',change:p=>{p.claims['dev-code']='has';p.claims['qa-design']='has';},materials:()=>[{...material(),links:[{careerId:'software-development',requirementId:'dev-code'},{careerId:'software-testing',requirementId:'qa-design'}]}],truth:{'dev-code':'met','qa-design':'met','electrical-safety':'unknown'},count:5},
  {name:'long prose with missing contribution stays unknown',change:p=>{p.claims['dev-code']='has';},materials:()=>[{...material(),description:'字'.repeat(500),contribution:'\uFEFF\u3000\u00a0',verification:''}],truth:{'dev-code':'unknown'},count:5},
  {name:'explicit gap with material reports conflict',change:p=>{p.claims['dev-code']='lacks';},materials:()=>[material()],truth:{'dev-code':'gap'},conflict:true,count:5},
  {name:'high school exclusions coexist with self-reported not-applicable unknown',change:p=>{p.stage='high-school';p.claims['dev-code']='has';p.claims['qa-design']='lacks';p.claims['electrical-safety']='not_applicable';},materials:()=>[material()],truth:{'dev-code':'met','qa-design':'gap','electrical-safety':'unknown','dev-project':'not_applicable','qa-automation':'not_applicable','electrical-plc':'not_applicable'},count:5},
  {name:'job-search phase does not infer graduation or erase earlier profile stage',change:p=>{p.phase='job-search';p.expectedGraduationDate='2026-06-30';},materials:()=>[],truth:{'dev-code':'unknown'},count:5},
];
test.each(scenarios)('FR04/05 actual SQL and TS parity plus independent expected states: $name',async scenario=>{
  const p=profile();scenario.change(p);
  let w=await mutate({type:'upgrade',profile:p,catalogVersion:GROWTH_CATALOG_V2.version},0);
  for(const evidence of scenario.materials())w=await mutate({type:'evidence.save',id:null,evidence},w.revision);
  expect(w.assessment).not.toBeNull();expect(w.profile?.stage).toBe(p.stage);
  const preview=assessV2(p,w.evidence,GROWTH_CATALOG_V2,w.assessment!.evaluatedAt);
  const semantic=(a:typeof preview)=>({version:a.catalogVersion,engine:a.engineVersion,items:a.items.map(i=>({careerId:i.careerId,requirementId:i.requirementId,state:i.state,conflict:i.conflict,verified:i.verified,evidenceIds:[...i.evidenceIds].sort(),source:i.source})),suggestions:a.suggestions.map(s=>({templateKey:s.templateKey,phase:s.phase,priority:s.priority}))});
  expect(semantic(w.assessment!)).toEqual(semantic(preview));
  for(const [id,state] of Object.entries(scenario.truth))expect(w.assessment!.items.find(i=>i.requirementId===id)?.state).toBe(state);
  if(scenario.conflict)expect(w.assessment!.items.find(i=>i.requirementId==='dev-code')?.conflict).toBe(true);
  expect(w.assessment!.items.every(i=>i.verified===false)).toBe(true);
  expect(w.assessment!.suggestions).toHaveLength(scenario.count);
  expect(w.assessment!.suggestions.every(s=>s.phase===p.phase)).toBe(true);
  expect(w.tasks).toEqual([]);
});

// Independent input truth: legal HTTP(S) host/port syntax, not answers generated by either validator.
const urls=[
  {url:'https://example.test/project',valid:true},
  {url:'http://example.test:0/project',valid:true},
  {url:'http://example.test:65535/project',valid:true},
  {url:'http://[::1]:65535/project',valid:true},
  {url:'http://[',valid:false},
  {url:'http://example.test:99999',valid:false},
  {url:'http://example.test:65536/project',valid:false},
  {url:'http://[::gg]/project',valid:false},
  {url:'http://[::1]:-1/project',valid:false},
  {url:'http://:80/project',valid:false},
];
test.each(urls)('independent URL boundary $url is valid=$valid in preview and real owner RPC',async({url,valid})=>{
  const evidence={...material(),url};
  const current=await mutate({type:'upgrade',profile:profile(),catalogVersion:GROWTH_CATALOG_V2.version},0);
  if(valid){
    expect(validateEvidenceV2(evidence,GROWTH_CATALOG_V2,'2026-12-02').url).toBe(url);
    const saved=await mutate({type:'evidence.save',id:null,evidence},current.revision);
    expect(saved.evidence).toHaveLength(1);expect(saved.evidence[0]!.url).toBe(url);
  }else{
    expect(()=>validateEvidenceV2(evidence,GROWTH_CATALOG_V2,'2026-12-02')).toThrow();
    const result=await mutate({type:'evidence.save',id:null,evidence},current.revision).then(()=>({accepted:true}),(error:{code:string;hint:string})=>({accepted:false,code:error.code,hint:error.hint}));
    expect(result).toEqual({accepted:false,code:'P0001',hint:'validation'});
    expect((await db.client.query('select revision from growth_private.profiles where user_id=$1',[user])).rows[0].revision).toBe(String(current.revision));
    expect((await db.client.query('select count(*)::int as n from growth_private.evidence_items where user_id=$1',[user])).rows[0].n).toBe(0);
  }
});
