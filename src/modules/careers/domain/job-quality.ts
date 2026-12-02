export interface JobQualityInput { sourceUrl: string; verifiedAt?: string; publishedAt?: string }
export interface JobQuality { freshness: 'current'|'stale'|'unknown'; checkedAt: string|null; explanation: string; issues: string[] }
const dayMs=86_400_000;
function validDay(value:string):boolean {
  const timestamp=Date.parse(value+'T00:00:00Z');
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0,10)===value;
}
function exactTime(value:string):number {
  if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value) || !validDay(value.slice(0,10))) return NaN;
  return Date.parse(value);
}
/** Product recency reminder, not a recruitment eligibility or closing rule. */
export function jobQuality(job: JobQualityInput, evaluatedAt: string, maxAgeDays = 30): JobQuality {
  const now=exactTime(evaluatedAt);
  if(!Number.isFinite(now) || !Number.isInteger(maxAgeDays) || maxAgeDays<0 || maxAgeDays>365) throw new Error('核验时间或时效阈值无效');
  let safeSource=false;
  try {const url=new URL(job.sourceUrl);safeSource=['https:','http:'].includes(url.protocol)&&!url.username&&!url.password;} catch { /* Missing provenance stays unknown. */ }
  if(!safeSource) return {freshness:'unknown',checkedAt:null,explanation:'来源链接缺失或无效，请先核对招聘原文。',issues:['source_missing_or_invalid']};
  const verified=job.verifiedAt??'';
  const dateOnly=validDay(verified);
  const checkedTime=dateOnly?Date.parse(verified+'T00:00:00+08:00'):exactTime(verified);
  if(!Number.isFinite(checkedTime) || checkedTime>now) return {freshness:'unknown',checkedAt:null,explanation:'未取得有效核验时间，不能以发布日期代替来源核验。',issues:[verified?'verification_invalid':'verification_missing']};
  const age=Math.floor((now+8*3_600_000)/dayMs)-Math.floor((checkedTime+8*3_600_000)/dayMs);
  if(age>maxAgeDays) return {freshness:'stale',checkedAt:verified,explanation:`距资料核验已超过${maxAgeDays}天，建议重新核对原文；不代表招聘结束。`,issues:['verification_stale']};
  return {freshness:'current',checkedAt:verified,explanation:`资料在${maxAgeDays}天内核验过；当前招聘状态仍以原文及截止时间为准。`,issues:[]};
}
