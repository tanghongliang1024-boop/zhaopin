import type {AdmissionRecord, AdmissionSource} from '../../../src/modules/journey-match-v4/domain/admissions';

type Detail=AdmissionRecord & {planCount?:number; admittedCount?:number; sourceLocator?:string};
type Section=[category:string, lines:number, seats:number, local?:boolean];
interface Control {
  province:string; year:number; type:'plan'|'admission'; path:string; sections:Section[];
  example:[name:string, count:number, code?:string|undefined, group?:string];
}
// Section sizes, seats and selected rows come from SZU's tables, not manifest totals.
// 2025 results are only the nonblank cells in the two-year comparison.
const controls:Control[]=[
  {province:'湖南',year:2026,type:'plan',path:'info/1022/6412.htm',
    sections:[['历史类',8,14],['物理类',25,44],['艺术类',4,12]],example:['人工智能（IEEE荣誉班）',1]},
  {province:'广东',year:2024,type:'plan',path:'info/1022/4110.htm',
    sections:[['历史类',23,1271],['物理类',70,3100],['艺术类',19,469],['体育类',3,114],['历史类',6,65,true],['物理类',16,195,true]],
    example:['人工智能(卓越班)',24,'241','232']},
  {province:'广东',year:2025,type:'plan',path:'info/1022/4475.htm',
    sections:[['历史类',24,1211],['物理类',77,3244],['艺术类',18,459],['体育类',3,114],['历史类',7,62,true],['物理类',18,198,true]],
    example:['人工智能',67,'244','233']},
  {province:'广东',year:2026,type:'plan',path:'images/22/gdjh.pdf',
    sections:[['历史类',32,1127],['物理类',88,3316],['艺术类',17,439],['体育类',3,107],['历史类',8,50,true],['物理类',17,210,true]],
    example:['人工智能',94,'253','234']},
  {province:'广东',year:2025,type:'admission',path:'info/1153/2985.htm',
    sections:[['历史类',22,1184],['物理类',66,3116],['历史类',6,40,true],['物理类',17,188,true]],example:['人工智能',68]},
  {province:'广东',year:2026,type:'admission',path:'info/1153/2985.htm',
    sections:[['历史类',32,1137],['物理类',88,3349],['历史类',8,50,true],['物理类',17,210,true]],
    example:['人工智能',96,undefined,'234']},
];

export function inspectSzuSources(records:readonly Detail[],sources:readonly AdmissionSource[]):string[]{
  const issues:string[]=[];
  const urls=new Map(sources.map(s=>[s.id,s.url]));
  for(const {province,year,type,path,sections,example} of controls){
    const label=`深圳大学 ${province} ${year} ${type}`;
    const field=type==='plan'?'planCount':'admittedCount';
    const rows=records.filter(r=>r.schoolName==='深圳大学'&&r.province===province&&r.year===year&&r.type===type);
    const local=(r:Detail)=>r.admissionType==='地方专项';
    if(rows.length!==sections.reduce((n,s)=>n+s[1],0)) issues.push(label+' 分表记录数不符');
    for(const [category,lines,seats,special=false] of sections){
      const subset=rows.filter(r=>r.category===category && local(r)===special);
      if(subset.length!==lines || subset.reduce((n,r)=>n+(r[field]??0),0)!==seats)
        issues.push(`${label} ${category}${special?'地方专项':''} 应有 ${lines} 行、${seats} 人`);
    }
    if(rows.some(r=>urls.get(r.sourceId)!=='https://zs.szu.edu.cn/'+path||!r.sourceLocator))
      issues.push(label+' 原表链接或行定位不符');
    if(rows.some(r=>r.level!=='major'||!r.majorName?.trim()||!Number.isSafeInteger(r[field])||(r[field]??0)<=0||
      (type==='plan'?(r.admittedCount!=null||r.minScore!=null||r.minRank!=null):
        (r.planCount!=null||!r.minScore||!r.minRank||(year===2025&&r.groupCode!=null)))))
      issues.push(label+' 专业明细缺失或录取与计划字段混用');
    const [name,count,code,group]=example;
    if(!rows.some(r=>r.majorName===name&&r[field]===count&&r.majorCode===code&&r.groupCode===group&&r.category==='物理类'&&!local(r)))
      issues.push(label+' 核对原表 '+name);
  }
  return issues;
}
