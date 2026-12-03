import type {Entry,Workspace} from '../contracts';
import {entries,value} from '../contracts';

export function evidenceAtVersion(work:Workspace|undefined,profile:Entry|undefined):Entry[]{
  if(!profile||!Array.isArray(profile.data.evidenceRefs))return [];
  const rows=entries(work,'evidence');
  return profile.data.evidenceRefs.flatMap(ref=>{
    if(!ref||typeof ref!=='object'||Array.isArray(ref))return [];
    const row=rows.find(e=>e.id===ref.id&&e.version===ref.version&&value(e,'careerId')===value(profile,'careerId')&&value(e,'directionId')===value(profile,'directionId'));
    return row?[row]:[];
  });
}

export function matchingGrant(grant:Entry|undefined,profile:Entry|undefined){
  return grant&&profile&&grant.data.profileId===profile.id&&grant.data.profileVersion===profile.version&&value(grant,'careerId')===value(profile,'careerId')&&value(grant,'directionId')===value(profile,'directionId')?grant:undefined;
}
export function authorizedMaterials(grant:Entry|undefined):Entry[]{
  const payload=grant?.data.evidence;
  if(!Array.isArray(payload))return [];
  return payload.flatMap(row=>row&&typeof row==='object'&&!Array.isArray(row)&&typeof row.id==='string'&&typeof row.title==='string'&&typeof row.version==='number'?[{id:row.id,version:row.version,data:{title:row.title,contribution:row.contribution??''}}]:[]);
}
