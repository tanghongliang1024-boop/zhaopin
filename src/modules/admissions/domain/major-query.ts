import {namedMembers} from './named-members';
import memberTables from '../reviewed-member-rows.json';
import {annotatedSources,fujianPhysics2026,fujianRegularPhysics2026,undergraduateTables} from '../plan-sources';

import degreeRows from '../published-major-levels.json';

// Cross-checked against the university's annual plans. The provincial row ID
// includes the source ID and its page/row locator. Reject changed or reused rows.
const publishedDegrees:Readonly<Record<string,readonly (string|number)[]>>=degreeRows;

// Provincial application codes are local. Only the published name is compared here.
export function catalogueMajorName(label:string|null|undefined):string {
  const original=label?.trim()??'';
  const start=original.search(/[(（]/);
  if(start<=0)return original;
  let depth=0;
  for(const c of original.slice(start)){
    if(c==='('||c==='（')depth++;
    else if(c===')'||c==='）'){if(--depth<0)return original;}
    else if(depth===0&&c.trim())return original;
  }
  return depth===0?original.slice(0,start).trim():original;
}
type MajorRow={
  id?:string;universityPrintedCode?:string|null;sourceLocator?:string|null;subjectRequirements?:string|null;duration?:string|null;
  schoolCode?:string|null;groupCode?:string|null;majorCode?:string|null;category?:string|null;planCount?:number|null;
  province?:string;year?:number;
  sourceId?:string|null;type?:string|null;text?:string|null;
  majorName?:string|null;level?:string|null;schoolName?:string|null;
  educationLevel?:string|null;batch?:string|null;admissionType?:string|null;
};
// A name match is a lead for checking the source. Never certify a code or eligibility from it.
export function directMajorName(r:MajorRow):string {
  if(!r.schoolName||r.level!=='major'||/专科|高职(?!本科)|^college$/i.test([r.educationLevel,r.batch,r.admissionType].filter(Boolean).join(' ')))return '';
  if(r.type==='plan'&&r.province==='黑龙江'&&r.year===2025&&r.sourceId==='pubprov-heilongjiang-2025-physics'&&
    r.id===r.sourceId+'-p150-t1-r19'&&r.schoolName==='哈尔滨师范大学'&&r.majorName==='物理学(行知实验班)师范类)')return '物理学';
  if(r.type==='plan'&&r.province==='福建'&&r.year===2026&&r.sourceId===fujianPhysics2026){
    if(r.id===r.sourceId+'-p17-r54'&&r.majorName==='网络空间安全〔网络安全创新应用初级技术军官(实验班)〕')return '网络空间安全';
    if((r.id===r.sourceId+'-p11-r15'||r.id===r.sourceId+'-p11-r17')&&
      /^探测制导与控制技术〔舰艇对[海空]\(枪炮、导弹\)初级指挥军官〕$/.test(r.majorName??''))return '探测制导与控制技术';
  }
  // Only these four rows in the 2026 Hebei Normal University prospectus
  // use square brackets for vocal/instrument tracks. Keep the full label for display.
  if(r.type==='plan'&&r.schoolName==='河北师范大学'&&r.province==='河北'&&r.year===2026&&
     r.sourceId==='hbbook57-4113010094-67accc2f242801e0'&&r.schoolCode==='0658'&&
     r.category==='艺术(不分科目类)'&&r.admissionType==='艺考类(统考)'&&
     r.batch==='本科提前批B段'&&r.educationLevel==='本科'){
    const rows=[
      [5,'音乐学[声乐]（师）',9,'音乐学'],[6,'音乐学[器乐]（师）',4,'音乐学'],
      [7,'音乐表演（中外合作办学）[声乐]',36,'音乐表演'],[8,'音乐表演（中外合作办学）[器乐]',64,'音乐表演']
    ] as const;
    for(const [line,original,seats,major] of rows){
      if(r.id===r.sourceId+'-r'+line&&r.majorName===original&&r.planCount===seats&&
         r.sourceLocator==='2026年河北，省内第4图第2表，数据第'+line+'行，2026年计划数列')return major;
    }
  }
  const bnuMusicSource=r.year===2026 ? /^bnu-beijing-2026-(11|32|33|43|44)$/.test(r.sourceId??'') :
    (r.year===2024||r.year===2025)&&r.sourceId?.startsWith('bnu-beijing-'+r.year+'-')&&
      /^bnu-beijing-202[45]-(11|13|14|37|44)$/.test(r.sourceId);
  if(r.type==='plan'&&r.schoolName==='北京师范大学'&&bnuMusicSource&&
    /^音乐学（器乐）<(笛子|古筝|琵琶|二胡)>$/.test(r.majorName??''))return '音乐学';
  if(r.type==='plan'&&r.schoolName==='哈尔滨师范大学'&&r.year===2026&&r.province==='新疆'&&
    r.sourceId==='univ-4123010231-2026-31'&&r.majorName?.endsWith('（定向）#B26'))
    return catalogueMajorName(r.majorName.slice(0,-4));
  // CSU identifies its medical examination note with this marker, not part of the major name.
  const hasExamNote=r.type==='plan'&&r.sourceId===annotatedSources.centralSouth&&r.schoolName==='中南大学'&&
    r.majorName?.startsWith('▲')&&r.text?.includes('▲体检要求');
  const specialTrack=r.province==='福建'&&r.year===2024&&r.type==='plan'&&
    (r.sourceId===annotatedSources.fujianEarlyPhysics||r.sourceId===annotatedSources.fujianEarlyHistory);
  const label=specialTrack?r.majorName?.replace(/\[军事\((?:非指挥|指技融合|指挥)\)类\]$/u,''):r.majorName;
  return catalogueMajorName(hasExamNote?label?.slice(1):label);
}
export type MajorSummary=[province:string, year:number, records:number, examples:string[]];
export function validSummaries(input:unknown,provinces:readonly string[]):input is MajorSummary[] {
  return Array.isArray(input)&&input.every(r=>Array.isArray(r)&&r.length===4&&provinces.includes(r[0])&&
    Number.isSafeInteger(r[1])&&r[1]>=1900&&r[1]<2200&&Number.isSafeInteger(r[2])&&r[2]>0&&
    Array.isArray(r[3])&&r[3].length>0&&r[3].length<=Math.min(3,r[2])&&r[3].every(n=>typeof n==='string'&&n.trim()));
}

type CatalogueEntry={name:string;code:string;level?:string};
type SchoolEntry={name:string;level:string};
type Level='bachelor'|'vocational-bachelor'|'college';
type Names=Map<string,string>;

// The provincial rules for 2024–26 put 省内公安院校 under 本科提前批.
// This is the selection round, not the qualification awarded by the college.
// Only recognise its three-year programmes on the six verified plan tables.
const earlyCollegePages:Readonly<Record<string,readonly number[]>>={
  'pubprov-heilongjiang-2024-history':[61,62], 'pubprov-heilongjiang-2024-physics':[81,82,83],
  'pubprov-heilongjiang-2025-history':[51,52], 'pubprov-heilongjiang-2025-physics':[82,83,84,85],
  'pubprov-heilongjiang-2026-history':[56,57], 'pubprov-heilongjiang-2026-physics':[66,67,68],
};
function isProvincialEarlyCollegePlan(r:MajorRow):boolean{
  if(r.type!=='plan'||r.province!=='黑龙江'||r.schoolName!=='黑龙江公安警官职业学院'||
     r.schoolCode!=='4400'||r.batch!=='普通类本科提前批'||r.admissionType!=='省内公安院校'||
     r.educationLevel!=='专科'||r.duration!=='3'||!r.sourceId||!r.id||
     !['治安管理','道路交通管理','警务指挥与战术','刑事科学技术','网络安全与执法','刑事侦查'].includes(r.majorName??''))return false;
  const stream=r.category==='历史类'?'history':r.category==='物理类'?'physics':undefined;
  if(!stream||r.sourceId!=='pubprov-heilongjiang-'+r.year+'-'+stream||!r.id.startsWith(r.sourceId+'-'))return false;
  const row=/^p([1-9]\d*)-t1-r[1-9]\d*$/.exec(r.id.slice(r.sourceId.length+1));
  return !!row&&earlyCollegePages[r.sourceId]?.includes(Number(row[1]))===true;
}

// Only a reviewed university table can disambiguate levels for a shared name.
// The provincial application number and the university's internal ID are unrelated.
// Use the national directory, not a local application number or a name substring.
// A vocational university can also enroll junior college students in the same year.
function classifyPlan(majors:readonly CatalogueEntry[],schools:readonly SchoolEntry[]=[]){
  const byLevel:Record<Level,Names>={bachelor:new Map(),college:new Map(),'vocational-bachelor':new Map()};
  for(const m of majors){
    const level=m.level??'bachelor';
    if(level==='bachelor'||level==='college'||level==='vocational-bachelor')
      byLevel[level].set(m.name,m.code);
  }
  const vocational=new Set(schools.filter(s=>s.level==='本科'&&/职业(?:技术)?大学$/.test(s.name)).map(s=>s.name));
  return (r:MajorRow)=>{
    if(!r.schoolName||r.level!=='major')return;
    const education=r.educationLevel?.trim()??'';
    const description=[education,r.batch,r.admissionType].filter(Boolean).join(' ');
    // A combined intake can share a name with just one of its eventual majors.
    const note=r.text??'';
    const list=/(?:含|内设|学院设)[^；;。]*、/u;
    const listsChoices=/大类内任选|专业分流任选|专业任选|任选专业|上述专业内任选|上述专业中自由选择分流方向|专业自由分流/u.test(note)&&
      (list.test(note)||list.test(r.majorName??''));
    if(education==='预科'||r.admissionType?.trim()==='大类招生'||listsChoices||
       /[（(]\s*(?:按|含)?大类招生(?=[，,、)）\s]|$)/u.test(r.majorName??'')||
       /按(?:大)?类招(?:生)?[,，。；;]\s*含/u.test(note))return;
    const junior=/专科|^college$/.test(description)||education==='college'||(!/本科/.test(description)&&/高职/.test(description));
    const degree=/本科/.test(description)||education==='bachelor'||education==='vocational-bachelor';
    if(junior&&degree&&!isProvincialEarlyCollegePlan(r))return;
    if(junior)return byLevel.college.get(catalogueMajorName(r.majorName));
    const name=directMajorName(r);
    if(!name)return;
    const ordinary=byLevel.bachelor.get(name),professional=byLevel['vocational-bachelor'].get(name);
    if(education==='vocational-bachelor'||/职业本科|高职本科|本科层次职业/.test(description))return professional;
    if(education==='普通本科'||education==='bachelor')return ordinary;
    if(!degree){
      const table=undergraduateTables.get(r.sourceId??'');
      if(!education&&!/预科/.test(description)&&r.type==='plan'&&table&&r.schoolName===table[0]&&r.year&&table[1].includes(r.year)
        &&r.admissionType&&table[2].includes(r.admissionType))return ordinary;
      // A missing level must not send a shared name to an arbitrary catalogue.
      return !professional&&!byLevel.college.has(name)?ordinary:undefined;
    }
    // A university can offer both degrees. A sole catalogue match is a name lead only.
    if(ordinary&&professional){
      const institution=catalogueMajorName(r.schoolName);
      // This university publishes both ordinary and vocational bachelor programmes
      // under the same name. The generic provincial 本科 heading cannot separate them.
      if(institution==='景德镇艺术职业大学'){
        const evidence=r.id&&r.sourceId&&r.id.startsWith(r.sourceId+'-p')?publishedDegrees[r.id]:undefined;
        if(evidence&&r.type==='plan'&&r.schoolName===institution&&r.educationLevel==='本科'&&
           evidence[0]===r.province&&evidence[1]===r.year&&evidence[2]===r.schoolCode&&
           evidence[3]===r.majorCode&&evidence[4]===r.category&&evidence[5]===r.majorName&&
           evidence[6]===r.planCount&&(evidence[7]===ordinary||evidence[7]===professional))return evidence[7];
        return [ordinary,professional] as const;
      }
      // The school's programme register identifies this Fujian plan as 310208.
      if(r.type==='plan'&&r.year===2026&&r.province==='福建'&&r.schoolName==='南昌工学院'&&
         name==='虚拟现实技术'&&r.sourceId===fujianRegularPhysics2026&&r.id===r.sourceId+'-p317-r53')return professional;
      if(vocational.has(institution))return professional;
    }
    return ordinary??professional;
  };
}

export function majorCodeLookup(majors:readonly CatalogueEntry[],schools:readonly SchoolEntry[]=[]){
  const classify=classifyPlan(majors,schools);
  return (row:MajorRow)=>{
    const match=classify(row);
    return typeof match==='string'?match:undefined;
  };
}

// School tables publish one quota and a list of majors. The list is independent
// of an exact-name match. Only reviewed rows may use this additional route.
type SchoolTable={school:string;province:string;year:number;sha256:string;rows:Record<string,(string|number)[]>};
const approved:Readonly<Record<string,SchoolTable>>=memberTables;

export function memberPlanLookup(majors:readonly CatalogueEntry[]){
  const directory=new Map(majors.map(m=>[m.code,m]));
  return (r:MajorRow):string[]=>{
    if(r.type!=='plan'||r.level!=='major'||!r.id)return [];
    const verified=namedMembers(r,directory);
    if(verified.length)return verified;
    if(!r.sourceId?.startsWith('univ-')||
       !r.id?.startsWith(r.sourceId+'-'))return [];
    const table=approved[r.sourceId];
    if(!table||r.schoolName!==table.school||r.province!==table.province||r.year!==table.year)return [];
    const row=table.rows[r.id.slice(r.sourceId.length+1)];
    if(!Array.isArray(row))return [];
    const [name,category,batch,education,count,kind,group,codeInTable,subject,locator]=row;
    if(r.majorName!==name||r.category!==category||(r.batch??'')!==batch||r.educationLevel!==education||
       r.sourceLocator!==locator||(r.majorCode??'')!==codeInTable||(r.subjectRequirements??'')!==subject||
       r.planCount!==count||(r.admissionType??'')!==kind||typeof group!=='string')return [];
    const parts=(r.text??'').split('；').filter(p=>p.startsWith('包含专业 '));
    if(parts.length!==1||parts[0]!=='包含专业 '+group)return [];
    const level=education==='普通本科'?'bachelor':education==='专科'?'college':null;
    const codes=new Set<string>();
    for(const entry of group.split(';')){
      const value=entry.trim(),code=value.slice(0,value.indexOf('-')),major=directory.get(code);
      if(!level||!major||major.level!==level||value!==code+'-'+major.name||codes.has(code))return [];
      codes.add(code);
    }
    return codes.size>=2?[...codes]:[];
  };
}

type Plan=MajorRow & {province:string;year:number;type:string};
type SummaryIndex=Map<string,Map<string,MajorSummary>>;
function summarize(index:SummaryIndex) {
  return Object.fromEntries([...index].map(([code,entries])=>[code,[...entries.values()].sort((a,b)=>b[1]-a[1])]));
}

export function majorPlanIndex(majors:readonly CatalogueEntry[],plans:Iterable<Plan>,schools:readonly SchoolEntry[]=[]){
  const classify=classifyPlan(majors,schools);
  const direct:SummaryIndex=new Map(),unresolved:SummaryIndex=new Map(),members:SummaryIndex=new Map();
  const findMembers=memberPlanLookup(majors),seen=new Set<string>();
  for(const row of plans){
    if(row.type!=='plan'||!row.schoolName)continue;
    const match=classify(row);
    const definite=typeof match==='string';
    const index=definite?direct:match?unresolved:members;
    const codes=definite?[match]:match??findMembers(row);
    if(!codes.length)continue;
    if(index===members&&row.id){
      if(seen.has(row.id))continue;
      seen.add(row.id);
    }
    for(const code of codes){
      const entries=index.get(code)??new Map<string,MajorSummary>();
      index.set(code,entries);
      const key=row.province+'/'+row.year+(index===unresolved?'/'+row.schoolName:'');
      const item:MajorSummary=entries.get(key)??[row.province,row.year,0,[]];
      item[2]++;
      if(item[3].length<3&&!item[3].includes(row.schoolName))item[3].push(row.schoolName);
      entries.set(key,item);
    }
  }
  return {byCode:summarize(direct),byMember:summarize(members),unresolved:summarize(unresolved)};
}

export function summarizeMajorPlans(majors:readonly CatalogueEntry[],plans:Iterable<Plan>,schools:readonly SchoolEntry[]=[]){
  return majorPlanIndex(majors,plans,schools).byCode;
}

// A filing table is a later snapshot. Never feed this view into the independent plan index.
export function hasFilingTable(province:string,year:string):boolean{
  return province==='浙江'&&['','2025','2026'].includes(year)||
    province==='山东'&&['','2025'].includes(year);
}
export function publishedQuota(r:MajorRow & {round?:string|null;rawRow?:number}):boolean{
  if(r.type!=='admission'||r.level!=='major'||!r.schoolName?.trim()||!r.majorName?.trim()||
    !r.schoolCode?.trim()||!r.majorCode?.trim()||r.category!=='综合改革'||
    !Number.isSafeInteger(r.planCount)||Number(r.planCount)<=0||r.rawRow===undefined||!Number.isSafeInteger(r.rawRow))return false;
  // One-based data rows in the three published workbooks. 浙江 2026 ends with a blank and a note.
  if(r.province==='山东'&&r.year===2025)
    return r.sourceId==='national-sd2025'&&r.batch==='普通类常规批'&&r.round==='第1次志愿'&&r.rawRow>=3&&r.rawRow<=21383;
  return r.province==='浙江'&&(r.year===2025||r.year===2026)&&r.sourceId==='national-zj'+r.year&&
    r.batch==='普通类第一段'&&r.round==='平行志愿'&&r.rawRow>=2&&r.rawRow<=(r.year===2025?17891:18544);
}
