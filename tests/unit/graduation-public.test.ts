import {describe,it,expect} from 'vitest';
import {queryJobs,assessRequirements,careers,nationalRegions,priorityRegions,coverageCells,jobs} from '../../src/modules/graduation';
import type {Job,Requirement,Query,CoverageCell} from '../../src/modules/graduation';
const base:Job={id:'one',batch:'2027',version:'1',versionAt:'2026-11-01T00:00:00Z',verifiedAt:'2026-11-01',careerIds:['software-testing'],title:'软件测试',company:'合成单位',location:'长沙、武汉',regionCodes:['430100','420100'],kind:'graduate',cohorts:[2027],sourceUrl:'https://example.org/notice',opensAt:'2026-11-01',closesAt:'2026-12-03',dateOffset:'+08:00',timingEvidence:'公告明确报名日期',requirements:[],education:'',major:'',experience:'',certificate:'',shift:'',salary:''};
const q:Query={at:'2026-12-03T15:59:59Z',cohort:2027};
const defaultRequirement:Requirement={id:'qualification',quote:'须持证',priority:'hard',when:'application',mode:'all',conditions:[{key:'cert:电工',operator:'equals',value:true}]};
describe('V3 public selection',()=>{
 it('offers AI FDE as a separate career with evidence of deployment at a customer site',()=>{
   const career=careers.find(c=>c.id==='ai-forward-deployed-engineer');
   expect(career).toMatchObject({
     name:'AI 前线部署工程师（FDE）',
     group:'人工智能',
     sourceUrl:'https://01ai.jobs.feishu.cn/index/position/7704250882510522634/detail'
   });
   expect(career?.evidence).toMatch(/部署/);
   expect(career?.onsite).toMatch(/客户/);
 });
 it('offers 31 distinct careers, all 42 former codes and 373 national destinations',()=>{
   expect(careers).toHaveLength(31);expect(new Set(careers.map(c=>c.id)).size).toBe(31);expect(nationalRegions).toHaveLength(373);expect(priorityRegions).toHaveLength(42);
   expect(priorityRegions.every(r=>nationalRegions.some(n=>n.code===r.code))).toBe(true);
   expect(coverageCells).toHaveLength(1302);expect(new Set(coverageCells.map(c=>c.careerId+':'+c.regionCode)).size).toBe(1302);
   expect(coverageCells.every(c=>c.reason && (c.state==='unreviewed'||c.sourceUrls.length>0))).toBe(true);
   expect(jobs.find(j=>j.title.includes('动客车检修'))?.headcount).toBe(44);
 });
 it('counts one stable position per batch and scopes actual workplaces independently of filter order',()=>{
  const sample=[base,{...base,id:'two',regionCodes:[],location:'仅列宣讲地武汉',provinces:['湖北']},base,{...base,batch:'other'}];
  expect(queryJobs(q,sample).openCount).toBe(3);
  expect(queryJobs({...q,regionCode:'420100',careerId:'software-testing'},sample).items).toEqual(queryJobs({...q,careerId:'software-testing',regionCode:'420100'},sample).items);
  expect(queryJobs({...q,regionCode:'420100'},sample).openCount).toBe(2);expect(queryJobs({...q,province:'湖北'},sample).openCount).toBe(3);
 });
 it('preserves source withdrawal across late older versions, until newer explicit reopening',()=>{
  const withdrawal={...base,version:'2',versionAt:'2026-12-02T00:00:00Z',withdrawn:true};
  const reopened={...base,version:'3',versionAt:'2026-12-03T16:00:00Z',closesAt:'2027-01-30',reopened:true};
  expect(queryJobs(q,[withdrawal,base,reopened]).items[0]?.status).toBe('withdrawn');
  expect(queryJobs({...q,at:'2026-12-03T16:00:00Z'},[withdrawal,base,reopened]).openCount).toBe(1);
 });
 it('closes on the next local midnight, respects explicit exact end and rejects ambiguous time, stale scope and invalid source',()=>{
  expect(queryJobs(q,[base]).openCount).toBe(1);expect(queryJobs({...q,at:'2026-12-03T16:00:00Z'},[base]).openCount).toBe(0);
  expect(queryJobs(q,[{...base,closesAt:q.at}]).items[0]?.status).toBe('closed');
  for(const override of [{kind:'internship' as const},{cohorts:[2026]},{sourceUrl:'javascript:bad'},{dateOffset:''},{timingEvidence:''},{opensAt:'2026-02-30'},{closesAt:''},{opensAt:'2026-12-04'}]){
    expect(queryJobs(q,[{...base,...override}]).openCount).toBe(0);
  }
  for(const verifiedAt of ['','2026-02-30','2026-12-12']) expect(queryJobs(q,[{...base,verifiedAt}]).openCount).toBe(0);
 });
 it('shows unknown for never audited, partial/unavailable and verified zero as different states',()=>{
  const cell:CoverageCell={careerId:'software-testing',regionCode:'420100',cohort:2027,asOf:'2026-12-03',reason:'核对的数据源范围',sourceUrls:['https://example.org/notice'],state:'complete'};
  const filter={...q,regionCode:'420100',careerId:'software-testing'};
  for(const state of ['complete','partial','unavailable'] as const)expect(queryJobs(filter,[],[{...cell,state}])).toMatchObject({coverage:state,openCount:0});
  expect(queryJobs(filter,[],[]).coverage).toBe('unreviewed');expect(queryJobs({...filter,cohort:2028},[],[cell]).coverage).toBe('unreviewed');
  const future=queryJobs({...filter,cohort:2028},[base,{...base,id:'undated',kind:'internship',cohorts:[]}],[cell]);
  expect(future.items.map(r=>r.job.id)).toEqual(['undated']);expect(future.coverage).toBe('unreviewed');
 });
 it('preserves unknown, explicit gaps, preferred criteria and future certificate conditions',()=>{
  const r=defaultRequirement; const noCert={'cert:电工':{value:false,source:'self' as const}};
  expect(assessRequirements([r],{}).summary).toBe('需要核实');
  expect(assessRequirements([r],noCert).summary).toBe('有明确缺口');
  expect(assessRequirements([{...r,priority:'preferred'}],noCert).summary).toBe('公告未列明');
  expect(assessRequirements([{...r,when:'onboarding'}],noCert).items[0]?.label).toBe('入职前待补');
  expect(assessRequirements([r],{'cert:电工':{value:true,source:'self'}}).items[0]?.detail).toContain('本人填写');
 });
 it('evaluates AND/OR and explicit minimums without converting unrelated evidence or tasks into qualifications',()=>{
  const conditions:Requirement['conditions']=[{key:'education',operator:'atLeast',value:'college'},{key:'experienceMonths',operator:'atLeast',value:36}];
  const profile={education:{source:'self' as const,value:'bachelor'},internshipMonths:{source:'self' as const,value:3},taskDone:{source:'self' as const,value:true}};
  expect(assessRequirements([{...defaultRequirement,conditions}],profile).summary).toBe('需要核实');
  expect(assessRequirements([{...defaultRequirement,conditions,mode:'any'}],profile).summary).toBe('已列条件均有材料支持');
  expect(assessRequirements([{...defaultRequirement,conditions}],{...profile,experienceMonths:{value:3,source:'self'}}).summary).toBe('有明确缺口');
 });
});
