import {it,expect} from 'vitest';
import {readFileSync,readdirSync} from 'node:fs';
import {referenceGroups,extraFiling} from '../../../src/modules/admissions/adapters/hn-history-groups';
import {firstWithoutScore,type Fact} from '../../../src/modules/admissions/domain/simulation';

const read=(type:string):Fact[]=>readdirSync('dist/admissions-db').filter(s=>s.startsWith('province-43-'+type+'-2026-'))
  .flatMap(s=>JSON.parse(readFileSync('dist/admissions-db/'+s,'utf8')).records as Fact[]);
const plans=read('plan'),lines=read('admission');
const tv=plans.find(p=>p.id==='univ-4137010445-2026-18-40')!;
const han=plans.find(p=>p.id==='univ-4137010445-2026-18-37')!;
const first=lines.find(g=>g.id==='hn-2026-undergraduate-first-r850')!;
it('湖南历史专业按辅助表关联，不生成省级可写专业组或推算整组名额',()=>{
  const all=referenceGroups(plans.filter(p=>p.category==='历史类'),lines);
  expect(all.size).toBe(136);
  expect(new Set([...all.values()].map(v=>v.line.id)).size).toBe(52);
  expect([...all.keys()].reduce((sum,p)=>sum+p.planCount!,0)).toBe(838);
  expect(all.get(han)?.line).toBe(first);
  expect(all.get(tv)?.line).toMatchObject({schoolCode:'3719',groupCode:'Y02',minScore:519});
  expect(all.get(tv)?.line.sourceLocator).toContain('F36');
  expect(all.get(tv)?.locator).toContain('Y02');
  expect(tv.groupCode).toBeFalsy();expect(han.groupCode).toBeFalsy();
});
it('同组重复、错年度、改名换校或原表分数不符即停用对照，不能把艺术表误作普通组',()=>{
  expect(referenceGroups([han],[first]).get(han)?.line.minScore).toBe(536);
  for(const rows of [[],[first,first],[{...first,minScore:519}],[{...first,groupCode:'Y02'}],
    [{...first,year:2025}],[{...first,round:'第一次征集'}],[{...first,schoolCode:'3718'}],
    [first,{...first,id:'duplicate'}]])expect(referenceGroups([han],rows).size).toBe(0);
  expect(referenceGroups([han,han],[first]).size).toBe(0);
  for(const patch of [{province:'江西'},{year:2025},{category:'物理类'},{majorName:'汉语言文学'},
    {groupCode:'102'},{batch:'本科提前批'},{sourceId:'alternate'},{schoolCode:'1234'},
    {majorCode:'0004'},{campus:'其他校区'},{planCount:9},{subjectRequirements:'物理+化学'},{admissionType:'中外合作办学'},{schoolName:'山东大学'}])
    expect(referenceGroups([{...han,...patch}],[first]).size).toBe(0);
});
it('征集投档按名称、院校号、组号、科类和首投原分核对，不能只按 509 分复用',()=>{
  const row=lines.find(r=>r.groupCode==='105'&&r.schoolName==='山东理工大学'&&r.minScore===517)!;
  expect(extraFiling(row)).toEqual({score:509,row:447});
  for(const patch of [{year:2024},{province:'湖北'},{schoolCode:'4201'},{groupCode:'106'},{category:'历史类'},{minScore:509}])
    expect(extraFiling({...row,...patch})).toBeUndefined();
});

it('物政与物生地计划另据辅助表交叉验证，不可用科类相反、计划变化或首投分为空的组',()=>{
  const selected=plans.filter(p=>p.category==='物理类');
  const results=referenceGroups(selected,lines);
  expect(results.size).toBe(3);
  for(const [id,code,score,major,at] of [
    ['univ-4111010032-2026-18-8','111',572,'国际政治',2056],
    ['univ-4111010032-2026-18-19','111',572,'外交学',2056],
    ['univ-4122010191-2026-18-33','110',447,'风景园林',3008],
  ] as const){
    const p=selected.find(v=>v.id===id)!;
    expect(p.majorName).toBe(major);
    expect(p.groupCode).toBeFalsy();
    const line=results.get(p)?.line;
    expect(line).toMatchObject({category:'物理类',id:'hn-2026-undergraduate-first-r'+at,groupCode:code,minScore:score});
    for(const patch of [{category:'历史类'},{planCount:53},{sourceId:'other'},{majorCode:'0004'},
      {schoolCode:'1234'},{campus:'校外'},{batch:'本科提前批'},{groupCode:'206'}])
      expect(referenceGroups([{...p,...patch}],lines).size).toBe(0);
    expect(referenceGroups([p],[{...line!,category:'历史类'}]).size).toBe(0);
    expect(referenceGroups([p],[{...line!,minScore:0}]).size).toBe(0);
  }
});

it('首投确有该组但没给分与缺少组号分开，错批次、重号、异科类与缺省不能冒充空格',()=>{
  const plan=plans.find(r=>r.id==='univ-4122010191-2026-18-40')!;
  const original=lines.find(r=>r.id==='hn-2026-undergraduate-first-r3011')!;
  expect(firstWithoutScore(plan,lines)).toBe(original);
  expect(firstWithoutScore(plan,[])).toBeUndefined();
  expect(firstWithoutScore(plan,[original,original])).toBeUndefined();
  for(const patch of [{province:'江西'},{year:2024},{category:'历史类'},{minScore:381},{minScore:0},
    {type:'plan'},{schoolName:'吉林大学'},{groupCode:'208'},{round:'第一次征集'},{batch:'专科批'},{groupName:'第209组(国家专项)'}])
    expect(firstWithoutScore(plan,[{...original,...patch}])).toBeUndefined();
});
