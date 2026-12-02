import { parseManifest } from '../../../contracts/job-snapshot-manifest';
import { parseSnapshot, prepareSnapshot, record, type Catalogue } from '../domain/snapshot-contract';

const rawRepository = 'https://raw.githubusercontent.com/tanghongliang1024-boop/zhaopin/';
export const manifestUrl = rawRepository + 'job-data/manifest.json';

export async function checkFeed(read: (url:string)=>Promise<unknown>, fingerprint: string,
    displayedVersion: string, base: Catalogue) {
  const manifest = parseManifest(await read(manifestUrl));
  if (manifest.baseFingerprint !== fingerprint || manifest.version === displayedVersion) return null;
  const candidate = parseSnapshot(await read(rawRepository + manifest.snapshotCommit + '/updates-data.json'));
  if (candidate.version !== manifest.version) throw Error('Job snapshot version mismatch');
  prepareSnapshot(candidate,base);
  return candidate;
}

// The original browser cache was scoped only by its seed version. Its single shipped
// baseline can be migrated after checking the digest of the actual catalogue.
const legacyBaseline = {
  seed: '618a70b0e6c926d8',
  fingerprint: 'a334e49120f3fc85030f26f9d9382ecf5f73bdb585a9aa84c45936272c4d59dd',
};
export function readCached(value: unknown, hash:string, seedVersion:string) {
  if (!record(value)) return null;
  if (value.baseFingerprint === hash) return parseSnapshot(value.snapshot);
  if (!('baseFingerprint' in value) && hash === legacyBaseline.fingerprint && seedVersion === legacyBaseline.seed)
    return parseSnapshot(value);
  return null;
}
