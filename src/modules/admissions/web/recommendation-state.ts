import {sha256} from '@noble/hashes/sha256';
import {bytesToHex} from '@noble/hashes/utils';
import {cleanSelection,type Mode,type Criteria} from '../domain/plan-filters.ts';

export const sortChoices=['组线从高到低','组线从低到高','位次最接近','招生人数从低到高','招生人数从高到低','优先去年同位次可录取','院校名称'];
export const bands=['冲','稳','保','全部','高风险','待核'];
export type Filters={
  mode?:Mode;scope?:Mode;schoolQuery?:string;majorQuery?:string;criteria?:Criteria;
  compare?:boolean;band?:string;sort?:string;limit?:number;anchor?:string;returnTo?:string;feedback?:string;
};
export const entryKey=(m:Mode)=>m==='院校'?'schoolQuery':'majorQuery';
export const scopeOf=(f:Filters)=>f.scope||f.mode||'院校';
export const queryOf=(f:Filters)=>f[entryKey(scopeOf(f))]||'';

// Synchronous even in offline previews without SubtleCrypto. Never used for authorization.
export const filterScope=(target:string)=>bytesToHex(sha256(target));

// Navigation may restore committed selections only. Never revive a save acknowledgement.
export function restoreFilters(value:unknown){
  const next:Filters={};
  if(!value||typeof value!=='object'||Array.isArray(value))return next;
  const fields=value as Record<string,unknown>;
  for(const key of ['mode','scope'] as const){
    const v=fields[key];if(v==='专业'||v==='院校')next[key]=v;
  }
  for(const key of ['schoolQuery','majorQuery','anchor'] as const){
    const v=fields[key];if(typeof v==='string'&&v.length<=500)next[key]=v;
  }
  if(typeof fields.compare==='boolean')next.compare=fields.compare;
  if(typeof fields.band==='string'&&bands.includes(fields.band))next.band=fields.band;
  if(typeof fields.sort==='string'&&sortChoices.includes(fields.sort))next.sort=fields.sort;
  const criteria=cleanSelection(fields.criteria);
  if(Object.keys(criteria).length)next.criteria=criteria;
  const n=fields.limit;
  if(typeof n==='number'&&Number.isSafeInteger(n)&&n>=6&&n<=10000)next.limit=n;
  return next;
}
