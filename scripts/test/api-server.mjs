import { spawn } from 'node:child_process';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { startDatabase } from './local-db.mjs';
import {onceCleanup,rethrowAfterCleanup,stopOwnedChild,waitForReady} from './fixture-resources.mjs';
const secret='local-growth-tests-only-signing-secret-not-valid-in-production';
export function tokenFor(user='00000000-0000-4000-8000-000000000001', extra={}) {
  const head=Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url');
  const body=Buffer.from(JSON.stringify({sub:user,role:'authenticated',email:'synthetic@example.test',is_anonymous:false,exp:Math.floor(Date.now()/1000)+3600,...extra})).toString('base64url');
  return `${head}.${body}.${createHmac('sha256',secret).update(head+'.'+body).digest('base64url')}`;
}
// The synthetic session fixture uses this local identity endpoint. The real Auth suite runs GoTrue separately.
export function syntheticIdentity(authorization) {
  try{
    const [head,body,signature]=authorization.slice(7).split('.');
    const expected=createHmac('sha256',secret).update(head+'.'+body).digest();
    if(!authorization.startsWith('Bearer ')||!timingSafeEqual(expected,Buffer.from(signature,'base64url')))return null;
    const claims=JSON.parse(Buffer.from(body,'base64url'));
    if(claims.role!=='authenticated'||claims.exp<=Date.now()/1000||!claims.sub)return null;
    return {id:claims.sub,email:claims.email,is_anonymous:claims.is_anonymous===true};
  }catch{return null;}
}
export async function startApi({pgPort=55434,apiPort=55440}={}) {
  const db=await startDatabase(pgPort);let child;
  const stop=onceCleanup([()=>stopOwnedChild(child),()=>db.client.end(),()=>db.database.stop()]);
  try{
  await db.migrate();
  const config=`db-uri = "postgres://authenticator:synthetic-local-test-only@127.0.0.1:${pgPort}/postgres"\ndb-schemas = "public"\ndb-anon-role = "anon"\njwt-secret = "${secret}"\nserver-host = "127.0.0.1"\nserver-port = ${apiPort}\nlog-level = "crit"\n`;
  await mkdir('.test-artifacts',{recursive:true});const file=path.resolve(`.test-artifacts/postgrest-${apiPort}.conf`);await writeFile(file,config);
  child=spawn(path.resolve('.test-tools/postgrest/postgrest.exe'),[file],{windowsHide:true,stdio:['ignore','pipe','pipe'],env:{...process.env,PATH:path.resolve('node_modules/@embedded-postgres/windows-x64/native/bin')+path.delimiter+process.env.PATH}});
  let logs='';child.stderr.on('data',b=>logs+=b.toString());
  await waitForReady(`http://127.0.0.1:${apiPort}/`,child,()=>logs,15000);
  return {url:`http://127.0.0.1:${apiPort}`,db,stop};
  }catch(error){return rethrowAfterCleanup(error,stop);}
}
if(process.argv[1]===new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/,'$1').replaceAll('/',path.sep)) {
  const api=await startApi();console.log('Real PostgREST ready: '+api.url);
  for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>void api.stop().then(()=>process.exit(0)));
}
