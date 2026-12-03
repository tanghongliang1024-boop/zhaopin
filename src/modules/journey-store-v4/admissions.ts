import {RequestError} from './error';
import type {Entry} from './index';
export interface Statement {bind(...args:unknown[]):Statement; first<T>():Promise<T|null>;all<T>():Promise<{results:T[]}>;run():Promise<unknown>}
export interface DecisionsDB {prepare(sql:string):Statement;batch(statements:Statement[]):Promise<unknown>;}
export interface AdmissionPointer {generation:number;head:string|null;revision:number;}
export type Records=Record<string,Entry[]>;
export async function ownerKey(id:string) {return hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(id)));}
export function hex(input:ArrayBuffer){return Array.from(new Uint8Array(input),v=>v.toString(16).padStart(2,'0')).join('');}
export async function admissionRecords(db:DecisionsDB,owner:string,p:AdmissionPointer):Promise<Records>{
  if(!p.head)return {};
  const row=await db.prepare('SELECT records,block_count,revision FROM admission_workspaces WHERE owner_key=? AND generation=? AND command_id=?').bind(owner,p.generation,p.head).first<{records:string;block_count:number;revision:number}>();
  if(!row||row.revision!==p.revision)throw new Error('Admission revision unavailable');
  if(!row.block_count)return JSON.parse(row.records) as Records;
  const chunks:string[]=[];
  for(let start=0;start<row.block_count;start+=8){
    const batch=await db.prepare('SELECT ordinal,body FROM admission_blocks WHERE owner_key=? AND generation=? AND command_id=? AND ordinal>=? AND ordinal<? ORDER BY ordinal')
      .bind(owner,p.generation,p.head,start,start+8).all<{ordinal:number;body:string}>();
    for(const block of batch.results){if(block.ordinal!==chunks.length)throw Error('Incomplete admissions archive');chunks.push(block.body);}
  }
  if(chunks.length!==row.block_count)throw Error('Incomplete admissions archive');
  return JSON.parse(chunks.join('')) as Records;
}
export async function stageAdmission(db:DecisionsDB,owner:string,p:AdmissionPointer,id:string,fingerprint:string,records:Records){
  const json=JSON.stringify(records),chunks:string[]=[];
  let offset=0;
  while(offset<json.length){let end=Math.min(offset+24576,json.length);const last=json.charCodeAt(end-1);
    if(end<json.length&&last>=0xd800&&last<=0xdbff)end--;
    chunks.push(json.slice(offset,end));offset=end;
  }
  const count=chunks.length>1?chunks.length:0;
  await db.prepare('INSERT INTO admission_workspaces(owner_key,generation,command_id,revision,fingerprint,records,block_count) SELECT ?,?,?,?,?,?,? WHERE ? >= COALESCE((SELECT generation FROM admission_fences WHERE owner_key=?),0) ON CONFLICT DO NOTHING')
    .bind(owner,p.generation,id,p.revision+1,fingerprint,count?'':json,count,p.generation,owner).run();
  const check=await db.prepare('SELECT fingerprint,revision FROM admission_workspaces WHERE owner_key=? AND generation=? AND command_id=?')
    .bind(owner,p.generation,id).first<{fingerprint:string;revision:number}>();
  if(check?.fingerprint!==fingerprint||check.revision!==p.revision+1)throw new RequestError(409,'Admission request expired. Reload and submit a new command.');
  for(let start=0;start<count;start+=8)await db.batch(chunks.slice(start,start+8).map((body,i)=>
    db.prepare('INSERT INTO admission_blocks(owner_key,generation,command_id,ordinal,body) SELECT owner_key,generation,command_id,?,? FROM admission_workspaces WHERE owner_key=? AND generation=? AND command_id=? ON CONFLICT DO NOTHING').bind(start+i,body,owner,p.generation,id)));
  if(count){
    const saved=await db.prepare('SELECT count(*) AS n FROM admission_blocks WHERE owner_key=? AND generation=? AND command_id=?').bind(owner,p.generation,id).first<{n:number}>();
    if(saved?.n!==count)throw new Error('Admission archive incomplete');
  }
}
export async function purgeAdmissions(db:DecisionsDB,owner:string,generation:number){
  await db.batch([
    db.prepare('INSERT INTO admission_fences(owner_key,generation) VALUES (?,?) ON CONFLICT(owner_key) DO UPDATE SET generation=MAX(generation,excluded.generation)').bind(owner,generation),
    db.prepare('DELETE FROM admission_workspaces WHERE owner_key=? AND generation<?').bind(owner,generation)
  ]);
}
export async function discardOld(db:DecisionsDB,owner:string,p:AdmissionPointer){
  if(!p.head)return;
  await db.prepare('DELETE FROM admission_workspaces WHERE owner_key=? AND generation=? AND revision<=? AND command_id<>?').bind(owner,p.generation,p.revision,p.head).run();
}
