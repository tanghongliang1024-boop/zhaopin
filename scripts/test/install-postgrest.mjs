import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile,access} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
const url='https://github.com/PostgREST/postgrest/releases/download/v16.6/postgrest-v16.6-windows-x86-64.zip';
const expected='77c9e51d7c177a8e1a1e7399f1c43ebecd4c0a895c231b58a3e524a87df115ea';
if(process.platform!=='win32') throw new Error('This pinned test binary supports Windows x64 only; install the matching official binary and adapt the fixture explicitly.');
await mkdir('.test-tools',{recursive:true});let data;
try {data=await readFile('.test-tools/postgrest.zip');}catch {const response=await fetch(url);if(!response.ok)throw new Error('PostgREST download '+response.status);data=Buffer.from(await response.arrayBuffer());await writeFile('.test-tools/postgrest.zip',data);}
if(createHash('sha256').update(data).digest('hex')!==expected)throw new Error('PostgREST checksum mismatch');
try{await access('.test-tools/postgrest/postgrest.exe');}catch{const r=spawnSync('powershell.exe',['-NoProfile','-Command',"Expand-Archive -LiteralPath .test-tools/postgrest.zip -DestinationPath .test-tools/postgrest -Force"],{stdio:'inherit',windowsHide:true});if(r.status!==0)throw new Error('PostgREST extraction failed');}
console.log('Pinned PostgREST 16.6 checksum verified');
