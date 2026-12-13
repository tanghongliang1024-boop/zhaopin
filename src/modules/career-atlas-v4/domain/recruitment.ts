import type {Facts,Job} from '../../graduation';
import {assessRequirements,hasSource} from '../../graduation';

export interface RecruitmentFields {
  batch?:string; jobCode?:string; jobVersion?:string; professionalDirectory?:string; directoryUrl?:string;
  directoryMatches?:readonly {name:string;code:string}[]; allowedCodes?:readonly string[];
}
type Notice=RecruitmentFields & {
  id:string;kind:string;careerId:string;sourceUrl:string;publishedAt:string;publisher:string
};
export interface RecruitmentBasis {
  batch:string;version:string;jobCode:string;professionalDirectory:string;publishedAt:string;
  publisher:string;directoryUrl:string;
}

/** Resolve the publication independently of any student claim. No fallback across batches or revisions. */
export function recruitmentRule(job:Job,sources:readonly Notice[]){
  const publicNotices=sources.filter(s=>s.id===job.id&&s.kind==='public-recruitment');
  const same=publicNotices.filter(s=>s.batch===job.batch&&s.jobVersion===job.version&&s.sourceUrl===job.sourceUrl&&
    job.careerIds.includes(s.careerId));
  const notice=same.length===1?same[0]:undefined;
  const basis:RecruitmentBasis|undefined=notice?.professionalDirectory?.trim()&&notice.jobCode?.trim()&&notice.directoryUrl&&
      hasSource(job.sourceUrl)&&hasSource(notice.directoryUrl)&&notice.publishedAt&&notice.publisher?
    {batch:job.batch,version:job.version,jobCode:notice.jobCode,professionalDirectory:notice.professionalDirectory,
      directoryUrl:notice.directoryUrl,publishedAt:notice.publishedAt,publisher:notice.publisher}:undefined;
  return {basis,assess(facts:Facts){
    if(!publicNotices.length&&job.recruitmentTrack!=='public-recruitment')return assessRequirements(job.requirements,facts);
    const major=facts.major;
    const name=typeof major?.value==='string'?major.value.trim():'';
    const matches=new Set(notice?.directoryMatches?.filter(m=>name&&(m.name===name||m.code===name)).map(m=>m.code));
    const code=matches.size===1?[...matches][0]:undefined;
    const allowed=notice?.allowedCodes?.filter(c=>c.trim());
    const resolved=basis&&name&&name!=='unknown'&&code?.trim()&&allowed?.length&&major&&['self','verified'].includes(major.source);
    if(resolved&&code&&allowed?.includes(code))return assessRequirements(job.requirements,facts);

    // A yes/no attestation about one's academic field is not a second route
    // around the same batch's directory. Preserve explicit negatives and unrelated facts.
    const subjectKeys=new Set(job.requirements.filter(r=>r.id==='subject').flatMap(r=>r.conditions.map(c=>c.key)));
    const rest=Object.fromEntries(Object.entries(facts).filter(([key,fact])=>
      key!=='major'&&!(subjectKeys.has(key)&&fact.value===true)));
    if(!resolved||!code||!allowed||!major)return assessRequirements(job.requirements,rest);
    // A directory can narrow the posted conditions, never broaden an explicit list.
    const requirements=job.requirements.map(r=>({...r,conditions:r.conditions.map(c=>
      c.key==='major'?{key:'major',operator:'oneOf' as const,value:allowed}:c)}));
    return assessRequirements(requirements,{...rest,major:{...major,value:code,detail:name+' · '+code}});
  }};
}
