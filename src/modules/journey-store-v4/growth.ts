import type {Data,Entry} from './index';
import type {Records} from './admissions';
import {RequestError} from './error';

type Ref={id:string;version:number};
const isRef=(r:unknown):r is Ref=>!!r&&typeof r==='object'&&'id'in r&&typeof r.id==='string'&&'version'in r&&Number.isSafeInteger(r.version);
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
  if(!profile||!Array.isArray(requested)||!Array.isArray(available)||!requested.every(isRef)||new Set(requested.map(r=>r.id)).size!==requested.length)
    throw new RequestError(400,'Select a saved profile version and its referenced evidence');
  const evidence=requested.map(r=>{
    const source=records.evidence?.find(e=>e.id===r.id&&e.version===r.version&&selects(e.data,d));
    if(!source||!available.some(row=>isRef(row)&&row.id===r.id&&row.version===r.version))throw new RequestError(400,'Evidence does not belong to this profile version');
    const item:Data={id:r.id,version:r.version,title:source.data.title,contribution:source.data.contribution};
    if(source.data.verificationMethod)item.verificationMethod=source.data.verificationMethod;
    return item;
  });
  return {id,version:1,data:{profileId:profile.id,profileVersion:profile.version,careerId:d.careerId,directionId:direction(d.directionId),evidenceRefs:requested,evidence,grantedAt:now}};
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

