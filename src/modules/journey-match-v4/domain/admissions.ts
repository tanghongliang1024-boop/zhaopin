import {historicBand,type HistoryLine} from './scoring';
export interface AdmissionInput {
  province:string;year:number;subjectGroup:string;majorQuery:string;studentRank:number|null;
  subjects?:readonly string[];rankByYear?:Readonly<Record<number,number>>;school?:string;
}
export interface AdmissionRecord {
  id:string;type:string;sourceId:string;province:string;year:number;category?:string|null;batch?:string|null;admissionType?:string|null;
  level?:string|null;schoolName?:string|null;majorName?:string|null;majorCode?:string|null;groupCode?:string|null;
  subjectRequirements?:string|null;minRank?:number|null;minScore?:number|null;round?:string|null;text?:string|null;
  score?:number|null;cumulative?:number|null;
}
export interface AdmissionSource{id:string;url:string}
export type Qualification='eligible'|'unknown'|'ineligible';
const subjects=['物理','化学','生物','历史','政治','地理','技术'];
// Handle only expressions whose complete meaning is recognized. Narratives and exceptions need manual verification.
export function parseSubjectRequirement(value:string|null|undefined,chosen:readonly string[]):Qualification{
  if(!value?.trim())return 'unknown';
  if(/^(?:不限|不提科目要求|不提再选科目要求|无科目要求)$/.test(value.trim()))return 'eligible';
  const wrapper=value.match(/^[^（）()]*[（(]([^（）()]+)[）)]$/);
  const text=(wrapper?.[1]??value).replace(/思想政治/g,'政治').replace(/生物学/g,'生物').replace(/\s+/g,'');
  if(text.includes('除外')||text.includes('另')||text.includes('备注'))return 'unknown';
  if(!chosen.length)return 'unknown';
  const normalized=text.replace(/(?:必须选考|均须选考|须选考|必选|首选|再选)/g,'').replace(/(?:均可|任选一门|任选一科)/g,'');
  const parts=normalized.split(/[+＋、，,与和]/);
  const allowed=new Set(subjects);
  for(const part of parts){
    if(part==='不限')continue;
    const alternatives=part.split(/或|[/／]/);
    if(!alternatives.every(s=>allowed.has(s)))return 'unknown';
    if(!alternatives.some(s=>chosen.includes(s)))return 'ineligible';
  }
  return 'eligible';
}
function batch(row:AdmissionRecord){return row.batch||row.admissionType||'';}
function safeSource(value:string|undefined){try{const url=new URL(value??'');return ['https:','http:'].includes(url.protocol)?url.href:'';}catch{return '';}}
export function makeAdmissionOptions(input:AdmissionInput,records:readonly AdmissionRecord[],sources:readonly AdmissionSource[]){
  const urls=new Map(sources.map(s=>[s.id,safeSource(s.url)]));
  const scoped=records.filter(r=>r.province===input.province&&r.category===input.subjectGroup);
  const plans=scoped.filter(r=>r.type==='plan'&&r.year===input.year&&r.schoolName&&(!input.school||r.schoolName===input.school)
    && (!input.majorQuery || [r.majorName,r.majorCode,r.text].some(v=>v?.includes(input.majorQuery))));
  const linesByUnit=new Map<string,AdmissionRecord[]>();
  const ranks=new Map<string,Set<number>>();
  function unit(row:AdmissionRecord){return JSON.stringify([row.schoolName,batch(row),row.level,row.level==='group'?row.groupCode:row.level==='school'?'':row.majorName,row.groupCode??'']);}
  for(const row of scoped){
    if(row.type==='rank'&&row.score!=null&&row.cumulative!=null&&row.cumulative>0){
      const key=row.year+'/'+row.score;const seen=ranks.get(key)??new Set<number>();seen.add(row.cumulative);ranks.set(key,seen);
    }
    if(row.type==='admission'&&row.year<input.year&&urls.get(row.sourceId)){
      const key=unit(row),list=linesByUnit.get(key)??[];list.push(row);linesByUnit.set(key,list);
    }
  }
  return plans.map(p=>{
    const sourceUrl=urls.get(p.sourceId)??'';
    const qualification=sourceUrl?parseSubjectRequirement(p.subjectRequirements,input.subjects??[]):('unknown' as const);
    const key=unit(p);const history:HistoryLine[]=[];
    for(const h of linesByUnit.get(key)??[]){
      const conversions=h.minScore==null?undefined:ranks.get(h.year+'/'+h.minScore);
      const comparable=h.level==='major'||h.level==='group'||h.level==='school';
      if(!comparable||!batch(h)||(h.level==='group'&&!h.groupCode)||(h.level==='major'&&!h.majorName))continue;
      history.push({year:h.year,unit:key,kind:h.level as HistoryLine['kind'],studentRank:input.rankByYear?.[h.year]??null,
        referenceRank:h.minRank??(conversions?.size===1?[...conversions][0]!:null),scope:[p.province,p.category,batch(p),h.round??''].join('|'),source:urls.get(h.sourceId)!});
    }
    const band=historicBand(history);
    return {id:p.id,year:p.year,schoolName:p.schoolName!,majorName:p.majorName??'',category:p.category??'',level:p.level??'',subjectRequirements:p.subjectRequirements??'',
      sourceUrl,history,band,qualification,reason:qualification==='unknown'?'选科条件或原文需要复核':qualification==='ineligible'?'所选科目不符合公布要求':'已核对公布的选科要求'};
  });
}
export type AdmissionOption=ReturnType<typeof makeAdmissionOptions>[number];
