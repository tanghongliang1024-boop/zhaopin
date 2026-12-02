import type {LoadedState,Manifest,Receipt} from './types.ts';
import {parseManifest} from '../../../contracts/job-snapshot-manifest.ts';
export {parseManifest as validateManifest} from '../../../contracts/job-snapshot-manifest.ts';

const DAY=86_400_000, OFFSET=8*3_600_000, UTC_BOUNDARY=(16*60+20)*60_000;
export function instant(value:unknown):number {
  if(typeof value!=='string'||!/(?:Z|[+-]\d{2}:\d{2})$/.test(value)||!Number.isFinite(Date.parse(value)))throw new Error('Expected an ISO timestamp with timezone');
  return Date.parse(value);
}
export function dailySlot(now:string):string {
  const start=Math.floor((instant(now)-UTC_BOUNDARY)/DAY)*DAY+UTC_BOUNDARY;
  return new Date(start+OFFSET).toISOString().slice(0,10)+'T00:20:00+08:00';
}
export function shouldCollect(input:LoadedState & {now:string}):boolean {
  if(!/^[a-f0-9]{64}$/.test(input.baseFingerprint))throw new Error('Invalid baseline fingerprint');
  if(!input.manifest)return true;
  const manifest:Manifest=parseManifest(input.manifest);
  if(manifest.baseFingerprint!==input.baseFingerprint)throw new Error('Job data baseline mismatch; explicit reconciliation required');
  const p=input.publication, slot=dailySlot(input.now);
  return !(manifest.lastSuccessSlot===slot&&p?.status==='verified'&&p.slot===slot&&p.snapshotCommit===manifest.snapshotCommit&&p.version===manifest.version);
}
export function isCollected(receipt:Receipt):boolean {
  return receipt.status==='collected'&&receipt.errors.length===0&&receipt.snapshotSaved===true&&receipt.stateSaved===true;
}
