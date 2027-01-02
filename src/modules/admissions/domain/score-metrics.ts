import {whuReference} from './whu-reference.ts';
import type {Fact} from './simulation.ts';
import {rankMatch} from './rank.ts';

export type ScoreYear={
  year:number; seats:number|null; score:number|null; rank:number|null;
  gap:number|null; equivalent:number|null; delta:number|null; rankConflict?:boolean; comparisonNote?:string; scopeChanged?:boolean;
};
const positive=(n:number|undefined)=>Number.isSafeInteger(n)&&n!>0?n!:null;

// In 2024 only Hunan-administered institutions counted the local bonus.
// The school names and supervising authorities below are checked against
// the Ministry of Education catalogue in admissions-data.js. Leave unknown
// institutions unresolved rather than combining the two distributions.
const hunanLocal=new Set(['湘南学院','湘潭大学','长沙理工大学']);
const hunanNational=new Set([
  '上海外国语大学','东北林业大学','中南大学','中国传媒大学','中国农业大学','中国地质大学（北京）','中国海洋大学','中国矿业大学',
  '中国药科大学','中山大学','云南大学','兰州大学','内蒙古大学','北京交通大学','北京信息科技大学','北京农学院',
  '北京师范大学','北京物资学院','北京理工大学','北京科技大学','北京语言大学','华南理工大学','南京农业大学','南昌大学',
  '吉林建筑大学','哈尔滨工程大学','哈尔滨师范大学','唐山学院','四川外国语大学','大连海事大学','大连海洋大学','天津农学院',
  '天津师范大学','太原理工大学','宁夏大学','安庆师范大学','山东农业大学','山东师范大学','山东理工大学','山东第一医科大学',
  '山西中医药大学','山西大学','广西大学','广西民族大学','忻州师范学院','桂林电子科技大学','武汉大学','武汉理工大学',
  '江西师范大学','沈阳农业大学','河北农业大学','浙江理工大学','海南大学','海南热带海洋学院','深圳大学','烟台大学',
  '聊城大学','西北农林科技大学','西昌学院','贵州师范大学','郑州大学','青岛农业大学','青岛大学','首都师范大学',
  '鲁东大学','黑龙江科技大学',
]);
function pointsFor(plan:Fact,year:number,records:readonly Fact[]){
  const scoped=records.filter(r=>r.type==='rank'&&r.year===year&&r.province===plan.province&&r.category===plan.category);
  const dual=plan.province==='湖南'&&year===2024;
  if(!dual)return rankMatch(scoped,null,null).points;
  const school=plan.schoolName||'';
  const batch=hunanLocal.has(school)?'普通高考（含全国性和地方性加分）':
    hunanNational.has(school)?'普通高考（含全国性加分）':'';
  return batch?rankMatch(scoped.filter(r=>r.batch===batch).map(r=>({...r,batch:'普通高考'})),null,null).points:[];
}

// gap < 0 means the minimum position is ahead of mine. delta > 0 means the
// corresponding score is higher than mine. Neither is the recommendation band.
export function scoreYear(plan:Fact,year:number,record:Fact|undefined,source:readonly Fact[],current:readonly Fact[],
                          myRank:number|null,myScore:number|null,seats?:number):ScoreYear{
  const raw=record?.minScore;
  const score=Number.isInteger(raw)&&raw!>0&&raw!<=750?raw!:null;
  const result:ScoreYear={year,seats:positive(seats),score,rank:null,gap:null,equivalent:null,delta:null};
  if(score===null||!record)return result;
  const origin=pointsFor(plan,year,source);
  const equal=origin.filter(r=>r.score===score);
  const reported=record.minRank;
  const rank=reported===undefined?(equal.length===1?equal[0]!.cumulative!:null):positive(reported);
  if(rank===null)return result;
  const covers=(r:Fact)=>rank!<=r.cumulative!&&rank!>r.cumulative!-r.count!;
  // A university may supply the precise rank even where the province did
  // not publish a single-score row. Any available evidence must agree.
  const matching=origin.filter(covers);
  if(equal.length>1||matching.length>1||matching[0]!==equal[0])return {...result,rankConflict:true};
  result.rank=rank;
  if(myRank!==null&&positive(myRank))result.gap=rank-myRank;
  const points=source===current&&year===plan.year?origin:pointsFor(plan,plan.year,current);
  const band=points.filter(covers);
  const equivalent=band.length===1?band[0]!.score:undefined;
  if(equivalent===undefined||points.filter(p=>p.score===equivalent).length!==1||
      (year===plan.year&&equivalent!==score))return result;
  result.equivalent=equivalent;
  if(myScore!==null&&Number.isFinite(myScore)&&myScore>=0&&myScore<=750)
    result.delta=Number((equivalent-myScore).toFixed(1));
  return result;
}

function sameType(plan:Fact,row:Fact){
  if(!plan.admissionType||!row.admissionType)return false;
  if(row.sourceId==='csu-dundee-admission'&&!plan.majorName?.endsWith('（邓迪国际学院）'))return false;
  if(row.admissionType===plan.admissionType)return true;
  // CSU's ordinary-plan table also carries the five named Dundee entries.
  if(plan.schoolName==='中南大学'&&plan.province==='湖南'&&plan.year===2026&&plan.admissionType==='中外合作办学'&&
     plan.sourceId==='csu-plan'&&plan.majorName?.endsWith('（邓迪国际学院）')&&row.type==='plan'&&
     row.year===2025&&row.sourceId==='csu-plan'&&row.admissionType==='本科普通类')return true;
  return plan.schoolName==='中南大学'&&plan.province==='湖南'&&plan.year===2026&&plan.batch==='本科批'&&
    plan.admissionType==='普通类'&&[2024,2025].includes(row.year)&&row.admissionType==='本科普通类';
}

const csuName=(name:string)=>name.replace(/^▲/,'').replaceAll('（','(').replaceAll('）',')');

function sameBatch(plan:Fact,row:Fact){
  if(!row.batch||!plan.batch||row.batch===plan.batch)return true;
  const regular=['本科批（普通）','本科批'];
  return plan.province==='湖南'&&plan.admissionType==='普通类'&&row.admissionType==='普通类'&&
    regular.includes(plan.batch)&&regular.includes(row.batch);
}

export function planDirection(p:Fact){
  return p.text?.match(/招考方向[：:\s]*([^；。;\n]+)/)?.[1]?.trim()||'';
}

export function teachingSite(p:Fact){
  return p.text?.match(/(?:就读校区|办学地点)[：:\s]*([^；。;\n]*?校区)/)?.[1]?.trim()||'';
}

// A named observation may be useful across years even when the plan changed.
// In that case show the observed score with a qualification, never a seat count
// borrowed from a different campus or degree programme.
function changeOfPlan(plan:Fact,year:number,history:Fact[]){
  const prior=history.filter(r=>!r.queryOnly&&r.type==='plan'&&r.level==='major'&&r.year===year&&
    r.schoolName===plan.schoolName&&r.province===plan.province&&r.category===plan.category&&
    r.majorName===plan.majorName&&sameType(plan,r)&&planDirection(r)===planDirection(plan)&&
    (!r.schoolCode||!plan.schoolCode||r.schoolCode===plan.schoolCode));
  if(prior.length!==1)return;
  const old=prior[0]!;
  const changes:string[]=[];
  const site=(p:Fact)=>{
    const schedule=p.text?.split(/[；。\n]/).find(part=>/年级在|学年在/.test(part)&&/校区|科教园/.test(part));
    return schedule||teachingSite(p)||p.campus;
  };
  const before=site(old),now=site(plan);
  if(before&&now&&before!==now){
    changes.push('校区标注为 '+year+' 年'+before+'，'+plan.year+' 年'+now);
  }
  const degree=/^\d{6}[A-Z]*$/;
  if(old.majorCode&&plan.majorCode&&degree.test(old.majorCode)&&degree.test(plan.majorCode)&&old.majorCode!==plan.majorCode)
    changes.push('专业代码为 '+year+' 年 '+old.majorCode+'，'+plan.year+' 年 '+plan.majorCode);
  return changes.length?'同名专业参考。'+changes.join('。')+'。':undefined;
}

export function majorRecords(records:readonly Fact[],plan:Fact,year:number){
  if(year>plan.year||!plan.schoolName||!plan.majorName)return [];
  const whu=whuReference(records,plan,year);
  if(whu)return [whu.p,whu.s];
  const rows=records.filter(r=>!r.queryOnly&&(r.type==='plan'||r.type==='admission')&&r.level==='major'&&r.year===year&&
    (!r.referencePlanId||r.referencePlanId===plan.id)&&r.province===plan.province&&
    r.category===plan.category&&r.schoolName===plan.schoolName&&sameType(plan,r)&&
    (!r.schoolCode||!plan.schoolCode||r.schoolCode===plan.schoolCode)&&sameBatch(plan,r)&&
    (r.type!=='plan'||planDirection(plan)===planDirection(r))&&
    (!r.campus||!plan.campus||r.campus===plan.campus)&&
    (year<plan.year||(
      (!r.groupCode||!plan.groupCode||r.groupCode===plan.groupCode)&&
      (!r.majorCode||!plan.majorCode||r.majorCode===plan.majorCode)&&
      (!r.applicationMajorCode||!plan.applicationMajorCode||r.applicationMajorCode===plan.applicationMajorCode))));
  // A directory code alone cannot establish continuity across different tracks.
  // This single rename is confirmed by the 2024–26 Wuhan University plans.
  const rename=plan.province==='湖南'&&plan.category==='物理类'&&plan.schoolName==='武汉大学'&&
    plan.schoolCode==='10486'&&plan.year===2026&&year===2024&&plan.admissionType==='普通类'&&
    plan.majorCode==='020101'&&plan.majorName==='经济学(数智经济与管理创新班)';
  if(rename){
    const earlier=rows.filter(r=>r.type==='plan'&&r.majorCode==='020101');
    const source=earlier[0];
    if(earlier.length===1&&source?.schoolCode==='10486'&&source.majorName==='经济学(数智经济与管理本硕博试验班)'&&
        !rows.some(r=>r.majorName===plan.majorName))
      return rows.filter(r=>r.majorName===source.majorName&&(!r.majorCode||r.majorCode===plan.majorCode));
  }
  const name=plan.majorName;
  return rows.filter(r=>{
    if(!r.majorName)return false;
    if(plan.schoolName==='中南大学'&&plan.province==='湖南'){
      const old=csuName(r.majorName);
      if(r.sourceId==='csu-dundee-admission'&&plan.admissionType==='中外合作办学'&&name.endsWith('（邓迪国际学院）'))
        return old===csuName(name).replace('(邓迪国际学院)','(中外合作办学)');
      return csuName(name)===old;
    }
    return r.majorName===name;
  });
}

export function majorYear(plan:Fact,year:number,history:Fact[],current:Fact[],myRank:number|null,myScore:number|null){
  return readMajorYear(plan,year,history,history,current,myRank,myScore);
}

// Use one index per packet. Keep every candidate for the same school (including
// duplicates and renamed majors); all eligibility and conflict checks still run.
export function indexMajorYears(history:Fact[],current:Fact[],myRank:number|null,myScore:number|null){
  const schools=new Map<string,Fact[]>(),ranks:Fact[]=[];
  for(const row of history){
    if(row.type==='rank'){ranks.push(row);continue}
    if(!row.schoolName||row.level!=='major'||(row.type!=='plan'&&row.type!=='admission'))continue;
    const records=schools.get(row.schoolName);
    if(records)records.push(row);else schools.set(row.schoolName,[row]);
  }
  const currentRanks=current===history?ranks:current.filter(r=>r.type==='rank');
  return (plan:Fact,year:number)=>readMajorYear(plan,year,schools.get(plan.schoolName||'')??[],
    ranks,currentRanks,myRank,myScore);
}

function readMajorYear(plan:Fact,year:number,history:Fact[],ranks:Fact[],current:Fact[],myRank:number|null,myScore:number|null){
  const link=whuReference(history,plan,year);
  if(link){
    const result=scoreYear(plan,year,{...link.s,minRank:link.rank},ranks,current,myRank,myScore,link.p.planCount);
    if(link.p.admissionType!==plan.admissionType)
      return {...result,scopeChanged:true,comparisonNote:link.note+'两年招生类型不同，不参与上年同位次排序。'};
    return {...result,comparisonNote:link.note};
  }
  const rows=majorRecords(history,plan,year);
  const scores=rows.filter(r=>r.type==='admission');
  const plans=rows.filter(r=>r.type==='plan');
  const observation=scores.length===1?scores[0]:undefined;
  const historic=year<plan.year&&observation?.referencePlanId;
  const previous=historic&&observation?.previousCategoryName;
  const category=previous?(previous.includes('双学位班')?'双学位项目参考。':'专业类参考。')+
    year+' 年校方原名为“'+previous+'”，所含专业或培养方案可能变化。':'';
  const note=[category,historic&&changeOfPlan(plan,year,history)].filter(Boolean).join(' ');
  const seats=year===plan.year?plan.planCount:plans.length===1&&!note?plans[0]!.planCount:undefined;
  const result=scoreYear(plan,year,observation,year===plan.year?current:ranks,current,myRank,myScore,seats);
  const comparisonNote=[observation?.historyNote,observation?.sourceId?.startsWith('eol-')&&'掌上高考同名专业历史参考，原批次及专业组以当年为准。',note].filter(Boolean).join(' ');
  return comparisonNote?{...result,comparisonNote,...(note?{scopeChanged:true}:{})}:result;
}
