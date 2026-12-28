// Extra deployment compatibility check using Cloudflare's local workerd and D1 binding.
import assert from 'node:assert/strict';
import {verifyAdmissionsClients} from './choices-workerd.mjs';
import {randomBytes,randomUUID} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {startApi,syntheticIdentity,tokenFor} from './api-server.mjs';

const require=createRequire(pathToFileURL(path.resolve(process.env.V4_WORKERD_TOOLS??'.test-artifacts/d1-runtime','package.json')));
const {Miniflare}=require('miniflare');
const pg=await startApi({pgPort:Number(process.env.V4_WORKERD_PG_PORT??55910),apiPort:Number(process.env.V4_WORKERD_REST_PORT??55911)});
const key=randomBytes(32).toString('hex'),owner='00000000-0000-4000-8000-000000000001';
let runtime;
const upstream=[];
try{
  await pg.db.client.query('INSERT INTO journey_private_v4.bridge_secret(secret_hex) VALUES($1)',[key]);
  runtime=new Miniflare({
    modules:true,compatibilityDate:'2026-08-06',d1Databases:['DB'],script:await readFile('hosting/journey-api/dist/server/index.js','utf8'),
    bindings:{JOURNEY_BRIDGE_KEY:key,SUPABASE_URL:'https://isolated.test',SUPABASE_PUBLISHABLE_KEY:'synthetic-public-key'},
    outboundService:async request=>{
      const url=new URL(request.url);assert.equal(url.origin,'https://isolated.test');
      upstream.push(url.pathname);
      if(url.pathname==='/auth/v1/user'){
        const user=syntheticIdentity(request.headers.get('authorization')??'');
        return Response.json(user??{error:'no local session'},{status:user?200:401});
      }
      assert.ok(['/rest/v1/rpc/journey_workspace_v4','/rest/v1/rpc/read_journey_bridge_ready_v4'].includes(url.pathname));
      const headers={'Content-Type':'application/json'};
      if(request.headers.has('authorization'))headers.Authorization=request.headers.get('authorization');
      const response=await fetch(pg.url+url.pathname.slice('/rest/v1'.length),{method:'POST',headers,body:await request.text()});
      upstream.push(response.status);
      if(!response.ok)upstream.push((await response.clone().json()).code);
      return response;
    }
  });
  const db=await runtime.getD1Database('DB');
  for(const file of (await readdir('hosting/journey-api/drizzle')).filter(s=>s.endsWith('.sql')).sort()){
    const script=await readFile('hosting/journey-api/drizzle/'+file,'utf8');
    for(const sql of script.split('--> statement-breakpoint'))await db.prepare(sql.trim()).run();
    if(file.startsWith('0000'))assert.equal((await runtime.dispatchFetch('https://service.test/health')).status,503);
  }
  const read=async(domain)=>call({op:'read',domain});
  const dispatch=payload=>runtime.dispatchFetch('https://service.test/api/journey/v4',{method:'POST',headers:{Authorization:'Bearer '+tokenFor(owner),'Content-Type':'application/json'},body:JSON.stringify(payload)});
  async function call(payload){
    const r=await dispatch(payload);
    const data=await r.json();assert.equal(r.status,200,JSON.stringify({data,upstream}));return data;
  }
  const health=()=>runtime.dispatchFetch('https://service.test/health');
  await pg.db.client.query('UPDATE journey_private_v4.bridge_secret SET secret_hex=$1',[randomBytes(32).toString('hex')]);
  assert.equal((await health()).status,503);
  await pg.db.client.query('UPDATE journey_private_v4.bridge_secret SET secret_hex=$1',[key]);
  assert.equal((await (await health()).json()).ready,true);
  assert.equal((await read('admissions')).revision,0);
  const input={op:'mutate',domain:'admissions',expectedRevision:0,commandId:randomUUID(),command:{type:'decision.save',id:'workerd-decision',data:{major:'仅限本地的电气专业',careerIds:['electrical-automation']}}};
  const saved=await call(input);assert.equal(saved.revision,1);assert.equal((await call(input)).revision,1);
  assert.equal((await read('admissions')).records.decision[0].data.major,'仅限本地的电气专业');
  assert.equal((await read('career')).records.decision,undefined);
  const rows=await db.prepare('SELECT count(*) AS n FROM admission_workspaces').first();assert.equal(rows.n,1);
  const clear=async()=>{
    await call({op:'mutate',domain:'admissions',expectedRevision:1,commandId:randomUUID(),command:{type:'domain.clear',data:{confirm:true}}});
    assert.equal((await db.prepare('SELECT count(*) AS n FROM admission_workspaces').first()).n,0);
  };
  await verifyAdmissionsClients({owner,call,dispatch,clear});
  console.log('workerd and D1: migrations, health, signed PostgREST, write, replay, separate domains, physical clear passed; Miniflare '+require('miniflare/package.json').version);
}finally{try{await runtime?.dispose();}finally{await pg.stop();}}
