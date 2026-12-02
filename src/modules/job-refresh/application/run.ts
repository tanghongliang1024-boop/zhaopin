import {dailySlot,isCollected,shouldCollect} from '../domain/schedule.ts';
import type {Collection,LoadedState,Manifest,Receipt} from '../domain/types.ts';

export interface RefreshPorts {
  now():string;newRunId():string;load():Promise<LoadedState>;collect():Promise<Collection>;
  saveReceipt(receipt:Receipt):Promise<void>;
  saveFailure(collection:Collection):Promise<void>;
  publish(collection:Collection,slot:string):Promise<Manifest>;
  verify(manifest:Manifest,collection:Collection):Promise<void>;
  markVerified(manifest:Manifest,slot:string):Promise<void>;
}
export interface Outcome {status:'verified'|'skipped'|'failed';slot:string;receipt:Receipt;manifest?:Manifest}
export async function runScheduledRefresh(ports:RefreshPorts):Promise<Outcome> {
  const started=ports.now(),slot=dailySlot(started),loaded=await ports.load();
  if(!shouldCollect({...loaded,now:started})){
    const receipt:Receipt={schemaVersion:1,runId:ports.newRunId(),status:'skipped',startedAt:started,finishedAt:ports.now(),requests:0,errors:[],reason:'This window already has a verified immutable snapshot'};
    await ports.saveReceipt(receipt);
    return {status:'skipped',slot,receipt};
  }
  const collection=await ports.collect();
  if(!isCollected(collection.receipt)){
    const receipt={...collection.receipt,status:'failed'};
    await ports.saveFailure({...collection,receipt});
    return {status:'failed',slot,receipt};
  }
  const manifest=await ports.publish(collection,slot);
  await ports.verify(manifest,collection);
  await ports.markVerified(manifest,slot);
  return {status:'verified',slot,receipt:collection.receipt,manifest:{...manifest,lastSuccessSlot:slot}};
}
