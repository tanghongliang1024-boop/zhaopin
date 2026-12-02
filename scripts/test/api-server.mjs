import { spawn } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { startDatabase } from './local-db.mjs';
const secret='local-growth-tests-only-signing-secret-not-valid-in-production';
export function tokenFor(user='00000000-0000-4000-8000-000000000001', extra={}) {
  const head=Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url');
  const body=Buffer.from(JSON.stringify({sub:user,role:'authenticated',email:'synthetic@example.test',is_anonymous:false,exp:Math.floor(Date.now()/1000)+3600,...extra})).toString('base64url');
  return `${head}.${body}.${createHmac('sha256',secret).update(head+'.'+body).digest('base64url')}`;
}
export async function startApi({pgPort=55434,apiPort=55440}={}) {
  const db=await startDatabase(pgPort);await db.migrate();
  const config=`db-uri = "postgres://authenticator:synthetic-local-test-only@127.0.0.1:${pgPort}/postgres"\ndb-schemas = "public"\ndb-anon-role = "anon"\njwt-secret = "${secret}"\nserver-host = "127.0.0.1"\nserver-port = ${apiPort}\nlog-level = "crit"\n`;
  await mkdir('.test-artifacts',{recursive:true});const file=path.resolve(`.test-artifacts/postgrest-${apiPort}.conf`);await writeFile(file,config);
  const child=spawn(path.resolve('.test-tools/postgrest/postgrest.exe'),[file],{windowsHide:true,stdio:['ignore','pipe','pipe'],env:{...process.env,PATH:path.resolve('node_modules/@embedded-postgres/windows-x64/native/bin')+path.delimiter+process.env.PATH}});
  let logs='';child.stderr.on('data',b=>logs+=b.toString());
  await new Promise((resolve,reject)=>{
    const end=Date.now()+15000;
    const check=async()=>{try{const r=await fetch(`http://127.0.0.1:${apiPort}/`);if(r.ok){resolve();return;}}catch{}if(Date.now()>end){reject(new Error('PostgREST startup failed: '+logs));return;}setTimeout(check,100);};
    child.on('error',reject);child.once('exit',code=>reject(new Error('PostgREST exited before readiness: '+code+' '+logs)));void check();
  }).catch(async e=>{child.kill();await db.stop();throw e;});
  return {url:`http://127.0.0.1:${apiPort}`,db,async stop(){if(child.exitCode===null){const exit=new Promise(resolve=>child.once('exit',resolve));child.kill();await exit;}await db.stop();}};
}
if(process.argv[1]===new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/,'$1').replaceAll('/',path.sep)) {
  const api=await startApi();console.log('Real PostgREST ready: '+api.url);
  for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>void api.stop().then(()=>process.exit(0)));
}
