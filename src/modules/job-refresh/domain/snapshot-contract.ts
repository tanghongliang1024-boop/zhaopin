import { isSnapshotVersion } from '../../../contracts/job-snapshot-manifest';

export type Row = Record<string, unknown>;
export interface Catalogue {roles: Row[]; notices: Row[]}
export interface Snapshot {version: string; changes: unknown[]}

export function record(value: unknown): value is Row {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function nonempty(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function parseSnapshot(value: unknown): Snapshot {
  if (!record(value) || !isSnapshotVersion(value.version) || !Array.isArray(value.changes)) throw Error('Invalid update snapshot');
  return {version:value.version, changes:value.changes};
}

const textFields = new Set(('company code source title unit batch sourceLabel kind location education major ' +
  'requirements opens deadline time deadlineAt deadlineTime applyUrl verifiedAt sourceCompanyId published').split(' '));
const identityFields = ['company','source','code','unit','title','location','major','batch'];

function identity(row: Row) {
  if (typeof row.source !== 'string') throw Error('Missing source');
  const url = new URL(row.source);
  if (!['http:', 'https:'].includes(url.protocol)) throw Error('Invalid job URL');
  return JSON.stringify(url.hostname === 'www.iguopin.com' ? [row.company,row.source] :
    identityFields.map(field=>String(row[field] || '')));
}

function validField(name: string, value: unknown): boolean {
  if (name === 'count') return value === null || (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0);
  if (name === 'workProvinces') return value === null || (Array.isArray(value) && value.every(nonempty));
  if (name === 'sourceStatus') return value === 'closed' || value === 'open' || value === 'pending';
  if (!textFields.has(name)) return false;
  if (value === null) return true;
  if (typeof value !== 'string') return false;
  if (name === 'source' || (name === 'applyUrl' && value)) return ['https:', 'http:'].includes(new URL(value).protocol);
  return true;
}

// Deltas are cumulative against the original catalogue. Build both tables before exposing either.
export function prepareSnapshot(input: unknown, base: Catalogue): Catalogue {
  const snapshot = parseSnapshot(input);
  const employers = new Map(base.notices.map(row=>[row.company,row]));
  const roles = [...base.roles];
  const indices = new Map<string,number>();
  roles.forEach((row,index)=>{ if(row.source) indices.set(identity(row),index); });
  const used = new Set<string>();
  const changedByNotice = new Map<string,Row>();
  for (const change of snapshot.changes) {
    if (!record(change) || !Array.isArray(change.key) || !change.key.every(k=>typeof k === 'string') ||
        !record(change.data) || !Object.entries(change.data).every(([k,v])=>validField(k,v))) throw Error('Invalid job fields');
    const key = JSON.stringify(change.key);
    if (used.has(key)) throw Error('Duplicate job identity');
    used.add(key);
    const index = indices.get(key);
    const old = index === undefined ? undefined : roles[index];
    const row: Row = {...old,...change.data};
    const employer = employers.get(row.company);
    if (!employer || !nonempty(row.title) || identity(row) !== key) throw Error('Unmatched job identity');
    if (old && !row.legacyBookmarkKey) {
      const legacy = [old.company,old.unit,old.title,old.batch,old.code || '',old.location || '',old.major || ''];
      if (employer.regional) legacy.push(old.kind);
      row.legacyBookmarkKey = JSON.stringify(legacy);
    }
    if (index === undefined) roles.push(row); else roles[index] = row;
    changedByNotice.set(JSON.stringify([row.company,row.source]),row);
  }
  const notices = base.notices.map(notice=>{
    const job = notice.sourceIsPosition ? changedByNotice.get(JSON.stringify([notice.company,notice.url])) : undefined;
    if (!job) return notice;
    const updated = {...notice};
    for (const field of ['sourceStatus','deadlineAt','deadline','opens']) if (field in job) updated[field]=job[field];
    if ('time' in job) updated.deadlineTime=job.time;
    return updated;
  });
  return {roles, notices};
}
