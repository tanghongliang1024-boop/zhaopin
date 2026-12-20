import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {expect,it} from 'vitest';
import registry from '../../src/modules/admissions/adapters/school-designations.json';
import {getSchoolProfile,type SchoolRegistry} from '../../src/modules/admissions';
import {createHash} from 'node:crypto';
import supplement from '../fixtures/sources/school-designations/regional-195-supplement.json';
import review from '../fixtures/sources/school-designations/regional-195.json';

const context={window:{} as {GaojiuAdmissionsData:{schools:{name:string;code:string}[]}}};
runInNewContext(readFileSync('dist/admissions-data.js','utf8'),context);
const schools=context.window.GaojiuAdmissionsData.schools;
const profile=(name:string)=>getSchoolProfile(schools.find(s=>s.name===name)!,registry);

it('uses an institution-specific review date only when the evidence resolves',()=>{
  const school={code:'0000000001',name:'示例学校'};
  const dated={labels:['示例称谓'],sourceIds:['one'],verifiedAt:'2026-12-20'};
  const input:SchoolRegistry={lists:{},verifiedAt:'2025-01-01',provincialVerifiedAt:'2026-12-11',
    sources:[{id:'one',title:'示例资料',url:'https://example.org/source',year:2020}],
    provincial:{[school.code]:dated}};
  expect(getSchoolProfile(school,input).provincialVerifiedAt).toBe('2026-12-20');
  expect(getSchoolProfile(school,{...input,sources:[]}).provincialVerifiedAt).toBe('');
  expect(getSchoolProfile(school,{...input,provincial:{[school.code]:{...dated,verifiedAt:'invalid'}}}).provincialVerifiedAt).toBe('');
});

// 江汉大学 2021–2022 年工作报告，2023-10-31 公开，明确区分整校与化工学科。
it('shows the institution-level project in Jianghan’s report without promoting a discipline or inferring a five-school list',()=>{
  const p=profile('江汉大学');
  expect(p.provincialLabels).toEqual([expect.stringMatching(/^湖北省重点建设高校（.*2023.*）$/)]);
  expect(p.provincialVerifiedAt).toBe('2026-12-20');
  expect(p.sources.some(s=>s.url.includes('jdxxgk.jhun.edu.cn/73/ad/c5206a160685/')&&s.year===2023)).toBe(true);
});

// 2019 年省政府网文章为转载。按两校各自的原文分别核对直接称谓和共建协议。
it('distinguishes Hunan Normal University’s own wording from Xiangtan’s provincial construction agreement',()=>{
  expect(profile('湖南师范大学').provincialLabels).toContain('湖南省属重点师范院校（2026年校方自述）');
  expect(profile('湘潭大学').provincialLabels).toContain('湖南省属重点高校建设（2013年省局共建协议）');
});

it('does not turn a reprinted biographical article into a provincial designation',()=>{
  expect(profile('青海大学').provincialStatus).toBe('unknown');
  expect(profile('青海大学').provincialVerifiedAt).toBe('');
});

it.each(['index.html','dist/index.html'])('invalidates the previous profile script URL in %s',file=>{
  const html=readFileSync(file,'utf8');
  expect(html).toMatch(/school-profile\.js\?v=regional-\d{8}/);
  expect(html).not.toContain('school-profile.js?v=regional-20261212');
});


// Independent adjudications from issue 89. This digest binds identifiers and MOE codes
// to the intake, before any production rows are changed.
it('accounts for exactly the 195 institutions and 224 source cases, including held items',()=>{
  const keys=review.map(r=>r.id+':'+r.code).sort();
  expect(new Set(keys).size).toBe(224);
  expect(new Set(review.map(r=>r.code)).size).toBe(195);
  expect(createHash('sha256').update(keys.join('\n')).digest('hex'))
    .toBe('852a19919183f31574da8dc0e1bbcdf355e9a20b8c5530a94640c99b468a2602');
  expect(supplement.map(r=>r.code).sort()).toEqual(['4137010426','4137010429','4137010456']);
  for(const row of [...review,...supplement]){
    expect(['add','covered','hold']).toContain(row.decision);
    expect(row.reason.trim().length,row.name).toBeGreaterThan(0);
    expect(row.title.trim().length,row.name).toBeGreaterThan(0);
    expect(new URL(row.url).protocol).toMatch(/^https?:$/);
  }
});

it.each([...new Set(review.map(r=>r.code))])('publishes only the supported changes and sources for %s',code=>{
  const rows=review.filter(r=>r.code===code);
  const first=rows[0]!;
  const matches=schools.filter(s=>s.code===code);
  expect(matches).toHaveLength(1);
  expect(matches[0]).toMatchObject({name:first.name,province:first.province});
  const p=getSchoolProfile(matches[0]!,registry);
  const changes=[...rows.filter(r=>r.decision==='add'),...supplement.filter(r=>r.code===code)];
  for(const r of rows.filter(r=>r.decision==='covered'))expect(p.provincialLabels).toContain(r.label);
  const kept=first.before.filter(label=>!changes.some(r=>r.replace===label));
  const expected=[...kept,...changes.map(r=>r.label)];
  expect(new Set(expected).size,first.name).toBe(expected.length);
  expect([...p.provincialLabels].sort(),first.name).toEqual(expected.sort());
  expect(p.provincialStatus,first.name).toBe(expected.length?'yes':'unknown');
  if(changes.length)expect(p.provincialVerifiedAt).toBe('2026-12-20');
  for(const r of changes){
    expect(p.featureTags.some(t=>t.label===r.label),r.name).toBe(true);
    expect(p.sources,r.name).toContainEqual(expect.objectContaining({title:r.title,url:r.url,year:r.year}));
  }
});
