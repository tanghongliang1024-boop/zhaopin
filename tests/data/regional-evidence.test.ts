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

// 辽政发〔2016〕93号，正文第四条（二）及附件国内高水平大学栏序号 1–20。
// 既有十校与此次新录十校同属 2017 年启动的第一轮，文号中的 2016 不等于启动年。
const oldLiaoning='辽宁省国内高水平大学重点建设高校（2016年）';
const firstRound='辽宁省国内高水平大学重点建设高校（辽政发〔2016〕93号，2017年首轮）';
it('dates the entire Liaoning cohort by the launch year, including the ten previously listed schools',()=>{
  const names='沈阳农业大学 大连海洋大学 中国医科大学 大连医科大学 辽宁中医药大学 沈阳药科大学 沈阳工业大学 辽宁科技大学 辽宁工程技术大学 沈阳化工大学 大连交通大学 大连工业大学 沈阳建筑大学 东北财经大学 辽宁大学 辽宁师范大学 大连外国语大学 沈阳体育学院 沈阳音乐学院 鲁迅美术学院'.split(' ');
  const group=schools.filter(s=>s.code.startsWith('4121')&&getSchoolProfile(s,registry).provincialLabels.includes(firstRound));
  expect(group.map(s=>s.name).sort()).toEqual(names.sort());
  for(const s of group){
    const p=getSchoolProfile(s,registry);
    expect(p.provincialLabels).not.toContain(oldLiaoning);
    expect(p.sources.some(x=>x.title.includes('辽政发〔2016〕93号')&&x.year===2017)).toBe(true);
    expect(p.provincialVerifiedAt).toBe('2026-12-20');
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
  const kept=first.before.filter(label=>!changes.some(r=>r.replace===label))
    .map(label=>label===oldLiaoning?firstRound:label);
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

it('identifies both classes in the shared Jiangsu source without mislabelling B-class schools',()=>{
  const bNames='江苏科技大学 常州大学 南通大学 徐州医科大学 江苏师范大学 南京财经大学 南京艺术学院'.split(' ');
  for(const name of ['苏州大学',...bNames]){
    const p=profile(name);
    const group=name==='苏州大学'?'A':'B';
    expect(p.provincialLabels).toContain('江苏高水平大学建设高峰计划'+group+'类建设高校（2021—2025年）');
    expect(p.sources.find(s=>s.url==='https://xyw.njucm.edu.cn/2021/1008/c7114a132725/page.htm')?.title)
      .toMatch(/转载交汇点.*苏高建〔2021〕1号.*A、B类/);
  }
});
