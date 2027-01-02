import {schoolPlanFilter} from '../../admissions/school-plans';
import {verifiedPrograms, type UniversityProgram} from './university-programs';
import {historicBand,type HistoryLine} from './scoring';
export interface AdmissionInput {
  province:string;year:number;subjectGroup:string;majorQuery:string;studentRank:number|null;
  subjects?:readonly string[];rankByYear?:Readonly<Record<number,number>>;school?:string;
}
export interface AdmissionRecord {
  queryOnly?:boolean;
  id:string;type:string;sourceId:string;province:string;year:number;category?:string|null;batch?:string|null;admissionType?:string|null;
  level?:string|null;educationLevel?:string|null;schoolName?:string|null;schoolCode?:string|null;majorName?:string|null;majorCode?:string|null;groupCode?:string|null;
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
  const wrapper=value.trim().match(/^(?:(?:物理|历史)(?:类)?\d+组[；;：:]?)?[（(]([^（）()]+)[）)]$/);
  const text=(wrapper?.[1]??value).replace(/思想政治/g,'政治').replace(/生物学/g,'生物').replace(/\s+/g,'');
  if(text.includes('除外')||text.includes('另')||text.includes('备注'))return 'unknown';
  if(!chosen.length)return 'unknown';
  const anyOne=text.match(/^(.+?)(?:任选一门|任选一科)$/);
  if(anyOne){
    const choices=anyOne[1]!.split(/[、，,或/／]/);
    if(!choices.every(s=>subjects.includes(s)))return 'unknown';
    return choices.some(s=>chosen.includes(s))?'eligible':'ineligible';
  }
  const normalized=text.replace(/(?:必须选考|均须选考|须选考|必选|首选|再选)/g,'');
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
function degree(row:AdmissionRecord):'college'|'vocational-bachelor'|'bachelor'|null{
  const label=[row.educationLevel,row.batch,row.admissionType].filter(Boolean).join(' ');
  if(/职业本科|本科层次职业教育|vocational-bachelor/.test(label))return 'vocational-bachelor';
  if(/高职专科|专科批|高职\(专科\)|^college$/.test(label))return 'college';
  if(/普通本科|^bachelor$/.test(label))return 'bachelor';
  return null;
}
function safeSource(value:string|undefined){try{const url=new URL(value??'');return ['https:','http:'].includes(url.protocol)?url.href:'';}catch{return '';}}
function identifyProgram(row:AdmissionRecord, programs:readonly UniversityProgram[], planSource:string){
  if(!planSource||row.level!=='major'||!row.majorName)return null;
  const declared=degree(row), rawLevel=row.educationLevel?.trim();
  const candidates=programs.filter(program=>
    program.school===row.schoolName&&program.year===row.year&&program.names.includes(row.majorName!)&&
    (declared?program.level===declared:rawLevel==='本科'&&program.level!=='college')&&
    (!program.trackNote||row.majorName!==program.trackNote.name||program.trackNote.pattern.test(row.text??''))&&
    safeSource(program.schoolUrl)&&safeSource(program.nationalUrl));
  const identities=new Set(candidates.map(p=>p.level+'/'+p.code));
  const program=candidates[0];
  if(identities.size!==1||!program)return null;
  if(row.majorCode&&/^\d{6}[A-Z]*$/.test(row.majorCode)&&row.majorCode!==program.code)return null;
  return program;
}
export function makeAdmissionOptions(input:AdmissionInput,records:readonly AdmissionRecord[],sources:readonly AdmissionSource[],programs:readonly UniversityProgram[]=verifiedPrograms){
  const urls=new Map(sources.map(s=>[s.id,safeSource(s.url)]));
  const scoped=records.filter(r=>!r.queryOnly&&r.province===input.province&&r.category===input.subjectGroup);
  // Only broaden discovery. Keep history, saved choices and qualification on the original printed unit.
  const school=input.school?.trim();
  const matches=school?schoolPlanFilter(school):undefined;
  const plans=scoped.filter(r=>r.type==='plan'&&r.year===input.year&&r.schoolName&&(!matches||matches(r.schoolName,r))
    && (!input.majorQuery || [r.majorName,r.majorCode,r.text].some(v=>v?.includes(input.majorQuery))));
  const subjectScope=(r:AdmissionRecord)=>r.subjectRequirements?.normalize('NFKC').replace(/\s+/g,'')??'';
  const linesByUnit=new Map<string,AdmissionRecord[]>();
  const ranks=new Map<string,Set<number>>();
  function unit(row:AdmissionRecord){return JSON.stringify([row.schoolName,batch(row),row.level,row.level==='group'?row.groupCode:row.level==='school'?'':row.majorName,row.groupCode??'']);}
  for(const row of scoped){
    if(row.type==='rank'&&urls.get(row.sourceId)&&row.score!=null&&row.cumulative!=null&&Number.isSafeInteger(row.cumulative)&&row.cumulative>0){
      const key=row.year+'/'+row.score;const seen=ranks.get(key)??new Set<number>();seen.add(row.cumulative);ranks.set(key,seen);
    }
    if(row.type==='admission'&&row.year<input.year&&urls.get(row.sourceId)){
      const key=unit(row),list=linesByUnit.get(key)??[];list.push(row);linesByUnit.set(key,list);
    }
  }
  return plans.map(p=>{
    const sourceUrl=urls.get(p.sourceId)??'';
    const program=identifyProgram(p,programs,sourceUrl);
    const subjects=sourceUrl?parseSubjectRequirement(p.subjectRequirements,input.subjects??[]):'unknown';
    const special=[p.admissionType,p.batch].join(' ').match(/(?:国家|高校)专项(?:计划)?/)?.[0];
    const qualification:Qualification=special && subjects==='eligible'?'unknown':subjects;
    const explanation=subjects==='unknown'?'选科条件或原文需要复核':subjects==='ineligible'?'所选科目不符合公布要求':'已核对公布的选科要求';
    const reason=special?[special,p.groupCode&&'第'+p.groupCode+'组','专项资格须另核',explanation].filter(Boolean).join(' · '):explanation;
    const key=unit(p);const history:HistoryLine[]=[];
    for(const h of linesByUnit.get(key)??[]){
      // The same major and batch can change subject requirements across years.
      // Never reuse a reference line when the two scopes cannot be matched.
      // The same placeholder on both records is not a known subject requirement.
      if(qualification==='unknown'||!subjectScope(p)||subjectScope(h)!==subjectScope(p))continue;
      const conversions=h.minScore==null?undefined:ranks.get(h.year+'/'+h.minScore);
      const comparable=h.level==='major'||h.level==='group'||h.level==='school';
      if(!comparable||!batch(h)||(h.level==='group'&&!h.groupCode)||(h.level==='major'&&!h.majorName))continue;
      history.push({year:h.year,unit:key,kind:h.level as HistoryLine['kind'],studentRank:input.rankByYear?.[h.year]??null,
        referenceRank:h.minRank??(conversions?.size===1?[...conversions][0]!:null),scope:[p.province,p.category,batch(p),h.round??''].join('|'),source:urls.get(h.sourceId)!});
    }
    const band=historicBand(history);
    return {id:p.id,year:p.year,schoolName:p.schoolName!,majorName:p.majorName??'',majorCode:p.majorCode??'',catalogMajorCode:program?.code??null,
      catalogSourceUrl:program?.schoolUrl??null,nationalSourceUrl:program?.nationalUrl??null,
      category:p.category??'',level:p.level??'',educationLevel:program?.level??degree(p),subjectRequirements:p.subjectRequirements??'',
      sourceUrl,history,band,qualification,reason};
  });
}
export type AdmissionOption=ReturnType<typeof makeAdmissionOptions>[number];
