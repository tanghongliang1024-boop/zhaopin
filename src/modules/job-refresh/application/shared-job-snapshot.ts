import { isManifestTime, parseManifest } from '../../../contracts/job-snapshot-manifest';
import { parseSnapshot, prepareSnapshot, record, type Catalogue, type Snapshot } from '../domain/snapshot-contract';

const rawRepository = 'https://raw.githubusercontent.com/tanghongliang1024-boop/zhaopin/';
export const manifestUrl = rawRepository + 'job-data/manifest.json';

export interface CachedRevision {snapshot:Snapshot; generatedAt:string|null}
export interface AcceptedPointer {version:string; generatedAt:string; snapshot:Snapshot|null}

// An embedded seed is the shared feed's starting point. An un-dated non-seed cache
// needs a matching pointer to establish its generation before a different one can replace it.
export async function checkFeed(read: (url:string)=>Promise<unknown>, fingerprint: string,
    current:CachedRevision, seedVersion:string, base: Catalogue):Promise<AcceptedPointer|null> {
  const manifest = parseManifest(await read(manifestUrl));
  if (manifest.baseFingerprint !== fingerprint) return null;
  const sameVersion = manifest.version === current.snapshot.version;
  if (current.generatedAt !== null) {
    if (Date.parse(manifest.generatedAt) <= Date.parse(current.generatedAt)) return null;
  } else if (!sameVersion && current.snapshot.version !== seedVersion) return null;
  const pointer = {version:manifest.version, generatedAt:manifest.generatedAt};
  if (sameVersion) return {...pointer,snapshot:null};
  const candidate = parseSnapshot(await read(rawRepository + manifest.snapshotCommit + '/updates-data.json'));
  if (candidate.version !== manifest.version) throw Error('Job snapshot version mismatch');
  prepareSnapshot(candidate,base);
  return {...pointer,snapshot:candidate};
}

// The original browser cache was scoped only by its seed version. Its single shipped
// baseline can be migrated after checking the digest of the actual catalogue.
const legacyBaseline = {
  seed: '618a70b0e6c926d8',
  fingerprint: 'a334e49120f3fc85030f26f9d9382ecf5f73bdb585a9aa84c45936272c4d59dd',
};
export function readCached(value: unknown, hash:string, seedVersion:string):CachedRevision|null {
  if (!record(value)) return null;
  if (value.baseFingerprint === hash) {
    const time=value.generatedAt;
    if (time !== undefined && !isManifestTime(time)) throw Error('Invalid cached generation');
    return {snapshot:parseSnapshot(value.snapshot),generatedAt:time ?? null};
  }
  if (!('baseFingerprint' in value) && hash === legacyBaseline.fingerprint && seedVersion === legacyBaseline.seed)
    return {snapshot:parseSnapshot(value),generatedAt:null};
  return null;
}
