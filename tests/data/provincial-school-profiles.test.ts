import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {expect,it} from 'vitest';
import registry from '../../src/modules/admissions/adapters/school-designations.json';
import {getSchoolProfile,type SchoolRegistry} from '../../src/modules/admissions';

const catalog={window:{} as {GaojiuAdmissionsData?:{schools:{name:string;code:string;province:string}[]}}};
runInNewContext(readFileSync('dist/admissions-data.js','utf8'),catalog);
const schools=catalog.window.GaojiuAdmissionsData!.schools;
const input:SchoolRegistry=registry;

it('shows Shenzhen University’s institution-level Guangdong designation with its source',()=>{
  const school=schools.find(s=>s.name==='深圳大学')!;
  const profile=getSchoolProfile(school,input);
  expect(profile.provincialStatus).toBe('yes');
  expect(profile.provincialLabels.join(' ')).toContain('高水平大学重点建设高校');
  expect(profile.sources.some(s=>new URL(s.url).hostname==='szeb.sz.gov.cn')).toBe(true);
  expect(profile.designations.find(d=>d.key==='doubleFirstClass')?.status).toBe('no');
  expect(profile.provincialVerifiedAt).toBe('2026-12-11');
  expect(profile.verifiedAt).toBe('2026-12-02');
});

it.each([
  ['浙江工业大学','浙江省重点建设高校（2014年第一批）'],
  ['河北工业大学','河北省属重点骨干大学'],
  ['新疆财经大学','新疆维吾尔自治区重点大学']
])('keeps the documented regional designation for %s', (name,label)=>{
  const school=schools.find(s=>s.name===name)!;
  expect(getSchoolProfile(school,input).provincialLabels).toContain(label);
});

it('does not transfer a parent university’s provincial project to an independent college',()=>{
  const school=schools.find(s=>s.name==='南昌大学科学技术学院')!;
  expect(getSchoolProfile(school,input).provincialStatus).toBe('unknown');
  expect(getSchoolProfile(school,input).provincialVerifiedAt).toBe('');
});

it('resolves every provincial entry to exactly one catalogue entity and displays its cited labels',()=>{
  const regions=Object.entries(input.provincial??{});
  expect(regions.length).toBeGreaterThan(0);
  for(const [code,entry] of regions){
    const matches=schools.filter(s=>s.code===code);
    expect(matches,code).toHaveLength(1);
    const p=getSchoolProfile(matches[0]!,input);
    expect(p.provincialLabels,code).toEqual(entry.labels);
    expect(entry.sourceIds.length,code).toBeGreaterThan(0);
    expect(p.sources.map(s=>s.id),code).toEqual(expect.arrayContaining([...entry.sourceIds]));
    expect(p.featureTags.map(t=>t.label),code).toEqual(expect.arrayContaining([...entry.labels]));
  }
});

it('reconciles every regional audit total to the published catalogue and registry',()=>{
  const report=readFileSync('docs/data/省级重点及整校建设院校核查.md','utf8');
  const rows=[...report.matchAll(/^\| ([^|]+?) \| (\d+) \| (\d+) \| (\d+) \| (\d+) \| (\d+) \|$/gm)];
  const provinces=new Set(schools.map(s=>s.province));
  expect(rows.map(row=>row[1]).sort()).toEqual([...provinces].sort());
  for(const [,province,catalogue,previous,added,after,unknown] of rows){
    const local=schools.filter(s=>s.province===province);
    const before=local.filter(s=>['湖北大学','江西师范大学'].includes(s.name)).length;
    const confirmed=local.filter(s=>getSchoolProfile(s,input).provincialStatus==='yes').length;
    expect([catalogue,previous,added,after,unknown].map(Number),province)
      .toEqual([local.length,before,confirmed-before,confirmed,local.length-confirmed]);
  }
});
