import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import { startApi, syntheticIdentity } from './api-server.mjs';
import {startJourneyFixture} from './journey-worker-fixture.mjs';
import {assertPortsFree,onceCleanup,rethrowAfterCleanup} from './fixture-resources.mjs';
export async function startSystemServer(){
await assertPortsFree([8877,55441,55436]);
const api=await startApi({pgPort:55436,apiPort:55441});
const origin='http://127.0.0.1:8877';
const journey=await startJourneyFixture(api.db.client,origin).catch(error=>rethrowAfterCleanup(error,api.stop));
const root=path.resolve('dist');
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2','.ico':'image/x-icon'};
const server=createServer(async(req,res)=>{
  try {
    const url=new URL(req.url??'/','http://127.0.0.1:8877');
    if(['/api/journey/v4','/api/journey/v4/features','/health'].includes(url.pathname)){await journey.serve(req,res,url);return;}
    if(url.pathname.startsWith('/rest/v1/')) {
      const chunks=[];for await(const chunk of req)chunks.push(chunk);
      const headers={};for(const name of ['authorization','content-type','prefer','accept-profile','content-profile'])if(req.headers[name])headers[name]=req.headers[name];
      const response=await fetch(api.url+url.pathname.slice('/rest/v1'.length)+url.search,{method:req.method,headers,...(!['GET','HEAD'].includes(req.method)?{body:Buffer.concat(chunks)}:{})});
      res.writeHead(response.status,{'content-type':response.headers.get('content-type')??'application/json','cache-control':'no-store'});res.end(Buffer.from(await response.arrayBuffer()));return;
    }
    if(url.pathname==='/account-config.js') {res.writeHead(200,{'content-type':'text/javascript'});res.end(`window.GAOJIU_CLOUD=Object.freeze({url:'${origin}',journeyUrl:'${origin}/api/journey/v4',publishableKey:'synthetic-local-publishable-key'});`);return;}
    if(url.pathname==='/auth/v1/user'){const user=syntheticIdentity(req.headers.authorization??'');res.writeHead(user?200:401,{'content-type':'application/json'});res.end(JSON.stringify(user??{error:'Unauthorized'}));return;}
    if(url.pathname==='/auth/v1/logout') {res.writeHead(204);res.end();return;}
    if(url.pathname.startsWith('/auth/')) {res.writeHead(401,{'content-type':'application/json'});res.end(JSON.stringify({code:'fixture_auth_provider_unavailable',msg:'Tests use valid synthetic sessions, not a GoTrue server'}));return;}
    const file=path.resolve(root,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));
    if(!file.startsWith(root+path.sep)) {res.writeHead(403);res.end();return;}
    const info=await stat(file);if(!info.isFile())throw new Error('Not a file');
    const body=await readFile(file);res.writeHead(200,{'content-type':types[path.extname(file)]??'application/octet-stream','cache-control':'no-store'});res.end(body);
  } catch {res.writeHead(404);res.end('Not found');}
});
const stop=onceCleanup([
  async()=>{if(server.listening)await new Promise((resolve,reject)=>{server.close(error=>error?reject(error):resolve());server.closeAllConnections();});},
  ()=>journey.close(),()=>api.stop(),
]);
try{await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(8877,'127.0.0.1',()=>{server.off('error',reject);resolve();});});}
catch(error){return rethrowAfterCleanup(error,stop);}
console.log('System fixture ready http://127.0.0.1:8877 (real PostgREST + PostgreSQL; synthetic JWT issuer)');
return {stop};
}
// Playwright awaits this returned teardown before exiting its runner process.
export default async function setup(){const fixture=await startSystemServer();return ()=>fixture.stop();}
// Preserve an explicit standalone entry point for local investigation.
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const fixture=await startSystemServer();
  for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>{void fixture.stop().then(()=>process.exit(0),error=>{console.error(error);process.exit(1);});});
}
