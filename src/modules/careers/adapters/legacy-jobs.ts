import { publicJobKey } from '../../../contracts/growth.ts';
import type { CareerId, PublicJob } from '../../../contracts/growth.ts';

const string = (value: unknown) => typeof value === 'string' ? value.trim() : '';
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
function publicUrl(value: unknown): string {
  try { const u = new URL(string(value)); return ['http:', 'https:'].includes(u.protocol) && !u.username && !u.password ? u.href : ''; }
  catch { return ''; }
}
function careersFor(title: string): CareerId[] {
  if (/销售|商务|客户经理|项目经理|产品经理/.test(title)) return [];
  const ids: CareerId[] = [];
  if (/软件(?:开发|研发|设计)|(?:前端|后端|全栈|嵌入式)(?:软件)?(?:开发|工程师)|(?:Java|Python|C\+\+|Android|iOS|Web)[\s/]*(?:软件)?(?:开发|工程师)|程序员/i.test(title)) ids.push('software-development');
  if (/软件测试|测试开发/.test(title)) ids.push('software-testing');
  if (/电气.*自动化|自动化.*电气|电气控制|自动化控制|PLC\s*(?:编程|控制|工程师|开发)/i.test(title)) ids.push('electrical-automation');
  return ids;
}
function identity(row: Record<string, unknown>, source: string): string {
  const parsed = new URL(source);
  const gp = ['www.iguopin.com', 'iguopin.com'].includes(parsed.hostname) && parsed.pathname.replace(/\/$/, '') === '/job/detail' ? parsed.searchParams.get('id') : null;
  if (gp && /^\d+$/.test(gp)) return 'gp-' + gp;
  const explicit = string(row.job_id) || string(row.jobId) || string(row.legacyId);
  if (explicit) return explicit;
  const code = typeof row.code === 'number' ? String(row.code) : string(row.code);
  // A notice URL alone may contain many jobs. Never generate identity from mutable title/location.
  if (!code) return '';
  return 'src-' + encodeURIComponent(JSON.stringify([source, code]));
}
function timing(row: Record<string, unknown>): NonNullable<PublicJob['timing']> {
  const result: { deadlineAt?: string; deadlineTime?: string; opens?: string; sourceStatus?: string; closed?: boolean; archived?: boolean; timingNote?: string; sourceIsDirectory?: boolean } = {};
  for (const key of ['deadlineAt', 'opens', 'sourceStatus', 'timingNote'] as const) if (string(row[key])) result[key] = string(row[key]);
  const time = string(row.deadlineTime) || string(row.time); if (time) result.deadlineTime = time;
  for (const key of ['closed', 'archived', 'sourceIsDirectory'] as const) if (typeof row[key] === 'boolean') result[key] = row[key];
  return result;
}
function legacyHref(data: Record<string, unknown>, row: Record<string, unknown>, id: string, source: string): string | undefined {
  const api = data.JobCompare;
  if (!record(api) || typeof api.resolve !== 'function') return undefined;
  const oldId = id.startsWith('gp-') ? id : string(row.legacyId);
  if (!oldId) return undefined;
  try {
    const resolved: unknown = api.resolve(oldId);
    if (!record(resolved) || string(resolved.batch) !== string(row.batch) || publicUrl(resolved.source || resolved.url) !== source) return undefined;
    return '#job?id=' + encodeURIComponent(oldId);
  } catch { return undefined; }
}

// FNV-1a identifies the contents displayed by this adapter. It does not authenticate
// the employer, supply a verification date, or change the stable position ID.
function localRevision(job: PublicJob, batch: string): string {
  const value = JSON.stringify([job.id, batch, job.sourceUrl, job.company, job.title, job.location,
    job.major, job.education, job.requirements, job.publishedAt, job.deadline, job.timing]);
  let hash = 0xcbf29ce484222325n;
  for (const byte of new TextEncoder().encode(value)) {
    hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * 0x100000001b3n);
  }
  return 'local-v1-' + hash.toString(16).padStart(16, '0');
}

/** Reads only public data passed by bootstrap. It never accesses storage, auth, or the network. */
export function readPublicJobs(data: Record<string, unknown>): PublicJob[] {
  const rows: Record<string, unknown>[] = [];
  if (Array.isArray(data.POSITIONS)) rows.push(...data.POSITIONS.filter(record));
  for (const name of ['JOBS', 'ENTRIES']) if (Array.isArray(data[name])) rows.push(...data[name].filter(record).filter(row => row.isPosition === true));
  const jobs = new Map<string, PublicJob>();
  for (const row of rows) {
    if (row.sourceIsDirectory === true) continue;
    const sourceUrl = publicUrl(row.source || row.sourceUrl || row.url);
    const title = string(row.title), careerIds = careersFor(title);
    if (!sourceUrl || !title || !careerIds.length) continue;
    const id = identity(row, sourceUrl); if (!id) continue;
    const batch = string(row.batch);
    const key = publicJobKey(id, batch);
    if (jobs.has(key)) continue;
    const href = legacyHref(data, row, id, sourceUrl);
    const verifiedAt = string(row.verifiedAt);
    const version = string(row.version) || string(row.sourceVersion);
    const job: PublicJob = { id, ...(batch ? {batch} : {}), title, company: string(row.unit) || string(row.company), location: string(row.location), major: string(row.major),
      education: string(row.education), requirements: string(row.requirements), deadline: string(row.deadline), sourceUrl,
      publishedAt: string(row.published) || string(row.publishedAt), careerIds, timing: timing(row),
      ...(href ? {legacyHref: href} : {}), ...(verifiedAt ? {verifiedAt} : {}),
    };
    job.version = version || localRevision(job, string(row.batch));
    if (!version) job.localRevision = true;
    jobs.set(key, job);
  }
  return [...jobs.values()];
}
