import {annotatedSources} from '../plan-sources';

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
  province?:string;year?:number;
  sourceId?:string|null;type?:string|null;text?:string|null;
  majorName?:string|null;level?:string|null;schoolName?:string|null;
  educationLevel?:string|null;batch?:string|null;admissionType?:string|null;
};
// A name match is a lead for checking the source. Never certify a code or eligibility from it.
export function directMajorName(r:MajorRow):string {
  if(!r.schoolName||r.level!=='major'||/专科|高职|^college$/i.test([r.educationLevel,r.batch,r.admissionType].filter(Boolean).join(' ')))return '';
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
