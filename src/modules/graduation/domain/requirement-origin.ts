import type {Job,Requirement} from './types';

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

export function jobWithSourceTerms(job:Job):Job{
  const notes=job.requirements.filter(r=>requirementOrigin(r)==='editorial').map(r=>r.quote);
  if(!notes.length)return job;
  return {...job,requirements:job.requirements.filter(r=>requirementOrigin(r)!=='editorial'),
    reviewNote:[...new Set([job.reviewNote,...notes].filter(Boolean))].join(' ')};
}
