import {readFileSync,readdirSync} from 'node:fs';
import {it,expect} from 'vitest';
import {schoolLines} from '../../../src/modules/admissions/adapters/school-lines';
import {scoreYear} from '../../../src/modules/admissions/domain/score-metrics';
import type {Fact} from '../../../src/modules/admissions/domain/simulation';

function table(province:number,year:number,type:string){
  const path='dist/admissions-db/';
  return readdirSync(path).filter(s=>s.startsWith('province-'+province+'-'+type+'-'+year+'-'))
    .flatMap(s=>JSON.parse(readFileSync(path+s,'utf8')).records as Fact[]);
}
const jx=table(36,2026,'plan'),hb=table(42,2026,'plan');
const pick=(id:string)=>jx.find(p=>p.id===id)!;
const current=(p:Fact)=>schoolLines([p]).filter(r=>r.year===2026);
it('长理 2026 普通投档原表分科目列，六条中外计划不得用 134 个普通计划的分数',()=>{
  for(const [source,expected] of [
    [jx,[[572,6],[557,2],[568,55]]],[hb,[[577,8],[574,6],[584,57]]]
  ] as const){
    const plans=source.filter(p=>p.sourceId==='pubuni-csust-plan'&&p.schoolName==='长沙理工大学'&&p.level==='major');
    const observed=plans.flatMap(p=>current(p).map(item=>item.minScore));
    expect(observed).toHaveLength(expected.reduce((n,x)=>n+x[1],0));
    for(const [score,count] of expected)expect(observed.filter(s=>s===score)).toHaveLength(count);
    const joint=plans.filter(p=>p.admissionType==='中外合作办学');
    expect(joint).toHaveLength(source===jx?2:4);
    expect(joint.flatMap(current)).toEqual([]);
  }
});
it('按当前筛选条件聚合，不能因多专业相同而重复显示、错用别的选科列或把投档线写进省级组号',()=>{
  const city=pick('pubuni-csust-plan-3288fe4a428adc20ba-10');
  const garden=pick('pubuni-csust-plan-3288fe4a428adc20ba-29');
  const chemistry=pick('pubuni-csust-plan-3288fe4a428adc20ba-38');
  expect(city.majorName).toBe('城乡规划');
  const noChem=schoolLines([city,garden]);
  expect(noChem).toHaveLength(3);
  expect(noChem.map(t=>t.minScore).sort()).toEqual([554,555,557]);
  const withChem=schoolLines([city,garden,chemistry]);
  expect(withChem).toHaveLength(5);
  expect(withChem.map(t=>t.minScore).sort()).toEqual([554,555,557,567,568]);
  const line=withChem.find(r=>r.minScore===568)!;
  expect(line.label).toContain('物理+化学');
  expect(line.url).toBe('https://www.csust.edu.cn/zsw/info/1095/2674.htm');
  expect(line.groupCode).toBeUndefined();
  expect(line.level).toBe('school');
  expect(line.minRank).toBeUndefined();
  for(const patch of [{province:'河北'},{category:'艺术类'},{year:2025},{schoolCode:'10010'},
    {groupCode:'110'},{batch:'提前批'},{admissionType:'国家专项计划'},{sourceId:'other'},{subjectRequirements:'生物'}])
    expect(current({...chemistry,...patch})).toEqual([]);
});
it('地大北京物理2是校方分组，海南校区专业不得套用合计行、跨组、跨专业或跨省串用',()=>{
  const digital=pick('univ-4111011415-2026-14-40'),big=pick('univ-4111011415-2026-14-41');
  expect(current(digital)).toMatchObject([{minScore:550,minRank:43516,label:'校方分组录取 · 物理2'}]);
  expect(current(big)).toMatchObject([{minScore:543,minRank:48955,label:'校方分组录取 · 物理3'}]);
  expect(current(digital)[0]?.groupCode).toBeUndefined();
  for(const patch of [{majorName:big.majorName!},{majorCode:'01'},{campus:'本部'},{province:'湖南'},{id:big.id!}])
    expect(current({...digital,...patch})).toEqual([]);
});
it('同省同科同类型的校方汇总可单独换算，只有平均分不能代替最低分',()=>{
  const bwu=pick('univ-4111010037-2026-14-1');
  const past=schoolLines([bwu]).find(r=>r.year===2025)!;
  expect(past).toMatchObject({minScore:522,minRank:59715,level:'school'});
  expect(scoreYear(bwu,2025,past,table(36,2025,'rank'),table(36,2026,'rank'),15022,600))
    .toMatchObject({score:522,rank:59715,gap:44693,equivalent:529,delta:-71,seats:null});
  const mining=jx.filter(r=>r.schoolName==='中国矿业大学');
  expect(mining.length).toBeGreaterThan(1);
  expect(schoolLines(mining)).toEqual([]);
});
