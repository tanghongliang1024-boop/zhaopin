import type {Job,Status} from './types';

const day = /^\d{4}-\d\d-\d\d$/;
const zone = /^[+-](?:0\d|1[0-3]):[0-5]\d$|^[+-]14:00$/;
const instant = /^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(Z|[+-]\d\d:\d\d)$/;

function validDay(value:string):boolean {
  if (!day.test(value)) return false;
  const time=Date.parse(value+'T00:00:00Z');
  return Number.isFinite(time) && new Date(time).toISOString().slice(0,10) === value;
}
export function timestamp(raw:string):number {
  const parts=instant.exec(raw);
  if (!parts || (parts[1] !== 'Z' && !zone.test(parts[1]!)) || !validDay(raw.slice(0,10))) return NaN;
  return Date.parse(raw);
}
function boundary(raw:string|undefined, offset:string|undefined, end:boolean):number {
  if (!raw) return NaN;
  if (!day.test(raw)) return timestamp(raw);
  if (!validDay(raw) || !offset || !zone.test(offset)) return NaN;
  return Date.parse(raw+'T00:00:00'+offset) + (end ? 86400000 : 0);
}
export function hasSource(url:string):boolean {
  try {
    const parsed=new URL(url);
    return ['http:','https:'].includes(parsed.protocol) && !parsed.username && !parsed.password;
  } catch {return false;}
}
export function openingStatus(job:Job, now:number):Status {
  if (!hasSource(job.sourceUrl)) return 'unknown';
  if (job.withdrawn) return 'withdrawn';
  const closes=boundary(job.closesAt, job.dateOffset, true);
  if (now >= closes) return 'closed';
  const opens=boundary(job.opensAt, job.dateOffset, false);
  if (now < opens && (!Number.isFinite(closes) || opens<closes)) return 'upcoming';
  const verification=day.test(job.verifiedAt) ? boundary(job.verifiedAt,job.dateOffset,false) : timestamp(job.verifiedAt);
  if (!Number.isFinite(verification) || verification>now || !job.timingEvidence ||
      (job.opensAt && !Number.isFinite(opens)) || (job.closesAt && !Number.isFinite(closes))) return 'unknown';
  if (job.openEvidenceAt && job.dateOffset && zone.test(job.dateOffset)) {
    const observed=timestamp(job.openEvidenceAt);
    const offsetMinutes=(job.dateOffset[0]==='-'?-1:1)*(Number(job.dateOffset.slice(1,3))*60+Number(job.dateOffset.slice(4)));
    const localDay=(t:number)=>Math.floor((t+offsetMinutes*60000)/86400000);
    if (observed<=now && localDay(observed)===localDay(now) && !(opens>=closes)) return 'open';
  }
  if (!Number.isFinite(opens) || !Number.isFinite(closes) || opens>=closes) return 'unknown';
  return 'open';
}
export function currentVersions(records:readonly Job[], now:number):Job[] {
  const selected=new Map<string,Job>();
  const revisions=records.map(job=>({job,since:timestamp(job.versionAt)}))
    .filter(r=>Number.isFinite(r.since) && r.since<=now)
    .sort((a,b)=>a.since-b.since || Number(!!a.job.withdrawn)-Number(!!b.job.withdrawn));
  for (const {job} of revisions) {
    if (!job.id || !job.batch || !job.version) continue;
    const key=JSON.stringify([job.id,job.batch]), previous=selected.get(key);
    const remainsWithdrawn=previous?.withdrawn && !(job.reopened && job.timingEvidence && hasSource(job.sourceUrl));
    selected.set(key,remainsWithdrawn?{...job,withdrawn:true}:job);
  }
  return [...selected.values()];
}
