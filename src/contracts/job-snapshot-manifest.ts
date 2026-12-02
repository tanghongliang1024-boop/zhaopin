export interface JobSnapshotManifest {
  schemaVersion: 1;
  version: string;
  baseFingerprint: string;
  snapshotCommit: string;
  generatedAt: string;
  lastSuccessSlot?: string;
  lastRun: {status:'collected'; runId:string; startedAt:string; finishedAt:string; requests:number; errors:string[]};
}

function object(value:unknown):value is Record<string,unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function hex(value:unknown,length:number):value is string {
  return typeof value === 'string' && value.length === length && /^[0-9a-f]+$/.test(value);
}
export function isManifestTime(value:unknown):value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(value)
      || !Number.isFinite(Date.parse(value))) return false;
  const day = value.slice(0,10);
  return new Date(day + 'T00:00:00Z').toISOString().slice(0,10) === day;
}
export function isSnapshotVersion(value:unknown):value is string {
  return hex(value,16);
}

export function parseManifest(value:unknown):JobSnapshotManifest {
  if (!object(value) || value.schemaVersion !== 1 || !isSnapshotVersion(value.version) ||
      !hex(value.baseFingerprint,64) || !hex(value.snapshotCommit,40) || !isManifestTime(value.generatedAt))
    throw Error('Invalid job manifest');
  const slot = value.lastSuccessSlot;
  if (slot !== undefined && (!isManifestTime(slot) || !slot.endsWith('T00:20:00+08:00'))) throw Error('Invalid successful slot');
  const run = value.lastRun;
  if (!object(run) || run.status !== 'collected' || typeof run.runId !== 'string' || !run.runId.trim() ||
      !isManifestTime(run.startedAt) || !isManifestTime(run.finishedAt) || Date.parse(run.finishedAt) < Date.parse(run.startedAt) ||
      typeof run.requests !== 'number' || !Number.isSafeInteger(run.requests) || run.requests < 0 || run.requests > 60 ||
      !Array.isArray(run.errors) || run.errors.length !== 0) throw Error('Invalid job collection receipt');
  return {
    schemaVersion:1, version:value.version, baseFingerprint:value.baseFingerprint,
    snapshotCommit:value.snapshotCommit, generatedAt:value.generatedAt, ...(slot ? {lastSuccessSlot:slot} : {}),
    lastRun:{status:'collected',runId:run.runId,startedAt:run.startedAt,finishedAt:run.finishedAt,requests:run.requests,errors:[]}
  };
}
