import {describe,expect,it} from 'vitest';
import {dailySlot,shouldCollect,validateManifest} from '../../src/modules/job-refresh/domain/schedule.ts';
import {runScheduledRefresh,type RefreshPorts} from '../../src/modules/job-refresh/application/run.ts';
import type {Collection,Manifest,Publication} from '../../src/modules/job-refresh/domain/types.ts';
import {mergeBackoff} from '../../src/modules/job-refresh/domain/backoff.ts';

const fingerprint='a'.repeat(64), commit='b'.repeat(40), version='c'.repeat(16);
const now='2026-12-02T16:50:00.000Z', slot='2026-12-03T00:20:00+08:00';
const receipt={schemaVersion:1,runId:'synthetic-1',status:'collected',startedAt:'2026-12-03T00:20:00+08:00',finishedAt:'2026-12-03T00:21:00+08:00',requests:2,errors:[],snapshotSaved:true,stateSaved:true,afterVersion:version};
const manifest:Manifest={schemaVersion:1,version,baseFingerprint:fingerprint,snapshotCommit:commit,generatedAt:now,lastSuccessSlot:slot,lastRun:{status:'collected',runId:receipt.runId,startedAt:receipt.startedAt,finishedAt:receipt.finishedAt,requests:2,errors:[]}};
const proof:Publication={status:'verified',slot,snapshotCommit:commit,version,verifiedAt:now};

describe('daily recruitment collection window',()=>{
  it('uses Beijing 00:20, including the preceding window before the boundary',()=>{
    expect(dailySlot('2026-12-02T16:19:59.999Z')).toBe('2026-12-02T00:20:00+08:00');
    expect(dailySlot('2026-12-02T16:20:00.000Z')).toBe(slot);
    expect(dailySlot(now)).toBe(slot);
    expect(dailySlot('2027-01-01T16:20:00.000Z')).toBe('2027-01-02T00:20:00+08:00');
    expect(()=>dailySlot('invalid')).toThrow();
  });
  it('skips only a matching independently verified window',()=>{
    expect(shouldCollect({now,baseFingerprint:fingerprint,manifest,publication:proof})).toBe(false);
    expect(shouldCollect({now,baseFingerprint:fingerprint,manifest,publication:null})).toBe(true);
    expect(shouldCollect({now,baseFingerprint:fingerprint,manifest,publication:{...proof,snapshotCommit:'d'.repeat(40)}})).toBe(true);
    expect(shouldCollect({now:'2026-12-03T16:20:00Z',baseFingerprint:fingerprint,manifest,publication:proof})).toBe(true);
    expect(shouldCollect({now,baseFingerprint:fingerprint,manifest:null,publication:null})).toBe(true);
  });
  it('fails rather than applying patches from a different base',()=>{
    expect(()=>shouldCollect({now,baseFingerprint:'e'.repeat(64),manifest,publication:proof})).toThrow(/baseline/i);
    expect(()=>validateManifest({...manifest,lastRun:{...manifest.lastRun,errors:['source failed']}})).toThrow();
    expect(()=>validateManifest({...manifest,snapshotCommit:'main'})).toThrow();
    expect(()=>validateManifest({...manifest,version:1234567890123456})).toThrow();
  });
});

describe('failed collection cooldown preservation',()=>{
  it('only extends valid host cooldowns and retains the previous business cursor',()=>{
    const previous={sources:{guopin:{page:2}},backoff:{'gp-api.iguopin.com':1000}};
    expect(mergeBackoff(previous,{sources:{guopin:{page:99}},backoff:{'gp-api.iguopin.com':900,'zp.hbjttz.com':2000}}))
      .toEqual({sources:{guopin:{page:2}},backoff:{'gp-api.iguopin.com':1000,'zp.hbjttz.com':2000}});
    expect(previous).toEqual({sources:{guopin:{page:2}},backoff:{'gp-api.iguopin.com':1000}});
    expect(mergeBackoff(previous,{backoff:{'gp-api.iguopin.com':3000}})).toEqual({...previous,backoff:{'gp-api.iguopin.com':3000}});
    expect(()=>mergeBackoff(previous,{backoff:{'https://gp-api.iguopin.com/':3000}})).toThrow();
    expect(()=>mergeBackoff(previous,{backoff:{'gp-api.iguopin.com':'3000'}})).toThrow();
  });
});

function harness(existing:Manifest|null=null,publication:Publication|null=null){
  const calls:string[]=[];
  const collected:Collection={receipt:{...receipt},snapshot:JSON.stringify({version,changes:[]}),state:'{"sources":{}}'};
  const ports:RefreshPorts={
    now:()=>now,newRunId:()=> 'heartbeat-1',
    load:async()=>({baseFingerprint:fingerprint,manifest:existing,publication}),
    collect:async()=>{calls.push('collect');return collected;},
    saveReceipt:async(r)=>{calls.push('receipt:'+r.status);},
    saveFailure:async(c)=>{calls.push('failed:'+c.receipt.status);},
    publish:async()=>{calls.push('publish');return {...manifest,lastSuccessSlot:undefined} as unknown as Manifest;},
    verify:async()=>{calls.push('verify');},
    markVerified:async()=>{calls.push('markVerified');},
  };
  return {calls,ports,collected};
}

describe('scheduled refresh use case',()=>{
  it('makes zero collector calls for the successful window and persists a skipped heartbeat',async()=>{
    const {ports,calls}=harness(manifest,proof);
    expect((await runScheduledRefresh(ports)).status).toBe('skipped');
    expect(calls).toEqual(['receipt:skipped']);
  });
  it('publishes and reads immutable data before recording success',async()=>{
    const {ports,calls}=harness();
    const outcome=await runScheduledRefresh(ports);
    expect(outcome.status).toBe('verified');
    expect(outcome.manifest?.lastSuccessSlot).toBe(slot);
    expect(calls).toEqual(['collect','publish','verify','markVerified']);
  });
  it('source failure keeps the old publication and never records window success',async()=>{
    const {ports,calls,collected}=harness();
    collected.receipt={...receipt,status:'failed',errors:['Synthetic source timeout']};
    expect((await runScheduledRefresh(ports)).status).toBe('failed');
    expect(calls).toEqual(['collect','failed:failed']);
  });
  it('readback failure cannot mark a window verified',async()=>{
    const {ports,calls}=harness();
    ports.verify=async()=>{calls.push('verify');throw new Error('Synthetic immutable readback mismatch');};
    await expect(runScheduledRefresh(ports)).rejects.toThrow(/readback/);
    expect(calls).toEqual(['collect','publish','verify']);
  });
});
