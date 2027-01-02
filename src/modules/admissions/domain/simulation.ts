import {verifiedOrdinary} from './verified-ordinary.ts';
import {hnfnuOrdinary} from './hnfnu-ordinary.ts';
import {jxnuOrdinary} from './jxnu-ordinary.ts';
import {practiceBand} from './band.ts';
import {majorRecords,scoreYear,type ScoreYear} from './score-metrics.ts';
import {hunanTrends} from './hn-trend.ts';
import {grouped,rankMatch} from './rank.ts';
export {grouped} from './rank.ts';
  type Choice = { id?: string; schoolId: string; majorId?: string; groupCode?: string; planId?: string; planMajor?: string };
  export function subjectError(province: string, track: string, subjects: readonly string[]): string {
    const mode=subjectMode(province,track);
    if (!mode) return '';
    if(mode==='3+3'){
      const allowed=['物理','历史','化学','生物','思想政治','地理'];
      if(province==='浙江')allowed.push('技术');
      return subjects.length===3 && new Set(subjects).size===3 && subjects.every(s=>allowed.includes(s))?'':'选考科目请选择 3 门';
    }
    const first = subjects.filter(s => s === '物理' || s === '历史');
    const rest = new Set(subjects.filter(s => ['化学','生物','思想政治','地理'].includes(s)));
    if (first.length !== 1) return '首选科目请在物理和历史中选择 1 门';
    return rest.size === 2 && subjects.length === 3 ? '' : '再选科目请选择 2 门';
  }
  export function duplicate(list: readonly Choice[], next: Choice): boolean {
    return list.some(item => (!next.id || item.id !== next.id)
      && item.schoolId === next.schoolId
      && (item.planId && next.planId ? item.planId === next.planId
        : (item.majorId || '') === (next.majorId || '') && (!!item.majorId || (!item.planId && !next.planId)))
      && (item.groupCode || '').trim() === (next.groupCode || '').trim());
  }
  export function audit(list: readonly Choice[]) {
    return { schools: new Set(list.map(item => item.schoolId)).size,
      majorsPending: list.filter(item => !item.majorId && !(item.planId && item.planMajor?.trim())).length,
      groupsPending: list.filter(item => !item.groupCode?.trim()).length };
  }

export type Candidate = {
  province: string; year: string; subjects: string[]; track: string; score?: string; rank?: string;
};
export type Fact = {
  // An original table can be searchable before comparisons or eligibility are verified.
  queryOnly?: boolean;
  province: string; year: number; category: string; type: string; batch?: string;
  schoolName?: string; educationLevel?: string; majorName?: string; subjectRequirements?: string; admissionType?: string;
  level?: string; planCount?: number; groupCode?: string; schoolCode?: string; round?: string;
  score?: number; count?: number; cumulative?: number; scoreLabel?: string; isRange?: boolean;
  majorCode?:string; universityMajorCode?:string; applicationMajorCode?:string; tuition?:string; studyLength?:string; duration?:string; campus?:string;
  id?:string; referencePlanId?:string; previousCategoryName?:string; historyNote?:string; groupLineId?:string; notice?:string; noticeUrl?:string;
  groupSource?:string; groupName?:string; minRank?:number; minScore?: number; sourceId?: string; sourceLocator?: string; text?: string;
};
function matches(requirement: string, subjects: string[]) {
  if (requirement==='物理+不限'||requirement==='历史+不限') return subjects.includes(requirement.slice(0,2));
  if (['不提科目要求','不限选考','不限','不需要选考科目'].includes(requirement)) return true;
  if(requirement==='物化必选'||requirement==='物理,化学必选')return subjects.includes('物理') && subjects.includes('化学');
  const names = requirement.replace(/[(](?:2门科目考生均须选考方可报考|1门科目考生必须选考方可报考)[)]$/,'')
    .split(/[+,]/).map(name => name === '政治' ? '思想政治' : name);
  return names.every(name => subjects.includes(name));
}
function matchingGroup(plan:Fact,rows:Fact[]){
  if (!plan.groupCode) return;
  const found = rows.filter(row => {
    if (row.schoolName !== plan.schoolName || row.level !== 'group') return false;
    if (plan.province === '湖南') return row.batch === '本科批' && row.round === '第一次投档'
      && row.groupCode === plan.groupCode;
    return plan.province === '湖北' && row.batch === '本科普通批' && row.round === '平行志愿'
      && !!row.schoolCode && row.groupCode === row.schoolCode + plan.groupCode;
  });
  const only=found.length===1 ? found[0] : undefined;
  // 先判断唯一性，再排除同号但用途矛盾的记录。原表未附组名时沿用既有组号核验。
  if(plan.province==='湖南'&&only?.groupName){
    const joint=plan.admissionType?.includes('中外')||plan.majorName?.includes('中外合作办学');
    if(only.groupName!=='第'+plan.groupCode+'组'+(joint?'(中外合作办学或国际项目)':''))return;
  }
  return only;
}
export function firstWithoutScore(plan:Fact,rows:Fact[]){
  if(!plan.groupCode||plan.province!=='湖南')return;
  const original=matchingGroup(plan,rows.filter(r=>r.province===plan.province&&r.year===plan.year&&
    r.type==='admission'&&r.category===plan.category));
  return original&&original.minScore==null?original:undefined;
}
function groupLine(plan: Fact, rows: Fact[]) {
  const only=matchingGroup(plan,rows);
  return only && Number.isInteger(only.minScore) && Number(only.minScore)>0 && Number(only.minScore)<=750 ? only : undefined;
}
// 本轮补证记录只允许声明的湖南首投原行参与。学校原表可能没有批次，
// 或使用校内的招生类型。组别和计划类型须同时吻合，不能用同号专项或其他年份。
function checkedGroup(plan:Fact,lines:Fact[]):Fact|undefined{
  if(plan.province!=='湖南'||plan.year!==2026||plan.category!=='物理类'||!plan.groupSource||
    !plan.groupLineId||!/^\d{3}$/.test(plan.groupCode||'')||
    (plan.batch&&!['本科','本科批（普通）','本科批'].includes(plan.batch)))return;
  const line=groupLine(plan,lines);
  if(!line||line.id!==plan.groupLineId)return;
  const type=plan.admissionType||'';
  const joint=['中外合作办学','本部中外','中外车辆(布鲁内尔)','中外车辆(三一圣大卫)','中外材料','中外生物'].includes(type);
  if(!joint&&!['普通类','普通类-常规批','普通批','普通类 / 非定向','烟台研究院','软件工程（NIIT)'].includes(type))return;
  if(joint!==plan.majorName?.includes('中外合作办学'))return;
  if(line.groupName!=='第'+plan.groupCode+'组'+(joint?'(中外合作办学或国际项目)':''))return;
  return plan.batch?plan:{...plan,batch:line.batch!};
}
// 保留学校原文。只对有专业分组出处、同类省首投和明确普通批次的条目放行别名。
function eligible(plan:Fact,lines:Fact[],subjects:string[]){
  const type=plan.admissionType||'';
  const raw=plan.subjectRequirements||'';
  if(plan.groupLineId){
    if(['首选物理，再选化学','物理,化学(2门科目均须选考方可报考)'].includes(raw))
      return subjects.includes('物理')&&subjects.includes('化学');
    return matches(raw,subjects);
  }
  if(verifiedOrdinary(plan,subjects)||hnfnuOrdinary(plan)||type==='普通'&&jxnuOrdinary(plan,subjects))return true;
  const usual=['普通类','中外合作办学'].includes(type);
  if(usual&&matches(raw,subjects))return true;
  const ordinaryBatch = (plan.province==='湖北' && plan.batch==='本科普通批')
    || (plan.province==='江西' && plan.batch==='本科');
  const ordinaryAlias = ['普通类 / 非定向','普通类 / 普通类 / 非定向','本科普通批','普通本科批'].includes(type);
  if(plan.year===2026 && (type==='普通类'||(ordinaryBatch && ordinaryAlias))
    && !/专项|公费|定向|预科|民族班|中外合作|国际项目/.test(plan.majorName||'')){
    if(/^思想政治必选$/.test(raw))return subjects.includes('思想政治');
    if(ordinaryBatch && ordinaryAlias && matches(raw,subjects))return true;
  }
  if(plan.province!=='湖南'||plan.year!==2026||plan.category!=='物理类'||
    !plan.groupSource||!/^\d{3}$/.test(plan.groupCode||''))return false;
  const ordinary=['普通类 / 非定向','普通类 / 普通类 / 非定向','本科普通批','普通本科批','普通录取','普本本科批','本科批'];
  const coop=['中外合作办学批','中外合作办学普通专业'];
  if(usual?plan.batch!=='本科':plan.batch!=='本科批（普通）'||(!ordinary.includes(type)&&!coop.includes(type)))return false;
  const joint=plan.majorName?.includes('中外合作办学');
  if((coop.includes(type)||type==='中外合作办学')&&!joint)return false;
  const proof=groupLine(plan,lines);
  if(proof?.groupName!=='第'+plan.groupCode+'组'+(joint?'(中外合作办学或国际项目)':''))return false;
  if(raw==='首选物理，再选化学')return subjects.includes('化学');
  if(raw==='物理,化学,生物(3门科目考生均须选考方可报考)')return subjects.includes('化学')&&subjects.includes('生物');
  return matches(raw,subjects);
}
// Apply exactly the same current-year group proof before measuring a
// historical row offline or including the plan in an interactive result.
export function scopedPlan(plan:Fact,lines:Fact[]){
  const needsBatch=plan.province==='湖南'&&plan.batch===undefined&&plan.educationLevel==='普通本科'&&
    plan.admissionType==='普通'&&/^\d{3}$/.test(plan.groupCode||'');
  if(plan.groupLineId===undefined&&!needsBatch)return plan;
  const scoped=lines.filter(r=>r.type==='admission'&&r.year===plan.year&&
    r.province===plan.province&&r.category===plan.category);
  if(plan.groupLineId!==undefined)return checkedGroup(plan,scoped);
  const proof=groupLine(plan,scoped);
  if(proof?.batch!=='本科批'||proof.groupName!==`第${plan.groupCode}组`)return plan;
  return {...plan,batch:proof.batch,admissionType:'普通类'};
}
export function recommend(p: Candidate, rows: Fact[]) {
  const valid = grouped(p.province,p.track) && Array.isArray(p.subjects) && !subjectError(p.province,p.track,p.subjects);
  const category = valid ? (p.subjects.includes('物理')?'物理类':'历史类') : '';
  const scoped = rows.filter(row => valid && !row.queryOnly && row.province===p.province && String(row.year)===p.year && row.category===category);
  const scoreInput = p.score ? Number(p.score) : null;
  const rankInput = p.rank ? Number(p.rank) : null;
  const {row,range,points}=rankMatch(scoped,scoreInput,rankInput);
  const conflict = rankInput!==null && (!Number.isSafeInteger(rankInput) || rankInput<=0 || !range || rankInput<range[0] || rankInput>range[1]);
  const score = conflict ? null : scoreInput ?? row?.score ?? null;
  const myRank=conflict?null:rankInput??range?.[1]??null;
  const trends=hunanTrends(scoped,points,myRank,score!==null&&score>=0&&score<=750?score:null);
  const lines = scoped.filter(r=>r.type==='admission');
  const comparisons=new Map<Fact,ScoreYear>();
  // 校方只列普通本科时，批次须由同省、年、科类、学校和专业组的首投记录补证。
  const plans = scoped.filter(r=>r.type==='plan').map(plan=>scopedPlan(plan,lines));
  const items = plans.filter((r):r is Fact=>r!==undefined).filter(r=>r.level==='major' && r.schoolName && r.majorName
    && ['本科批（普通）','本科普通批','本科批','本科'].includes(r.batch||'')
    && Number.isInteger(r.planCount) && r.planCount!>0 && eligible(r,lines,p.subjects))
    .map(plan=>{
      const line=groupLine(plan,lines);
      const delta=line && score!==null && Number.isFinite(score) && score>=0 && score<=750 ? score-line.minScore! : null;
      const trend=line?trends.matches.get(line)??null:null;
      const referenceDelta=delta!==null&&trend?.reference!=null?score!-trend.reference:delta;
      const band:string=practiceBand(referenceDelta);
      const metrics=(line&&comparisons.get(line))??scoreYear(plan,plan.year,line,points,points,myRank,score);
      if(line)comparisons.set(line,metrics);
      const {rank:lineRank,gap:rankDelta}=metrics;
      const kind=plan.admissionType==='中外合作办学'||plan.majorName!.includes('中外合作办学')||line?.groupName?.includes('中外合作')?'中外合作办学':'普通类';
      return {plan,line,delta,band,lineRank,rankDelta,kind,trend,referenceDelta,metrics};
    }).sort((a,b)=>Math.abs(a.referenceDelta??Infinity)-Math.abs(b.referenceDelta??Infinity));
  return {valid,category,score,range,conflict,row,items,specialTrend:trends.special};
}

type Recommendation=ReturnType<typeof recommend>['items'][number];
export function schoolGroups(items:readonly Recommendation[]){
  const groups=new Map<string,Recommendation[]>();
  for(const item of items){
    const p=item.plan;
    const key=JSON.stringify([p.province,p.year,p.category,p.schoolName,p.schoolCode,p.batch,
      p.admissionType,p.groupCode,p.groupCode?null:groups.size]);
    const group=groups.get(key)??[];
    group.push(item);
    groups.set(key,group);
  }
  return [...groups.values()];
}

const primary = ['物理','历史'];
export function replacesFirst(next:string, previous:string):boolean {
  return next!==previous && primary.includes(next) && primary.includes(previous);
}
export function secondaryFull(selected:string[], value:string):boolean {
  return !primary.includes(value) && selected.filter(s=>!primary.includes(s)).length>=2;
}

export function examFacts(province:string, year:string, selected:string[], art:boolean, culture:string, test:string) {
  const hunan=province==='湖南' && year==='2026';
  const physics=selected.includes('物理'), history=selected.includes('历史');
  const known=hunan && physics!==history;
  const valid=(s:string,max:number)=>s.trim()!=='' && Number.isFinite(Number(s)) && Number(s)>=0 && Number(s)<=max;
  return {
    undergraduate:art?(hunan?'文化 320 分 · 统考 197 分':''):known?(physics?'400 分':'446 分'):'',
    vocational:!art && known?'200 分':'',
    combined:art && hunan && valid(culture,750) && valid(test,300)
      ? ((Number(culture)*3+Number(test)*7)/10).toFixed(1):''
  };
}
export function ordinaryPreview(p:{examType?:string;batch?:string}) {
  return (!p.examType||p.examType==='普通类') && (!p.batch||p.batch==='本科批');
}
export function shortlist(items:ReturnType<typeof recommend>['items']) {
  const used=new Set<string>();
  return ['冲','稳','保'].flatMap(band=>{
    const pick=items.find(i=>i.kind==='普通类' && i.band===band && i.plan.schoolName && !used.has(i.plan.schoolName));
    if(!pick)return [];
    used.add(pick.plan.schoolName!);
    return [pick];
  });
}

export function subjectMode(province:string,track:string) {
  if(track!=='新高考选科')return '';
  if(['北京','上海','天津','浙江','山东','海南'].includes(province))return '3+3';
  return '河北 山西 内蒙古 辽宁 吉林 黑龙江 江苏 安徽 福建 江西 河南 湖北 湖南 广东 广西 重庆 四川 贵州 云南 陕西 甘肃 青海 宁夏'.split(' ').includes(province)?'3+1+2':'';
}

export function sameScoreHistory(rows:Fact[],year:number,category:string,score:number){
  const labels=year===2024?['普通高考（含全国性加分）','普通高考（含全国性和地方性加分）']:['普通高考'];
  return labels.flatMap(batch=>{
    const matches=rows.filter(r=>r.province==='湖南' && r.year===year && r.category===category && r.type==='rank'
      && r.score===score && !r.isRange && !r.scoreLabel && r.batch===batch && Number.isInteger(r.count)
      && Number.isInteger(r.cumulative) && r.count!>0 && r.cumulative!>=r.count!);
    return matches.length===1?matches:[];
  });
}

export function specialPlans(rows:Fact[],line:Fact){
  if(line.type!=='admission'||line.level!=='group'||line.province!=='湖南'||line.batch!=='本科批'
    ||line.round!=='第一次投档'||!line.groupCode||!line.schoolName)return [];
  const type=['国家专项','高校专项'].find(t=>line.groupName===`第${line.groupCode}组(${t})`);
  if(!type)return [];
  return rows.filter(r=>!r.queryOnly&&r.type==='plan'&&r.level==='major'&&r.year===line.year&&r.province===line.province
    &&r.category===line.category&&r.schoolName===line.schoolName&&r.groupCode===line.groupCode
    &&(r.batch===line.batch||r.batch==='本科批（普通）')&&r.admissionType===type+'计划'&&r.majorName&&Number.isInteger(r.planCount)&&r.planCount!>0);
}

export function filingReferences(rows:Fact[],province:string,year:string,category:string,query:string){
  const q=query.trim();
  return rows.filter(r=>r.type==='admission' && r.level==='group' && r.province===province &&
    String(r.year)===year && r.category===category && r.schoolName && r.groupCode && r.batch && r.round &&
    Number.isInteger(r.minScore) && r.minScore!>0 && r.minScore!<=750 &&
    (r.schoolName.includes(q)||r.schoolCode?.includes(q)));
}
export function majorHistory(rows:Fact[],plan:Fact,year:number){
  if(year>=plan.year)return [];
  return majorRecords(rows,plan,year).filter(r=>r.type==='admission'&&Number.isInteger(r.minScore)&&r.minScore!>0&&r.minScore!<=750);
}
