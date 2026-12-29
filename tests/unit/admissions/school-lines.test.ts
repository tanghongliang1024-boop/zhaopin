import {readFileSync,readdirSync} from 'node:fs';
import {it,expect} from 'vitest';
import {type Reference,schoolLines} from '../../../src/modules/admissions/adapters/school-lines';
import {collegeObservations} from '../../../src/modules/admissions/adapters/college-observations';
import {majorYear,scoreYear} from '../../../src/modules/admissions/domain/score-metrics';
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

it('东北林业组 E 三个专业只有一行，筛到生物技术时仍用同一组线，组 D 和组 F 独立',()=>{
  const majors=hb.filter(p=>p.schoolName==='东北林业大学'&&p.admissionType==='中外合作办学');
  const grouped=(plans:Fact[])=>schoolLines(plans).filter(r=>r.year===2026);
  expect(grouped(majors)).toHaveLength(3);
  const all=grouped(majors).find(r=>r.label.includes('组E'))!;
  expect(all.minRank).toBe(29231);
  expect(all.majorNames).toEqual(['计算机科学与技术(中外合作办学)（校本部）','生物技术(中外合作办学)','化学(中外合作办学)']);
  const bio=majors.find(p=>p.majorName==='生物技术(中外合作办学)')!;
  expect(grouped([bio])).toMatchObject([{minScore:591,minRank:29231,majorNames:['生物技术(中外合作办学)']}]);
});

it('同一校方范围同年不同分、位次或来源发生冲突时不择一，后续重复也不能解封',()=>{
  const plan=pick('univ-4111010037-2026-14-1');
  const a:Reference=[['北京物资学院','江西','物理类','普通类','univ-4111010037-2026-14','本科','',''],
    '校方录取 · 物理类 普通类',2026,529,60572,'https://zs.bwu.edu.cn/static/front/bwu/basic/html_web/lnfs.html','汇总'];
  expect(schoolLines([plan],[a,a])).toHaveLength(1);
  const score:Reference=[...a],rank:Reference=[...a],url:Reference=[...a];
  score[3]=530;rank[4]=60573;url[5]+='?v=2';
  for(const other of [score,rank,url])expect(schoolLines([plan],[a,other,a])).toEqual([]);
});
it('北京农学院原表最低分录取位次须保留，不能只靠分段累计碰巧相等',()=>{
  const plan=hb.find(p=>p.id==='univ-4111010020-2026-17-3')!;
  expect(schoolLines([plan])).toMatchObject([{year:2025,minScore:464,minRank:118056}]);
});
it('北京语言大学不限组不能跨限政治或物化专业，物理类允许仅限首选物理的计划',()=>{
  for(const n of [11,22,33])expect(schoolLines([pick('univ-4111010032-2026-14-'+n)])).toEqual([]);
  for(const [n,score] of [[1,589],[31,553],[32,518]]){
    const p=pick('univ-4111010032-2026-14-'+n);
    expect(schoolLines([p])).toMatchObject([{year:2025,minScore:score,label:expect.stringContaining('不限组'),
      sourceLocator:expect.stringContaining('不限组')}]);
    for(const subjectRequirements of ['生物','','物理,化学(2门科目考生均须选考方可报考)'])
      expect(schoolLines([{...p,subjectRequirements}])).toEqual([]);
  }
  expect(schoolLines([hb.find(p=>p.id==='univ-4111010032-2026-17-25')!]))
    .toMatchObject([{minScore:516,label:expect.stringContaining('不限组')}]);
});
it('河北农大只限保定校区，东北林大本年和往年均限物化',()=>{
  const bd=[...jx,...hb].filter(p=>p.schoolName==='河北农业大学'&&p.level==='major'&&p.campus==='保定校区');
  expect(bd).toHaveLength(19);
  for(const p of bd){
    const lines=schoolLines([p]);
    expect(lines).toHaveLength(2);
    for(const row of lines){
      expect(row.label).toContain('保定校区');
      expect(row.sourceLocator).toContain('保定校区');
    }
    for(const campus of ['渤海校区',''])expect(schoolLines([{...p,campus}])).toEqual([]);
  }
  const forest=hb.filter(p=>p.schoolName==='东北林业大学'&&p.admissionType==='中外合作办学');
  expect(schoolLines(forest).map(t=>t.year).sort()).toEqual([2024,2025,2026,2026,2026]);
  expect(schoolLines(forest.map(p=>({...p,subjectRequirements:'不提科目要求'})))).toEqual([]);
});

it('北语江西物理普通类仅按同名同选科关联原表组，分组分数不混入专业最低分',()=>{
  const ids=(ns:number[])=>ns.map(n=>pick('univ-4111010032-2026-14-'+n));
  for(const [ns,group,score,rank] of [
    [[2,3,5,7,9,13,14,15,18,19],'不限组',559,28888],
    [[10,16],'思政组',558,29536],
    [[6],'物化组',552,33664]
  ] as const){
    const requested=ids([...ns]);
    const lines=schoolLines(requested);
    expect(lines).toMatchObject([{label:'校方分组录取 · '+group,year:2025,minScore:score,minRank:rank}]);
    expect(lines[0]?.majorNames.slice().sort()).toEqual(requested.map(p=>p.majorName).sort());
    for(const p of requested){
      expect(schoolLines([p])).toMatchObject([{label:'校方分组录取 · '+group,majorNames:[p.majorName]}]);
      for(const patch of [{majorName:'未核实专业'},{subjectRequirements:'生物'},{campus:'未核实校区'}])
        expect(schoolLines([{...p,...patch}])).toEqual([]);
    }
  }
  expect(schoolLines(ids([21,23,24,25,28,30]))).toEqual([]);
});

it('海南热带海洋 2024 江西历史中外，组别统计 496 不替代旅游管理 502',()=>{
  const tourism=pick('univ-4146011100-2026-14-46'),marketing=pick('univ-4146011100-2026-14-47');
  const plans=[tourism,marketing];
  const obs=collegeObservations(plans).records(2024);
  expect(obs).toHaveLength(2);
  for(const [plan,score,rank,equivalent] of [[tourism,502,30593,509],[marketing,496,33842,503]] as const)
    expect(majorYear(plan,2024,[...obs,...table(36,2024,'rank')],table(36,2026,'rank'),2100,600))
      .toMatchObject({score,rank,equivalent});
  expect(schoolLines(plans).filter(r=>r.year===2024)).toMatchObject([{minScore:496,minRank:33842}]);
});

it('湖北、江西高校按同页专业明细取分，不能只展示院校概况或填充同名异校区项目',()=>{
  const rows=[...jx,...hb];
  const obs=collegeObservations(rows);
  // 校方各年度本省、科类、招生类型分专业表，含同名跨年及不同省份。
  for(const [id,year,score,rank] of [
    ['univ-4111010033-2026-14-25',2025,612,1231],
    ['univ-4111010033-2026-14-25',2024,611,1235],
    ['univ-4111010033-2026-17-38',2026,590,4753],
    ['univ-4111010033-2026-17-39',2026,598,3542],
    ['univ-4122010191-2026-14-1',2025,501,83105],
    ['univ-4137010434-2026-17-1',2025,548,14175],
    ['univ-4137010447-2026-14-1',2025,554,11353],
    ['univ-4146011100-2026-14-46',2025,492,43622],
    ['univ-4146011100-2026-14-47',2025,492,43622],
    ['univ-4146011100-2026-17-39',2026,502,30432],
    ['univ-4146011100-2026-17-40',2026,503,30058]
  ] as const){
    const plan=rows.find(p=>p.id===id)!;
    const exact=obs.records(year).filter(r=>r.referencePlanId===id);
    expect(exact).toMatchObject([{minScore:score,minRank:rank,majorName:plan.majorName,category:plan.category}]);
    expect(exact[0]?.sourceLocator).toContain(String(year));
    expect(exact[0]?.sourceLocator).toContain(plan.province);
    for(const patch of [{campus:'不同校区'},{admissionType:'不同类别'},{category:'不同科类'}])
      expect(collegeObservations([{...plan,...patch}]).records(year)).toEqual([]);
  }
});
