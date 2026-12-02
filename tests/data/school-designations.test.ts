import {describe,it,expect} from 'vitest';
import fs from 'node:fs';
import vm from 'node:vm';
import registry from '../../src/modules/admissions/adapters/school-designations.json';
import supplemental from '../fixtures/sources/school-designations/supplemental-evidence.json';
import {getSchoolProfile,type SchoolRegistry} from '../../src/modules/admissions';
const input:SchoolRegistry=registry;
const context={window:{} as {GaojiuAdmissionsData?:{schools:{code:string;name:string}[]}}};
vm.runInNewContext(fs.readFileSync(fs.existsSync('admissions-data.js')?'admissions-data.js':'dist/admissions-data.js','utf8'),context);
const schools=context.window.GaojiuAdmissionsData!.schools;
describe('official designation data acceptance (independent official lists and audited identities)',()=>{
 it('maps the official 39 strong-foundation schools to 38 catalogue entities',()=>{
  expect(supplemental.strongFoundationOfficialNames).toHaveLength(39);
  expect(input.strongFoundation?.schoolCodes).toHaveLength(38);
  expect(supplemental.unmatched).toEqual(['国防科技大学']);
  expect(new Set(input.strongFoundation?.schoolCodes).size).toBe(38);
  for(const entry of supplemental.mapped){expect(schools.find(s=>s.code===entry.code)?.name).toBe(entry.name);expect(input.strongFoundation?.schoolCodes).toContain(entry.code)}
 });
 it.each([['中南大学','全国重点'],['湖南大学','全国重点'],['湖北大学','省重点'],['江西师范大学','省重点']])('%s has a separately sourced %s label',(name,label)=>{
  const school=schools.find(s=>s.name===name);expect(school).toBeDefined();
  const p=getSchoolProfile(school!,input);expect(p.featureTags.map(t=>t.label)).toContain(label);
  expect(input.attributes?.[school!.code]?.sourceIds.length).toBeGreaterThan(0);
 });
 it('does not add a key or strong-foundation label to an unverified independent college',()=>{
  const school=schools.find(s=>s.name==='南昌大学科学技术学院');expect(school).toBeDefined();
  expect(getSchoolProfile(school!,input).featureTags.map(t=>t.label)).not.toEqual(expect.arrayContaining(['全国重点']));
  expect(getSchoolProfile(school!,input).featureTags.map(t=>t.label)).not.toContain('强基计划');
 });
 it('retains the verified double-first-class round in domain metadata',()=>{expect(getSchoolProfile({name:'中南大学',code:'4143010533'},input).designations[2]?.scope).toContain('第二轮（2022年）')});
 it('covers all applicable catalogue entities; missing military institutions are not invented',()=>{
  expect(input.lists.project985?.schoolCodes).toHaveLength(38);
  expect(input.lists.project211?.schoolCodes).toHaveLength(112);
  expect(input.lists.doubleFirstClass?.schoolCodes).toHaveLength(144);
  for(const list of Object.values(input.lists)){expect(list.complete).toBe(true);expect(new Set(list.schoolCodes).size).toBe(list.schoolCodes.length);expect(list.schoolCodes.every(code=>schools.some(s=>s.code===code))).toBe(true);expect(list.sourceIds.length).toBeGreaterThan(0);for(const id of list.sourceIds)expect(input.sources.some(s=>s.id===id&&/^https?:\/\//.test(s.url))).toBe(true)}
 });
 const examples:[string,string[]][]=[['中南大学',['yes','yes','yes']],['南昌大学',['no','yes','yes']],['湘潭大学',['no','no','yes']],['北京协和医学院',['no','no','yes']],['中国科学院大学',['no','no','yes']],['南方科技大学',['no','no','yes']],['上海科技大学',['no','no','yes']],['上海体育大学',['no','no','yes']],['中国矿业大学（北京）',['no','yes','yes']],['中国地质大学（北京）',['no','yes','yes']],['中国石油大学（北京）',['no','yes','yes']],['长沙学院',['no','no','no']],['南昌大学科学技术学院',['no','no','no']],['中国矿业大学徐海学院',['no','no','no']]];
 it.each(examples)('%s has independently checked project memberships',(name,expected)=>{const school=schools.find(s=>s.name===name);expect(school,`${name} must exist`).toBeDefined();expect(getSchoolProfile(school!,input).designations.map(d=>d.status)).toEqual(expected)});
});
