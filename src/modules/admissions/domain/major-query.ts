import {annotatedSources,fujianPhysics2026} from '../plan-sources';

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
  id?:string;
  province?:string;year?:number;
  sourceId?:string|null;type?:string|null;text?:string|null;
  majorName?:string|null;level?:string|null;schoolName?:string|null;
  educationLevel?:string|null;batch?:string|null;admissionType?:string|null;
};
// A name match is a lead for checking the source. Never certify a code or eligibility from it.
export function directMajorName(r:MajorRow):string {
  if(!r.schoolName||r.level!=='major'||/专科|高职|^college$/i.test([r.educationLevel,r.batch,r.admissionType].filter(Boolean).join(' ')))return '';
  if(r.type==='plan'&&r.province==='黑龙江'&&r.year===2025&&r.sourceId==='pubprov-heilongjiang-2025-physics'&&
    r.id===r.sourceId+'-p150-t1-r19'&&r.schoolName==='哈尔滨师范大学'&&r.majorName==='物理学(行知实验班)师范类)')return '物理学';
  if(r.type==='plan'&&r.province==='福建'&&r.year===2026&&r.sourceId===fujianPhysics2026){
    if(r.id===r.sourceId+'-p17-r54'&&r.majorName==='网络空间安全〔网络安全创新应用初级技术军官(实验班)〕')return '网络空间安全';
    if((r.id===r.sourceId+'-p11-r15'||r.id===r.sourceId+'-p11-r17')&&
      /^探测制导与控制技术〔舰艇对[海空]\(枪炮、导弹\)初级指挥军官〕$/.test(r.majorName??''))return '探测制导与控制技术';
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

export function summarizeMajorPlans(majors:readonly {name:string;code:string}[],plans:Iterable<MajorRow & {province:string;year:number;type:string}>) {
  const codes=new Map(majors.map(m=>[m.name,m.code]));
  const index=new Map<string,Map<string,MajorSummary>>();
  for(const row of plans){
    if(row.type!=='plan'||!row.schoolName)continue;
    const code=codes.get(directMajorName(row));
    if(!code)continue;
    const entries=index.get(code)??new Map<string,MajorSummary>();
    index.set(code,entries);
    const key=row.province+'/'+row.year;
    const item:MajorSummary=entries.get(key)??[row.province,row.year,0,[]];
    item[2]++;
    if(item[3].length<3&&!item[3].includes(row.schoolName))item[3].push(row.schoolName);
    entries.set(key,item);
  }
  return Object.fromEntries([...index].map(([code,entries])=>[code,[...entries.values()].sort((a,b)=>b[1]-a[1])]));
}
