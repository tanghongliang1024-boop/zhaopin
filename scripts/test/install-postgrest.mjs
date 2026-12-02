import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile,access} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import path from 'node:path';
import {pg_ctl} from '@embedded-postgres/windows-x64';
const url='https://github.com/PostgREST/postgrest/releases/download/v16.6/postgrest-v16.6-windows-x86-64.zip';
const expected='77c9e51d7c177a8e1a1e7399f1c43ebecd4c0a895c231b58a3e524a87df115ea';
const expectedBinary='d5ed992d11573fcd3154e2f6114dec65fe436cfcd9623d8b4e23364788aac43b';
function run(command,args,env=process.env){
  const result=spawnSync(command,args,{encoding:'utf8',windowsHide:true,timeout:30000,env});
  if(result.error)throw new Error('PostgREST dependency command could not run: '+command,{cause:result.error});
  if(result.status!==0)throw new Error('PostgREST dependency command failed: '+command+' status '+result.status+' '+(result.stderr||'').slice(-4000));
  return result.stdout.trim();
}
if(process.platform!=='win32') throw new Error('This pinned test binary supports Windows x64 only; install the matching official binary and adapt the fixture explicitly.');
await mkdir('.test-tools',{recursive:true});let data;
try {data=await readFile('.test-tools/postgrest.zip');}catch {const response=await fetch(url);if(!response.ok)throw new Error('PostgREST download '+response.status);data=Buffer.from(await response.arrayBuffer());await writeFile('.test-tools/postgrest.zip',data);}
if(createHash('sha256').update(data).digest('hex')!==expected)throw new Error('PostgREST checksum mismatch');
const executable=path.resolve('.test-tools/postgrest/postgrest.exe');
try{await access(executable);}catch{
  await mkdir('.test-tools/postgrest',{recursive:true});
  run('tar.exe',['-xf','.test-tools/postgrest.zip','-C','.test-tools/postgrest']);
}
await access(executable);
if(createHash('sha256').update(await readFile(executable)).digest('hex')!==expectedBinary)throw new Error('PostgREST executable checksum mismatch');
// The real API fixture uses these same PostgreSQL DLLs. Do not change system PATH.
const version=run(executable,['--version'],{...process.env,PATH:path.dirname(pg_ctl)+path.delimiter+(process.env.PATH||'')});
if(!/^PostgREST 16\.6(?:\s|$)/.test(version))throw new Error('Unexpected PostgREST version: '+version);
console.log('Pinned PostgREST 16.6 archive, executable checksum and runnable version verified');
