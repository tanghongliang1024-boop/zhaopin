import {handleJourneyRequest,journeySigningKey,signJourneyMessage} from '../../src/modules/journey-store-v4/handler';

type Environment=Parameters<typeof handleJourneyRequest>[1] & Partial<Record<
  'JOURNEY_DISABLE_RECOMMENDATIONS'|'JOURNEY_DISABLE_TRANSFER'|'JOURNEY_DISABLE_NOTIFICATIONS'|'JOURNEY_DISABLE_SCHOOL_REPORTS',string>>;
const on=(disabled:string|undefined)=>!['1','true'].includes(disabled?.trim().toLowerCase()??'');
function features(env:Environment){
  return {recommendations:on(env.JOURNEY_DISABLE_RECOMMENDATIONS),transfer:on(env.JOURNEY_DISABLE_TRANSFER),
    notifications:on(env.JOURNEY_DISABLE_NOTIFICATIONS),schoolReports:on(env.JOURNEY_DISABLE_SCHOOL_REPORTS)};
}
type Switches=ReturnType<typeof features>;
interface FeatureRequest{op?:string;audience?:string;command?:{type?:string;data?:Record<string,unknown>}}
function paused(request:FeatureRequest,flags:Switches){
  if(request.op==='report')return request.audience==='school'&&!flags.schoolReports;
  if(request.op!=='mutate')return false;
  const type=request.command?.type,data=request.command?.data;
  if(!flags.transfer&&(type==='transfer.apply'||type==='growth.use'||(type==='consent.set'&&data?.purpose==='transfer'&&data.enabled===true)))return true;
  if(!flags.transfer&&type==='application.save'&&(data?.profileId!=null||data?.profileVersion!=null))return true;
  if(!flags.notifications&&type==='subscription.save')return true;
  return !flags.recommendations&&type==='decision.save'&&!!(data?.scores||data?.scoreVersion);
}
const header={'Cache-Control':'no-store','Access-Control-Allow-Origin':'*'};
async function storageReady(env:Environment):Promise<boolean>{
  try{
    if(!env.SUPABASE_URL||!env.SUPABASE_PUBLISHABLE_KEY)return false;
    const storage=await env.DB.prepare(`SELECT 1 AS ready
      WHERE EXISTS(SELECT 1 FROM pragma_table_info('admission_workspaces') WHERE name='block_count')
      AND EXISTS(SELECT 1 FROM sqlite_schema WHERE type='table' AND name='admission_blocks')
      AND EXISTS(SELECT 1 FROM sqlite_schema WHERE type='table' AND name='admission_fences')`).first<{ready:number}>();
    if(storage?.ready!==1)return false;
    const epoch=Math.floor(Date.now()/1000),key=await journeySigningKey(env);
    const mac=await signJourneyMessage(key,'gaojiu-v4-health/'+epoch);
    const response=await fetch(new URL('/rest/v1/rpc/read_journey_bridge_ready_v4',env.SUPABASE_URL),{
      method:'POST',headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,'Content-Type':'application/json'},
      body:JSON.stringify({p_epoch:epoch,p_mac:mac}),redirect:'manual',signal:AbortSignal.timeout(5000)
    });
    return response.ok&&(await response.json())===true;
  }catch{return false;}
}
export async function serveJourneyWorker(request:Request,env:Environment,service=handleJourneyRequest):Promise<Response>{
  const path=new URL(request.url).pathname,flags=features(env);
  if(path==='/api/journey/v4/features'&&['GET','HEAD'].includes(request.method)){
    return Response.json(flags,{headers:header});
  }
  if(path==='/health'&&['GET','HEAD'].includes(request.method)){
    const ready=await storageReady(env);
    return Response.json({service:'高就学业档案',version:4,ready},{status:ready?200:503,headers:header});
  }
  if(path!=='/api/journey/v4')return new Response('Not Found',{status:404});
  if(request.method!=='POST'||!request.headers.has('authorization')||Object.values(flags).every(Boolean))return service(request,env);
  const origin=request.headers.get('origin')??'*';
  const reader=request.clone().body?.getReader();
  const chunks:Uint8Array[]=[];let size=0;
  if(reader){
    for(;;){
      const read=await reader.read();if(read.done)break;
      size+=read.value.length;
      if(size>1024*1024){void reader.cancel();return Response.json({error:'Request too large'},{status:413,headers:header});}
      chunks.push(read.value);
    }
  }
  const decoder=new TextDecoder();let body='';
  for(const chunk of chunks)body+=decoder.decode(chunk,{stream:true});
  body+=decoder.decode();
  let parsed:FeatureRequest|null=null;
  try{parsed=JSON.parse(body);}catch{/* The authenticated handler returns its usual validation error. */}
  if(parsed&&paused(parsed,flags))return Response.json({error:'This feature is paused'},{status:503,headers:{...header,'Access-Control-Allow-Origin':origin,'Vary':'Origin'}});
  const response=await service(request,env);
  if(flags.notifications||!response.ok)return response;
  const result=await response.json();
  if(result && typeof result==='object' && 'notifications' in result)result.notifications=[];
  return Response.json(result,{status:response.status,headers:response.headers});
}
export default {fetch:(request:Request,env:Environment)=>serveJourneyWorker(request,env)};
