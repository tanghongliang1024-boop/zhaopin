import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {authPorts,startAuthStack} from './auth-stack.mjs';
import {startJourneyFixture} from './journey-worker-fixture.mjs';
import {assertPortsFree,onceCleanup,rethrowAfterCleanup} from './fixture-resources.mjs';
export async function startAuthServer(){
await assertPortsFree(Object.values(authPorts));
const stack=await startAuthStack(),root=path.resolve('dist');
const origin=`http://127.0.0.1:${authPorts.site}`;
const journey=await startJourneyFixture(stack.client,origin).catch(error=>rethrowAfterCleanup(error,stack.stop));
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2','.ico':'image/x-icon'};
const server=createServer(async(req,res)=>{
  try {
    const url=new URL(req.url??'/',`http://127.0.0.1:${authPorts.site}`);
    if(['/api/journey/v4','/api/journey/v4/features','/health'].includes(url.pathname)){await journey.serve(req,res,url);return;}
    const prefix=url.pathname.startsWith('/auth/v1/')?'/auth/v1':url.pathname.startsWith('/rest/v1/')?'/rest/v1':null;
    if(prefix) {
      const chunks=[];for await(const chunk of req)chunks.push(chunk);
      const headers={};for(const name of ['authorization','content-type','prefer','accept-profile','content-profile','x-client-info','x-supabase-api-version'])if(req.headers[name])headers[name]=req.headers[name];
      const upstream=`http://127.0.0.1:${prefix==='/auth/v1'?authPorts.auth:authPorts.rest}`;
      const response=await fetch(upstream+url.pathname.slice(prefix.length)+url.search,{method:req.method,headers,redirect:'manual',...(!['GET','HEAD'].includes(req.method)?{body:Buffer.concat(chunks)}:{})});
      const out={'content-type':response.headers.get('content-type')??'application/json','cache-control':'no-store'};if(response.headers.has('location'))out.location=response.headers.get('location');
      if(response.headers.has('x-supabase-api-version'))out['x-supabase-api-version']=response.headers.get('x-supabase-api-version');
      res.writeHead(response.status,out);res.end(Buffer.from(await response.arrayBuffer()));return;
    }
    if(url.pathname==='/account-config.js'){res.writeHead(200,{'content-type':'text/javascript'});res.end(`window.GAOJIU_CLOUD=Object.freeze({url:'${origin}',journeyUrl:'${origin}/api/journey/v4',publishableKey:'isolated-local-public-key'});`);return;}
    const file=path.resolve(root,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));
    if(!file.startsWith(root+path.sep)) {res.writeHead(403);res.end();return;}
    if(!(await stat(file)).isFile())throw new Error('Not a file');
    const body=await readFile(file);res.writeHead(200,{'content-type':types[path.extname(file)]??'application/octet-stream','cache-control':'no-store'});res.end(body);
  }catch{res.writeHead(404);res.end('Not found');}
});
const stop=onceCleanup([
  async()=>{if(server.listening)await new Promise((resolve,reject)=>{server.close(error=>error?reject(error):resolve());server.closeAllConnections();});},
  ()=>journey.close(),()=>stack.stop(),
]);
try{await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(authPorts.site,'127.0.0.1',()=>{server.off('error',reject);resolve();});});}
catch(error){return rethrowAfterCleanup(error,stop);}
console.log('Real isolated Auth + SMTP capture + PostgREST + PostgreSQL ready on 127.0.0.1:'+authPorts.site);
return {stop};
}
export default async function setup(){const fixture=await startAuthServer();return ()=>fixture.stop();}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const fixture=await startAuthServer();
  for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>{void fixture.stop().then(()=>process.exit(0),error=>{console.error(error);process.exit(1);});});
}
