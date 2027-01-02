// dist contains the maintained static release. The root copy remains a verified
// local mirror. Synchronizing files here does not deploy a hosting service.
import {readdir,readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {buildEntryPreviews} from './home-preview.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const dist=path.join(root,'dist');
const manifestPath=path.join(root,'scripts/build/public-mirror-files.json');
const check=process.argv.includes('--check');
await buildEntryPreviews(dist,check);
const files=[];
async function walk(dir){
  for(const entry of await readdir(dir,{withFileTypes:true})){
    const target=path.join(dir,entry.name);
    if(entry.isSymbolicLink())throw new Error('Public mirror refuses symbolic links: '+target);
    if(entry.isDirectory())await walk(target);else if(entry.isFile())files.push(path.relative(dist,target).replaceAll('\\','/'));
  }
}
await walk(dist);files.sort();
let previous=[];
try{previous=JSON.parse(await readFile(manifestPath,'utf8'));}catch(error){if(error.code!=='ENOENT')throw error;}
const removed=previous.filter(file=>!files.includes(file));
if(removed.length)throw new Error('Review obsolete public mirror paths before removal: '+removed.join(', '));
const mismatches=[];
for(const relative of files){
  if(!/\.(html|js|css|json|svg|png|ico|webp|txt)$/.test(relative)||relative.split('/').some(segment=>segment.startsWith('.'))||/^(src|scripts|docs|tests|supabase|node_modules)\//.test(relative))throw new Error('Unexpected static file: '+relative);
  const source=path.join(dist,relative),target=path.resolve(root,relative);
  if(!target.startsWith(root+path.sep))throw new Error('Mirror path outside checkout');
  if(check){
    const digest=buffer=>createHash('sha256').update(buffer).digest('hex');
    let actual=null;try{actual=await readFile(target);}catch(error){if(error.code!=='ENOENT')throw error;}
    if(!actual||digest(actual)!==digest(await readFile(source)))mismatches.push(relative);
  }else{await mkdir(path.dirname(target),{recursive:true});await copyFile(source,target);}
}
if(check){
  if(JSON.stringify(previous)!==JSON.stringify(files))mismatches.push('manifest');
  if(mismatches.length)throw new Error('Public mirror differs from dist: '+mismatches.join(', '));
}else await writeFile(manifestPath,JSON.stringify(files,null,2)+'\n');
console.log(`Public mirror ${check?'verified':'synchronized'}: ${files.length} files`);
