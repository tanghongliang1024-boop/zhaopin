import type {Condition,Job,Requirement} from './types';

// Compatibility for the frozen 2026-12-06 seed and existing snapshots.
// An unparsed rule can still be a genuine quote. Never infer origin from conditions.length.
const legacyNotes=new Set(['请核对用人单位原文的学历、专业、经验及其他适用条件。','详见职位描述']);
const legacySummaries=new Set(['查本次研究生学历或硕士学位及以上的取得日期和原件','毕业专业、教师资格学科、职称学科按本批岗位适配']);
export function requirementOrigin(r:Pick<Requirement,'quote'|'origin'>){
  const text=r.quote.trim();
  if(r.origin==='editorial'||legacyNotes.has(text))return 'editorial';
  if(r.origin==='summary'||legacySummaries.has(text)||/^(来源条款摘要|详见原文|详见职位描述、)/.test(text))return 'summary';
  return 'source';
}

// Two archived education quotes also state a second mandatory criterion.
// Bind it to the reviewed revision and exact phrase, never to the search filters.
function completeEducation(job:Job,r:Requirement):Requirement{
  if(job.version!=='board-20261206'||job.batch!=='国聘 · 校园招聘'||r.id!=='minimum-education')return r;
  let extra:Condition;
  if(job.id==='gp-217493866691953940'&&r.quote==='2027届大学专科及以上学历毕业生'){
    extra={key:'cohort',operator:'equals',value:2027};
  }else if(job.id==='gp-218613458583683283'&&r.quote==='全日制大学本科及以上学历'){
    extra={key:'fullTime',operator:'equals',value:true};
  }else return r;
  if(r.conditions.some(c=>c.key===extra.key))return r;
  return {...r,mode:'all',conditions:[...r.conditions,extra]};
}

export function jobWithSourceTerms(job:Job):Job{
  const notes=job.requirements.filter(r=>requirementOrigin(r)==='editorial').map(r=>r.quote);
  const requirements=job.requirements.filter(r=>requirementOrigin(r)!=='editorial').map(r=>completeEducation(job,r));
  if(!notes.length)return requirements.every((r,i)=>job.requirements[i]===r)?job:{...job,requirements};
  return {...job,requirements,
    reviewNote:[...new Set([job.reviewNote,...notes].filter(Boolean))].join(' ')};
}
