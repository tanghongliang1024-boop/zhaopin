import { describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { fingerprint, fetchJson } from '../../src/modules/job-refresh/adapters/public-job-feed';
import { checkFeed, readCached } from '../../src/modules/job-refresh/application/shared-job-snapshot';
import { prepareSnapshot } from '../../src/modules/job-refresh/domain/snapshot-contract';

const base = {roles: [{company:'A',title:'QA',source:'https://www.iguopin.com/job/detail?id=101',unit:'A'}],
  notices:[{company:'A',url:'https://www.iguopin.com/job/detail?id=101',sourceIsPosition:true}]};
const version='1234567890abcdef', commit='a'.repeat(40);
const digest=createHash('sha256').update(JSON.stringify(base)).digest('hex');
const manifest={schemaVersion:1, version, snapshotCommit:commit, baseFingerprint:digest,
  generatedAt:'2026-12-02T18:00:00Z', lastRun:{status:'collected',runId:'test-run',
    startedAt:'2026-12-03T00:20:00+08:00', finishedAt:'2026-12-03T00:20:03+08:00',requests:2,errors:[]}};
const snapshot={version,changes:[{key:['A',base.roles[0]!.source],data:{sourceStatus:'closed'}}]};
const origin='https://raw.githubusercontent.com/tanghongliang1024-boop/zhaopin/';
const seed={snapshot:{version:'0'.repeat(16),changes:[]},generatedAt:null};

describe('shared job feed',()=>{
  it('reads the immutable commit after matching the unmodified catalogue fingerprint',async()=>{
    const hash=fingerprint(base,crypto.subtle);
    const source=vi.fn().mockResolvedValueOnce(manifest).mockResolvedValueOnce(snapshot);
    expect(await hash).toBe(digest);
    expect(await checkFeed(source,await hash,seed,seed.snapshot.version,base)).toEqual({version,generatedAt:manifest.generatedAt,snapshot});
    expect(source.mock.calls.map(c=>c[0])).toEqual([origin+'job-data/manifest.json',origin+commit+'/updates-data.json']);
    expect(base.roles[0]).not.toHaveProperty('sourceStatus');
  });
  it.each([
    {schemaVersion:2},{version:27},{baseFingerprint:'not-a-hash'},{snapshotCommit:'../../private'},
    {generatedAt:'yesterday'},{lastSuccessSlot:42},{lastSuccessSlot:'2026-12-03T00:21:00+08:00'},
    {lastSuccessSlot:'2026-02-31T00:20:00+08:00'},{lastRun:null},{lastRun:{...manifest.lastRun,status:'failed'}},
    {lastRun:{...manifest.lastRun,requests:61}},
    {lastRun:{...manifest.lastRun,requests:-1}},{lastRun:{...manifest.lastRun,errors:['bad page']}},
  ])('rejects malformed manifests before downloading a snapshot (%j)',async override=>{
    const read=vi.fn().mockResolvedValue({...manifest,...override});
    await expect(checkFeed(read,digest,seed,seed.snapshot.version,base)).rejects.toThrow();
    expect(read).toHaveBeenCalledTimes(1);
  });
  it('makes no payload request for an incompatible baseline or an already displayed version',async()=>{
    for(const [hash,current] of [['c'.repeat(64),seed],[digest,{snapshot,generatedAt:manifest.generatedAt}]] as const){
      const read=vi.fn().mockResolvedValue(manifest);
      expect(await checkFeed(read,hash,current,seed.snapshot.version,base)).toBeNull();expect(read).toHaveBeenCalledTimes(1);
    }
  });
  it('rejects a payload with a different version',async()=>{
    const read=vi.fn().mockResolvedValueOnce(manifest).mockResolvedValueOnce({...snapshot,version:'f'.repeat(16)});
    await expect(checkFeed(read,digest,seed,seed.snapshot.version,base)).rejects.toThrow();
  });
  it('rejects the whole snapshot if a later row belongs to an unknown employer',()=>{
    const alien={key:['B','https://www.iguopin.com/job/detail?id=200'],data:{
      company:'B',title:'Electrical',source:'https://www.iguopin.com/job/detail?id=200'}};
    expect(()=>prepareSnapshot({...snapshot,changes:[...snapshot.changes,alien]},base)).toThrow();
    expect(base.roles[0]).not.toHaveProperty('sourceStatus');expect(base.notices[0]).not.toHaveProperty('sourceStatus');
  });
  it('rejects changed identities, duplicate entries and unsafe URLs',()=>{
    for(const changes of [[...snapshot.changes,...snapshot.changes],
      [{...snapshot.changes[0]!,data:{company:'A',source:base.roles[0]!.source+'9',title:'Changed'}}],
      [{...snapshot.changes[0]!,data:{applyUrl:'javascript:alert(1)'}}]]){
      expect(()=>prepareSnapshot({version,changes},base)).toThrow();
    }
  });
  it('isolates a cached payload by catalogue fingerprint',()=>{
    const entry={baseFingerprint:digest,snapshot};
    expect(readCached(entry,digest,'other-seed')).toEqual({snapshot,generatedAt:null});
    expect(readCached(entry,'d'.repeat(64),'other-seed')).toBeNull();
  });
  it('restores the pre-migration raw cache only on its shipped baseline and seed',()=>{
    const oldBase='a334e49120f3fc85030f26f9d9382ecf5f73bdb585a9aa84c45936272c4d59dd';
    expect(readCached(snapshot,oldBase,'618a70b0e6c926d8')).toEqual({snapshot,generatedAt:null});
    expect(readCached(snapshot,'f'.repeat(64),'618a70b0e6c926d8')).toBeNull();
    expect(readCached(snapshot,oldBase,'abcdef1234567890')).toBeNull();
  });
  it('requires a matching pointer to date an un-stamped non-seed cache, rejecting equal-time conflicting versions',async()=>{
    const old={snapshot:{version:'a'.repeat(16),changes:[]},generatedAt:null};
    const read=vi.fn().mockResolvedValueOnce(manifest).mockResolvedValueOnce({...manifest,version:old.snapshot.version})
      .mockResolvedValueOnce(manifest);
    expect(await checkFeed(read,digest,old,seed.snapshot.version,base)).toBeNull();
    expect(await checkFeed(read,digest,old,seed.snapshot.version,base)).toEqual({
      version:old.snapshot.version,generatedAt:manifest.generatedAt,snapshot:null});
    expect(await checkFeed(read,digest,{...old,generatedAt:manifest.generatedAt},seed.snapshot.version,base)).toBeNull();
    expect(read).toHaveBeenCalledTimes(3);
  });
  it('returns a bounded fetch rejection if a remote request hangs',async()=>{
    vi.useFakeTimers();
    try {
      const fetcher=vi.fn<typeof fetch>((_,init)=>new Promise((_,reject)=>
        init?.signal?.addEventListener('abort',()=>reject(new Error('aborted')))));
      const result=expect(fetchJson('https://example.test/manifest',fetcher)).rejects.toThrow('aborted');
      await vi.advanceTimersByTimeAsync(30000);await result;
    } finally {vi.useRealTimers();}
  });
});
