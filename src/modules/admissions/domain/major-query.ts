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
  majorName?:string|null;level?:string|null;schoolName?:string|null;
  educationLevel?:string|null;batch?:string|null;admissionType?:string|null;
};
// A name match is a lead for checking the source. Never certify a code or eligibility from it.
export function directMajorName(r:MajorRow):string {
  if(!r.schoolName||r.level!=='major'||/专科|高职|^college$/i.test([r.educationLevel,r.batch,r.admissionType].filter(Boolean).join(' ')))return '';
  return catalogueMajorName(r.majorName);
}
export type MajorSummary=[province:string, year:number, records:number, examples:string[]];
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
