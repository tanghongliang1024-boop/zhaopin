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
