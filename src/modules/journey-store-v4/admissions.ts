import type {Entry} from './index';
export interface Statement {bind(...args:unknown[]):Statement; first<T>():Promise<T|null>;run():Promise<unknown>}
export interface DecisionsDB {prepare(sql:string):Statement;batch(statements:Statement[]):Promise<unknown>;}
export interface AdmissionPointer {generation:number;head:string|null;revision:number;}
export type Records=Record<string,Entry[]>;
export async function ownerKey(id:string) {return hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(id)));}
export function hex(input:ArrayBuffer){return Array.from(new Uint8Array(input),v=>v.toString(16).padStart(2,'0')).join('');}
export async function admissionRecords(db:DecisionsDB,owner:string,p:AdmissionPointer):Promise<Records>{
  if(!p.head)return {};
  const row=await db.prepare('SELECT records FROM admission_workspaces WHERE owner_key=? AND generation=? AND command_id=?').bind(owner,p.generation,p.head).first<{records:string}>();
  if(!row)throw new Error('Admission revision unavailable');
  return JSON.parse(row.records) as Records;
}
export async function stageAdmission(db:DecisionsDB,owner:string,p:AdmissionPointer,id:string,fingerprint:string,records:Records){
  await db.prepare('INSERT INTO admission_workspaces(owner_key,generation,command_id,revision,fingerprint,records) SELECT ?,?,?,?,?,? WHERE ? >= COALESCE((SELECT generation FROM admission_fences WHERE owner_key=?),0) ON CONFLICT DO NOTHING')
    .bind(owner,p.generation,id,p.revision+1,fingerprint,JSON.stringify(records),p.generation,owner).run();
  const check=await db.prepare('SELECT fingerprint FROM admission_workspaces WHERE owner_key=? AND generation=? AND command_id=?')
    .bind(owner,p.generation,id).first<{fingerprint:string}>();
  if(check?.fingerprint!==fingerprint)throw new Error('Admission request expired or command reused');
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

