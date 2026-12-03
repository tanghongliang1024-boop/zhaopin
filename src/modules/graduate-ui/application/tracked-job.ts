import {currentVersions,type Job} from '../../graduation';

export function trackedJob(identity:{jobId:string;batch:string},records:readonly Job[],at:Date):Job|undefined {
  const matching=records.filter(job=>job.id===identity.jobId&&job.batch===identity.batch);
  return currentVersions(matching,at.getTime())[0];
}
