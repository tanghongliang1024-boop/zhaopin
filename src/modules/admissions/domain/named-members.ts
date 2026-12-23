import {sha256} from '@noble/hashes/sha256';
import {bytesToHex} from '@noble/hashes/utils';
import reviewed from '../named-members.json';
import directory from '../named-member-majors.json';

type Major={code:string;name:string;level?:string};
const plans:Readonly<Record<string,readonly string[]>>=reviewed;
const expected:Readonly<Record<string,readonly string[]>>=directory;

// Reviewed transcriptions are tied to a complete, flat source row. Sorting keys
// makes the comparison independent of property order after site decompression.
// UTF-16LE preserves the exact JS string, including local punctuation.
export function planDigest(row:object):string{
  const s=JSON.stringify(Object.keys(row).sort().map(key=>[key,row[key as keyof typeof row]]));
  const bytes=new Uint8Array(s.length*2);
  for(let i=0;i<s.length;i++){
    const unit=s.charCodeAt(i);
    bytes[2*i]=unit&255;
    bytes[2*i+1]=unit>>>8;
  }
  return bytesToHex(sha256(bytes));
}

export function namedMembers(r:{id?:string},catalogue:ReadonlyMap<string,Major>):string[]{
  if(!r.id||!Object.hasOwn(plans,r.id))return [];
  const [digest,list]=plans[r.id]!;
  if(!list||digest!==planDigest(r))return [];
  const codes=list.split(' ');
  if(codes.length<2||new Set(codes).size!==codes.length)return [];
  return codes.every(code=>{
    const major=catalogue.get(code),ref=expected[code];
    return major&&ref&&major.name===ref[0]&&major.level===ref[1];
  })?codes:[];
}