import type {Fact} from './simulation.ts';

// 武大校方计划、录取与掌上高考原文的逐项映射，限 2026 查询 2025。
const links=[
  ["whu-whu-plan-18-2026-da39a3-37","whu-whu-plan-18-2025-626356-33","whu-whu-admission-18-2025-50c854-27","湖南","机器人工程","机器人工程(机器人学院)","080803","普通类","普通类",649,2346,2346,"gkspecialscore20252643991"],
  ["whu-whu-plan-18-2026-da39a3-35","whu-whu-plan-18-2025-626356-40","whu-whu-admission-18-2025-50c854-16","湖南","遥感科学与技术(知卓创新班)","遥感科学与技术(知卓菁英创新班)","081202","普通类","普通类",656,1566,1566,"gkspecialscore20252643989"],
  ["whu-whu-plan-17-2026-da39a3-31","whu-whu-plan-17-2025-626356-26","whu-whu-admission-17-2025-50c854-40","湖北","机器人工程","机器人工程(机器人学院)","080803","普通类","普通类",636,3744,3744,"gkspecialscore20252629583"],
  ["whu-whu-plan-17-2026-da39a3-35","whu-whu-plan-17-2025-626356-21","whu-whu-admission-17-2025-50c854-18","湖北","遥感科学与技术(知卓创新班)","遥感科学与技术(知卓菁英创新班)","081202","普通类","普通类",654,1350,1350,"gkspecialscore20252629589"],
  ["whu-whu-plan-14-2026-da39a3-23","whu-whu-plan-14-2025-626356-22","whu-whu-admission-14-2025-50c854-18","江西","机器人工程","机器人工程(机器人学院)","080803","普通类","普通类",640,1275,1254,"gkspecialscore20252304467"],
  ["whu-whu-plan-14-2026-da39a3-30","whu-whu-plan-14-2025-626356-26","whu-whu-admission-14-2025-50c854-20","江西","遥感科学与技术(知卓创新班)","遥感科学与技术(知卓菁英创新班)","081202","普通类","普通类",640,1275,1230,"gkspecialscore20252304459"],
  ["whu-whu-plan-14-2026-da39a3-72","whu-whu-plan-14-2025-626356-58","whu-whu-admission-14-2025-50c854-57","江西","建筑学(中外合作办学)","建筑学(中外合作办学)","082801H","中外合作办学","单设投档",583,15680,15288,"gkspecialscore20252304402"]
] as const;

export function whuReference(rows:readonly Fact[],plan:Fact,year:number){
  if(year!==2025||plan.year!==2026||plan.schoolCode!=='10486'||plan.schoolName!=='武汉大学'||
    plan.sourceId!=='root-whu-plan'||plan.category!=='物理类'||plan.type!=='plan'||plan.level!=='major')return;
  const link=links.find(l=>l[0]===plan.id);
  if(!link)return;
  const [,prior,record,province,current,previous,code,kind,oldKind,score,official,rank,source]=link;
  if(plan.province!==province||plan.majorName!==current||plan.majorCode!==code||plan.admissionType!==kind)return;
  const pool=rows.filter(r=>r.year===year&&r.schoolName===plan.schoolName&&r.category===plan.category&&
    r.province===province&&r.level==='major'&&r.majorName===previous&&r.admissionType===oldKind);
  const plans=pool.filter(r=>r.type==='plan'),scores=pool.filter(r=>r.type==='admission');
  const p=plans[0],s=scores[0];
  if(plans.length!==1||scores.length!==1||!p||!s||p.id!==prior||s.id!==record||
    p.schoolCode!=='10486'||s.schoolCode!=='10486'||p.sourceId!=='root-whu-plan'||s.sourceId!=='root-whu-admission'||
    p.majorCode!==code||s.minScore!==score||s.minRank!==official||s.referencePlanId&&s.referencePlanId!==plan.id)return;
  const note='2025 年武汉大学原表「'+previous+'」'+oldKind+'，仅作历史参考。'+
    (rank===official?'校方与掌上高考位次均为 '+rank+' 名。':
      '表中采用掌上高考 '+rank+' 名，校方列 '+official+' 名（同分末位）。');
  return {p,s,rank,note,source};
}
