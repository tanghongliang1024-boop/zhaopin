import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { Client } from 'pg';
// @ts-expect-error Isolated real PostgreSQL infrastructure is a Node ESM helper.
import { startDatabase } from '../../scripts/test/local-db.mjs';
import { CATALOG } from '../../src/modules/careers/domain/catalog';
import { assess, validateProfile } from '../../src/modules/learning/domain/engine';
import type { DiagnosisState, Evidence, GrowthRecord, Profile } from '../../src/contracts/growth';

// Comparison of two production implementations supplements independent behavior
// tests. Equality alone cannot prove both implementations have the right rule.
const port=55437, user='00000000-0000-4000-8000-000000000001';
let db:Awaited<ReturnType<typeof startDatabase>>;
const base=():Profile=>({
  stage:'university',education:'unknown',major:'',term:'2026-秋',
  goals:CATALOG.careers.map(c=>({careerId:c.id,regionCodes:CATALOG.regions.map(r=>r.code)})),
  travel:'unknown',shifts:'unknown',evidence:[],taskStates:{},taskNotes:{},
});
const evidence=(requirementId:string,state:Evidence['state'],note='',title=''):Evidence=>({requirementId,state,title,note,url:'',date:''});
const key=(term:string)=>`growth-2026-12-v1|${term}|software-development|dev-code`;
async function save(profile:Profile):Promise<GrowthRecord> {
  const client=new Client({host:'127.0.0.1',port,user:'authenticator',password:'synthetic-local-test-only',database:'postgres'});
  await client.connect();
  try {
    await client.query('begin');
    await client.query('set local role authenticated');
    await client.query("select set_config('request.jwt.claims',$1,true)",[JSON.stringify({sub:user,role:'authenticated',email:'parity@example.test',is_anonymous:false})]);
    const result=await client.query('select public.save_growth_profile($1::jsonb,0,true) as value',[JSON.stringify(profile)]);
    await client.query('commit');
    return result.rows[0].value;
  } catch(error) {await client.query('rollback');throw error;} finally {await client.end();}
}
beforeAll(async()=>{db=await startDatabase(port);await db.migrate();});
beforeEach(async()=>{await db.client.query('truncate growth_private.versions,growth_private.profiles cascade');});
afterAll(async()=>{if(db)await db.stop();});

test('FR-002/004 TS and database use the exact 3-career, 9-requirement, 42-region catalog',async()=>{
  expect(CATALOG.careers).toHaveLength(3);
  expect(CATALOG.careers.flatMap(c=>c.requirements)).toHaveLength(9);
  expect(CATALOG.regions).toHaveLength(42);
  const row=(await db.client.query('select content from growth_private.catalog where version=$1',['growth-2026-12-v1'])).rows;
  expect(row).toHaveLength(1);
  expect(row[0].content).toEqual(CATALOG);
});

type Scenario={name:string;change:(p:Profile)=>void;states:Record<string,DiagnosisState>;taskCount?:number;taskState?:'todo'|'done'};
const scenarios:Scenario[]=[
  {name:'three goals with unknown evidence produce nine unknown items and at most five tasks',change:()=>{},states:{'dev-code':'unknown','qa-design':'unknown','electrical-safety':'unknown'},taskCount:5},
  {name:'four states coexist and self-reported n/a remains unknown',change:p=>{
    p.stage='high-school';p.evidence=[evidence('dev-code','has','独立完成输入校验与边界测试并记录预期结果和修改过程','合成学习成果'),evidence('qa-design','lacks'),evidence('electrical-safety','not_applicable')];
  },states:{'dev-code':'met','qa-design':'gap','electrical-safety':'unknown','dev-project':'not_applicable','qa-automation':'not_applicable','electrical-plc':'not_applicable'}},
  {name:'a short has explanation does not satisfy material completeness',change:p=>{p.evidence=[evidence('dev-code','has','学习说明'.repeat(4)+'已完成','合成短文')];},states:{'dev-code':'unknown'}},
  {name:'twenty Unicode code points meet the material threshold after ECMAScript whitespace trim',change:p=>{
    p.evidence=[evidence('dev-code','has','\uFEFF\u3000'+'🧪'.repeat(20)+'\u00A0','\u3000合成边界成果\uFEFF')];
  },states:{'dev-code':'met'}},
  {name:'completed current-term task does not satisfy an unknown requirement',change:p=>{p.taskStates[key(p.term)]='done';p.taskNotes[key(p.term)]='合成进度记录，不作为资格证明';},states:{'dev-code':'unknown'},taskState:'done'},
  {name:'completed old-term task does not mark the next term complete',change:p=>{p.taskStates[key(p.term)]='done';p.taskNotes[key(p.term)]='上一学期的合成备注';p.term='2027-春';},states:{'dev-code':'unknown'},taskState:'todo'},
  {name:'all explicitly missing skills remain gaps and tasks stay capped at five',change:p=>{
    p.evidence=CATALOG.careers.flatMap(c=>c.requirements.map(r=>evidence(r.id,'lacks')));
  },states:{'dev-code':'gap','qa-design':'gap','electrical-safety':'gap'},taskCount:5},
];

test.each(scenarios)('FR-007/008/009/010 real SQL/browser rule parity: $name',async scenario=>{
  const profile=base();scenario.change(profile);
  // Date validation uses an explicit date and all fixtures omit occurrence dates.
  const input=validateProfile(profile,CATALOG,'2026-12-02');
  const record=await save(input);
  expect(record.revision).toBe(1);
  expect(record.current).not.toBeNull();
  const snapshot=record.current!;
  const browser=assess(input,CATALOG,snapshot.savedAt);
  expect(snapshot.assessment).toEqual(browser);
  expect(snapshot.assessment.engineVersion).toBe('growth-rules-1.0.0');
  expect(snapshot.assessment.catalogVersion).toBe('growth-2026-12-v1');
  expect(snapshot.assessment.evaluatedAt).toBe(snapshot.savedAt);
  expect(snapshot.assessment.items).toHaveLength(9);
  for(const [id,state] of Object.entries(scenario.states)) expect(snapshot.assessment.items.find(i=>i.requirementId===id)?.state).toBe(state);
  if(scenario.taskCount!==undefined)expect(snapshot.assessment.tasks).toHaveLength(scenario.taskCount);
  if(scenario.taskState)expect(snapshot.assessment.tasks.find(t=>t.requirementId==='dev-code')?.status).toBe(scenario.taskState);
  expect(snapshot.assessment.tasks.length).toBeLessThanOrEqual(5);
});
