import {build} from 'esbuild';
import {createServer} from 'node:http';
import path from 'node:path';
import pg from 'pg';
import {authPorts} from '../../../scripts/test/auth-stack.mjs';
import {openJourneyD1} from '../../../scripts/test/journey-v4-backend-sqlite.mjs';

const directory=path.resolve('tests/e2e/fixtures');
const atlasPlugin={name:'test-only-journey-atlas',setup(b){
  b.onResolve({filter:/(^|\/)career-atlas-v4$/},()=>({path:path.join(directory,'journey-story-atlas.ts')}));
}};
async function compile(entry,revision,format){
  return (await build({entryPoints:[entry],bundle:true,write:false,format,target:'es2022',plugins:[atlasPlugin],
    define:{STORY_REVISION:String(revision)}})).outputFiles[0].text;
}
export async function storyService(){
  const [v1,v2,code]=await Promise.all([compile('src/bootstrap/journey-v4.ts',1,'iife'),compile('src/bootstrap/journey-v4.ts',2,'iife'),compile('hosting/journey-api/worker.ts',2,'cjs')]);
  const db=new pg.Client({host:'127.0.0.1',database:'postgres',port:authPorts.database,user:'postgres',password:'synthetic-local-auth-only'});
  await db.connect();
  const key=(await db.query('select secret_hex from journey_private_v4.bridge_secret where singleton')).rows[0].secret_hex;
  const sqlite=openJourneyD1();
  // A vm realm confines Date.now (reminders and aggregate observation windows) to this test worker.
  // new Date() continues signing requests with current time, verified by real Postgres.
  const {runInNewContext}=await import('node:vm');
  const clock={at:null};
  class NotificationClock extends Date{static now(){return clock.at??Date.now();}}
  const module={exports:{}};
  runInNewContext(code,{module,exports:module.exports,crypto:globalThis.crypto,Date:NotificationClock,fetch,Request,Response,Headers,TextEncoder,TextDecoder,URL,Uint8Array,structuredClone});
  const origin='http://127.0.0.1:'+authPorts.site;
  const env={DB:sqlite,SUPABASE_URL:origin,SUPABASE_PUBLISHABLE_KEY:'isolated-local-public-key',JOURNEY_BRIDGE_KEY:key};
  const server=createServer(async(req,res)=>{
    try{
      const chunks=[];for await(const part of req)chunks.push(part);
      const incoming=new Request('http://127.0.0.1'+req.url,{method:req.method,headers:req.headers,...(['GET','HEAD'].includes(req.method)?{}:{body:Buffer.concat(chunks)})});
      const response=await module.exports.default.fetch(incoming,env);
      res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));
    }catch(e){res.writeHead(500);res.end(String(e.message));}
  });
  await new Promise((ok,no)=>{server.once('error',no);server.listen(0,'127.0.0.1',ok);});
  const url='http://127.0.0.1:'+server.address().port+'/api/journey/v4';
  return {clock,origin,db,url,async install(page,revision){
    // Only bootstrap configuration and public-source bundles are routed. All private HTTP is unmodified.
    await page.route('**/account-config.js*',r=>r.fulfill({contentType:'application/javascript',body:
      'window.GAOJIU_CLOUD=Object.freeze('+JSON.stringify({url:origin,journeyUrl:url,publishableKey:'isolated-local-public-key'})+');'}));
    await page.route(url=>url.origin===origin&&url.pathname==='/journey-v4.js',r=>r.fulfill({contentType:'application/javascript',body:revision()===2?v2:v1}));
  },async close(){await new Promise((ok,no)=>server.close(e=>e?no(e):ok()));sqlite.close();await db.end();}};
}
