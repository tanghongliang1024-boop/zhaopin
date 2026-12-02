export interface Receipt {
  schemaVersion:number;runId:string;status:string;startedAt:string;finishedAt:string|null;
  requests:number;errors:string[];snapshotSaved?:boolean;stateSaved?:boolean;afterVersion?:string|null;
  [key:string]:unknown;
}
export type {JobSnapshotManifest as Manifest} from '../../../contracts/job-snapshot-manifest.ts';
import type {JobSnapshotManifest as Manifest} from '../../../contracts/job-snapshot-manifest.ts';
export interface Publication {status:'verified';slot:string;snapshotCommit:string;version:string;verifiedAt:string}
export interface Collection {receipt:Receipt;snapshot:string;state:string}
export interface LoadedState {baseFingerprint:string;manifest:Manifest|null;publication:Publication|null}
