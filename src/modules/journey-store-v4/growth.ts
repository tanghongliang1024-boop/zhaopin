import type {Data,Entry} from './index';
import type {Records} from './admissions';
import {RequestError} from './error';

type Ref={id:string;version:number};
const record=(r:unknown):r is Data=>!!r&&typeof r==='object'&&!Array.isArray(r);
const isRef=(r:unknown):r is Ref&Data=>record(r)&&typeof r.id==='string'&&Number.isSafeInteger(r.version);
const asRef=({id,version}:Ref):Ref=>({id,version});
const selectedMaterial=(ref:Ref,data:Data)=>({...asRef(ref),title:data.title,contribution:data.contribution});

// Older workspaces may contain unselected free text, including inside a ref.
// Project at the signed service boundary on reads, command replay and writes.
function minimumCopy(data:Data,application:boolean):Data {
  const fields=['profileId','profileVersion','careerId','directionId','grantedAt'];
  if(application)fields.push('grantId');
  const metadata=Object.fromEntries(fields.filter(k=>typeof data[k]==='string'||typeof data[k]==='number').map(k=>[k,data[k]]));
  const evidenceRefs=Array.isArray(data.evidenceRefs)?data.evidenceRefs.filter(isRef).map(asRef):[];
  const evidence=Array.isArray(data.evidence)?data.evidence.flatMap((row:unknown)=>{
    if(!record(row)||!isRef(row)||typeof row.title!=='string'||typeof row.contribution!=='string')return [];
    return evidenceRefs.some(ref=>ref.id===row.id&&ref.version===row.version)?[selectedMaterial(row,row)]:[];
  }):[];
  return {...metadata,evidenceRefs,evidence};
}
export function limitGrowthCopies(records:Records):Records {
  for(const row of records.jobGrowth??[])row.data=minimumCopy(row.data,false);
  for(const row of records.application??[]){
    const source=row.data.growthSource;
    if(record(source))row.data.growthSource=minimumCopy(source,true);
    else delete row.data.growthSource;
  }
  return records;
}
const direction=(v:unknown)=>v??'';
const selects=(a:Data,b:Data)=>a.careerId===b.careerId&&direction(a.directionId)===direction(b.directionId);
export function revokeGrowth(records:Records){
  delete records.jobGrowth;
  for(const app of records.application??[]){
    delete app.data.growthSource;delete app.data.profileId;delete app.data.profileVersion;
  }
}
export function createGrowthGrant(records:Records,d:Data,id:string,now:string):Entry {
  const profile=records.profile?.find(r=>r.id===d.profileId&&r.version===d.profileVersion&&selects(r.data,d));
  const requested=d.evidenceRefs??[],available=profile?.data.evidenceRefs??[];
  if(!profile||!Array.isArray(requested)||!Array.isArray(available)||!requested.every(isRef)||requested.some(ref=>Object.keys(ref).length!==2)||new Set(requested.map(r=>r.id)).size!==requested.length)
    throw new RequestError(400,'Select a saved profile version and its referenced evidence');
  const evidence=requested.map(r=>{
    const source=records.evidence?.find(e=>e.id===r.id&&e.version===r.version&&selects(e.data,d));
    if(!source||!available.some(row=>isRef(row)&&row.id===r.id&&row.version===r.version))throw new RequestError(400,'Evidence does not belong to this profile version');
    return selectedMaterial(r,source.data);
  });
  return {id,version:1,data:{profileId:profile.id,profileVersion:profile.version,careerId:d.careerId,directionId:direction(d.directionId),evidenceRefs:requested.map(asRef),evidence,grantedAt:now}};
}
export function attachGrowth(records:Records,entry:Entry,previous?:Entry){
  const d=entry.data;
  const grant=records.jobGrowth?.[0];
  if(d.profileVersion!==undefined||d.profileId!==undefined){
    if(!grant||!selects(grant.data,d)||grant.data.profileId!==d.profileId||grant.data.profileVersion!==d.profileVersion)
      throw new RequestError(403,'A matching growth profile grant is required');
    d.growthSource={grantId:grant.id,...grant.data};
  }else if(grant&&previous?.data.growthSource&&selects(grant.data,d)){
    d.growthSource=previous.data.growthSource;d.profileId=previous.data.profileId;d.profileVersion=previous.data.profileVersion;
  }
}
