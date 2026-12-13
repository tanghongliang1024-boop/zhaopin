import {admissionRecords,discardOld,hex,ownerKey,purgeAdmissions,stageAdmission,type AdmissionPointer,type DecisionsDB,type Records} from './admissions';
import {limitGrowthCopies} from './growth';
import {aggregateReport,type Calendar,type Observation} from './metrics';
import {applyCommand,checkedFields,isObject,isOpenOpportunity,RequestError,uuid,type Grants,type PrivateState} from './rules';
import type {Command,ConsentChange,Data,Domain,Entry,Envelope,Report,Workspace} from './index';
import {careers} from '../career-atlas-v4';

export interface JourneyEnvironment {DB:DecisionsDB;SUPABASE_URL:string;SUPABASE_PUBLISHABLE_KEY:string;JOURNEY_BRIDGE_KEY?:string;}
interface Control extends PrivateState {consentHistory:ConsentChange[];legacyMigrated:boolean;legacyVersions:Record<string,number>;stamp:number;revision:number;admissions:AdmissionPointer;pending:boolean;erasing:boolean;receipt:string|null;rules:Entry[];}
const allowedOrigins=new Set(['https://xiangqi-careers-board.tanghongliang1024.chatgpt.site','https://tanghongliang1024-boop.github.io','https://gaojiu-journey-api.tanghongliang1024.chatgpt.site']);
const local=(url:URL)=>['127.0.0.1','localhost','[::1]'].includes(url.hostname);
const canonical=(x:unknown):string=>Array.isArray(x)?'['+x.map(canonical).join(',')+']':isObject(x)?'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}':JSON.stringify(x)??'null';
const encoder=new TextEncoder();
const fingerprint=async (v:unknown)=>hex(await crypto.subtle.digest('SHA-256',encoder.encode(canonical(v))));
export async function journeySigningKey(env:JourneyEnvironment):Promise<CryptoKey>{
  const secret=env.JOURNEY_BRIDGE_KEY??(await env.DB.prepare("SELECT value FROM journey_config WHERE key='bridge'").first<{value:string}>())?.value;
  if(!secret||!/^[0-9a-f]{64}$/i.test(secret))throw new Error('Bridge not configured');
  return crypto.subtle.importKey('raw',Uint8Array.from(secret.match(/../g)!,p=>parseInt(p,16)),{name:'HMAC',hash:'SHA-256'},false,['sign']);
}
export const signJourneyMessage=async(key:CryptoKey,body:string)=>hex(await crypto.subtle.sign('HMAC',key,encoder.encode(body)));
function validEnvelope(v:unknown):asserts v is Envelope{
  if(!isObject(v))throw new RequestError(400,'Invalid request');
  if(v.op==='legacy.read'){checkedFields(v,['op']);return;}
  if(v.op==='legacy.save'){
    checkedFields(v,['op','key','value','expectedRevision','commandId']);
    if(!['gaojiu:admissions-profile:1','gaojiu:admissions-plans:1','gaojiu:admissions-favorites:1'].includes(String(v.key))||!uuid(v.commandId)||!Number.isSafeInteger(v.expectedRevision)||Number(v.expectedRevision)<0||!Object.hasOwn(v,'value'))throw new RequestError(400,'Invalid historical draft');
    return;
  }
  if(v.op==='report'){checkedFields(v,['op','audience','period','scope']);if(!['operations','school','calibration'].includes(String(v.audience))||!/^20\d\d-(0[1-9]|1[0-2])$/.test(String(v.period))||(v.scope!==undefined&&typeof v.scope!=='string'))throw new RequestError(400,'Invalid report');return;}
  if(!['admissions','career'].includes(String(v.domain)))throw new RequestError(400,'Invalid domain');
  if(v.op==='read'){checkedFields(v,['op','domain']);return;}
  checkedFields(v,['op','domain','commandId','expectedRevision','command']);
  if(v.op!=='mutate'||!uuid(v.commandId)||!Number.isSafeInteger(v.expectedRevision)||Number(v.expectedRevision)<0||!isObject(v.command)||typeof v.command.type!=='string')throw new RequestError(400,'Invalid mutation');
  checkedFields(v.command,['type','id','data']);
}
const waitMessage='Workspace changed; reload and review before saving.';
function failure(response:Response,code?:string){
  if(code==='40001')return new RequestError(409,waitMessage);
  if(code==='42501'||response.status===403)return new RequestError(403,'Access denied');
  if(response.status===401)return new RequestError(401,'Please sign in');
  return new RequestError(503,'Private service unavailable');
}
function futureNotices(records:Records,opportunities:Entry[],now:number):Entry[]{
  return (records.subscription??[]).flatMap(s=>{
    const e=opportunities.find(o=>o.id===s.data.eventId);if(!e||!isOpenOpportunity(e.data,now))return [];
    const start=Date.parse(String(e.data.startAt));
    const due=start-Number(s.data.leadHours)*3600000,updated=Date.parse(String(e.data.publishedAt)),subscribed=Date.parse(String(s.data.subscribedAt));
    if(!Number.isFinite(updated)||!Number.isFinite(subscribed)||due<Math.max(updated,subscribed)||!Number.isFinite(due)||now<due)return [];
    return [{id:s.id,version:e.version,data:{eventId:e.id,title:e.data.title,startAt:e.data.startAt,status:e.data.status??'active'}}];
  });
}
async function serve(request:Request,env:JourneyEnvironment,fetcher:typeof fetch):Promise<unknown>{
  const url=new URL(request.url);
  if(url.pathname!=='/api/journey/v4')throw new RequestError(404,'Not found');
  if(request.method!=='POST')throw new RequestError(405,'POST required');
  const authorization=request.headers.get('authorization')??'';
  if(!/^Bearer [^\s]+$/.test(authorization))throw new RequestError(401,'Please sign in');
  const raw=await request.text();
  if(encoder.encode(raw).length>790000)throw new RequestError(413,'Request too large');
  let envelope:unknown;try{envelope=JSON.parse(raw);}catch{throw new RequestError(400,'Invalid JSON');}
  validEnvelope(envelope);const input=envelope;
  if(input.op!=='legacy.save'&&raw.length>65000)throw new RequestError(413,'Request too large');
  const upstream=new URL(env.SUPABASE_URL);
  if(upstream.protocol!=='https:'&&!local(upstream))throw new Error('Invalid upstream');
  const headers={Authorization:authorization,apikey:env.SUPABASE_PUBLISHABLE_KEY,'Content-Type':'application/json'};
  // workerd supports manual redirects. A redirect is rejected below before credentials can leave the configured origin.
  const live=await fetcher(new URL('/auth/v1/user',upstream),{headers,redirect:'manual'});
  if(!live.ok)throw failure(live);
  const user:unknown=await live.json();
  if(!isObject(user)||!uuid(user.id)||!user.email||user.is_anonymous===true)throw new RequestError(403,'Permanent account required');
  const subject=user.id,owner=await ownerKey(subject);
  const key=await journeySigningKey(env);
  async function rpc<T>(params:Data):Promise<T>{
    const body=JSON.stringify({...params,subject,time:new Date().toISOString()});
    const mac=await signJourneyMessage(key,body);
    const resp=await fetcher(new URL('/rest/v1/rpc/journey_workspace_v4',upstream),{method:'POST',headers,body:JSON.stringify({p_body:body,p_mac:mac}),redirect:'manual'});
    if(!resp.ok){const info=await resp.json().catch(()=>({}));throw failure(resp,info.code);}
    return await resp.json() as T;
  }
  const id=input.op==='mutate'||input.op==='legacy.save'?input.commandId:undefined;
  const requestDomain='domain'in input?input.domain:input.op.startsWith('legacy.')?'admissions':'career';
  const control=()=>rpc<Control>({action:'control',id:id??null,domain:requestDomain});
  async function cleanup(c:Control){
    if(!c.pending)return c;
    await purgeAdmissions(env.DB,owner,c.admissions.generation);
    return rpc<Control|{erased:true}>({action:'ack',domain:requestDomain,generation:c.admissions.generation});
  }
  const initial=await cleanup(await control());
  if('erased'in initial)return {erased:true};
  let c=initial;
  if(input.op==='report'){
    const params={audience:input.audience,scope:input.scope??'all',period:input.period};
    const raw=await rpc<{events:Observation[];epoch:number;calendar:Calendar|null;families:Record<string,string>}>({action:'report',...params});
    const lookup=(key:string)=>Object.hasOwn(raw.families,key)?raw.families[key]:careers.find(x=>x.id===key)?.group;
    const report=aggregateReport(raw.events,input.period,input.audience==='school'?params.scope:undefined,new Date(Date.now()),raw.calendar,lookup);
    if(report.groups.every(g=>g.status==='observing'))return report;
    const windowKeys={admittedToStudy:input.period,changedAfterWarning:input.period,
      activePreferenceChange:raw.calendar?.termStart??input.period,sameOccupation:String(raw.calendar?.cohort??input.period),reportedEmployment:String(raw.calendar?.cohort??input.period)};
    const shown=await rpc<Report|null>({action:'disclose',...params,epoch:raw.epoch,windowKeys,report});
    return shown??{period:input.period,groups:report.groups.map(g=>({metric:g.metric,status:'suppressed'}))};
  }
  if(input.op==='legacy.read'||input.op==='legacy.save'){
    for(let attempt=0;!c.legacyMigrated&&attempt<2;attempt++){
      try{
      const source=await rpc<{choices:{choice_key:string;value:unknown;revision:number}[];sourceHash:string}>({action:'legacySource'});
      if(!source.choices.length){
        await rpc<Control>({action:'legacyEmpty',domain:'admissions'});c=await control();break;
      }
      const docs=await admissionRecords(env.DB,owner,c.admissions);
      docs.legacy=source.choices.map(row=>({id:row.choice_key,version:row.revision,data:{value:row.value}}));
      const cmd=crypto.randomUUID();
      await stageAdmission(env.DB,owner,c.admissions,cmd,source.sourceHash,docs);
      const stored=await admissionRecords(env.DB,owner,{...c.admissions,revision:c.admissions.revision+1,head:cmd});
      if(await fingerprint(stored)!==await fingerprint(docs))throw Error('Legacy migration readback does not match the source');
      c=await rpc<Control>({action:'commit',kind:'legacy.migrate',domain:'admissions',stamp:c.stamp,id:cmd,fingerprint:source.sourceHash,sourceHash:source.sourceHash});
      await discardOld(env.DB,owner,c.admissions);
      c=await control();
      }catch(error){
        if(!(error instanceof RequestError)||error.status!==409||attempt>0)throw error;
        c=await control();
      }
    }
    const records=await admissionRecords(env.DB,owner,c.admissions);
    const rows=Object.entries(c.legacyVersions).map(([k,revision])=>({choice_key:k,revision,value:records.legacy?.find(e=>e.id===k)?.data.value??null}));
    if(input.op==='legacy.read')return {choices:rows};
    const fp=await fingerprint(input),version=c.legacyVersions[input.key]??0;
    if(c.receipt){if(c.receipt!==fp||version!==input.expectedRevision+1)throw new RequestError(409,waitMessage);return {revision:version};}
    if(version!==input.expectedRevision)throw new RequestError(409,waitMessage);
    records.legacy=[{id:input.key,version:version+1,data:{value:input.value}},...(records.legacy??[]).filter(x=>x.id!==input.key)];
    await stageAdmission(env.DB,owner,c.admissions,input.commandId,fp,records);
    const next=await rpc<Control>({action:'commit',kind:'legacy.save',domain:'admissions',stamp:c.stamp,id:input.commandId,fingerprint:fp,legacyKey:input.key,expectedLegacyRevision:version});
    await discardOld(env.DB,owner,next.admissions);return {revision:next.legacyVersions[input.key]};
  }
  const domain:Domain=input.domain;
  const docs=async(s:Control)=>domain==='admissions'?admissionRecords(env.DB,owner,s.admissions):limitGrowthCopies(s.records);
  async function view(s:Control):Promise<Workspace>{
    const records=await docs(s);if(domain==='admissions')delete records.legacy;
    if(domain==='career'&&s.rules?.length)records.calibration=s.rules;
    return {revision:domain==='admissions'?s.admissions.revision:s.revision,records,consents:s.consents,...(domain==='career'?{consentHistory:s.consentHistory}:{}),
      roles:s.roles,opportunities:s.opportunities,notifications:domain==='career'?futureNotices(records,s.opportunities,Date.now()):[]};
  }
  if(input.op==='read')return view(c);
  const command:Command=input.command;
  const fp=await fingerprint({domain,command});
  if(c.receipt){
    if(c.receipt!==fp)throw new RequestError(409,'Command ID was reused');
    return view(c);
  }
  if(input.expectedRevision!==(domain==='admissions'?c.admissions.revision:c.revision))throw new RequestError(409,waitMessage);
  const source=command.type==='transfer.apply'?await admissionRecords(env.DB,owner,c.admissions):undefined;
  const computed=applyCommand(domain,command,{...c,records:await docs(c)},input.commandId,source,new Date().toISOString());
  const observing=['warning.seen','choice.change','study.enter'].includes(command.type);
  if(observing&&!c.consents.operations&&!c.consents.school&&!c.consents.calibration)return view(c);
  const converted=domain==='admissions'&&!['domain.clear','account.erase'].includes(command.type)&&!observing;
  if(converted)await stageAdmission(env.DB,owner,c.admissions,input.commandId,fp,computed.records);
  const write:Data={action:'commit',domain,kind:command.type,id:input.commandId,stamp:c.stamp,fingerprint:fp,events:computed.events};
  if(domain==='career')Object.assign(write,{records:computed.records,consents:computed.consents,purpose:computed.purpose,enabled:computed.enabled,entry:computed.entry,entryId:command.id??input.commandId});
  const committed=await rpc<Control>(write);const done=await cleanup(committed);
  if('erased'in done)return {erased:true};
  c=done;if(converted)await discardOld(env.DB,owner,c.admissions);
  return view(c);
}
export async function handleJourneyRequest(request:Request,env:JourneyEnvironment,fetcher:typeof fetch=fetch):Promise<Response>{
  const origin=request.headers.get('origin');let allowed=!origin||allowedOrigins.has(origin);
  try{if(origin&&local(new URL(request.url))&&local(new URL(origin)))allowed=true;}catch{allowed=false;}
  const headers=new Headers({'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','Vary':'Origin','X-Content-Type-Options':'nosniff'});
  if(!allowed)return new Response('{"error":"Origin denied"}',{status:403,headers});
  if(origin)headers.set('Access-Control-Allow-Origin',origin);
  if(request.method==='OPTIONS'){headers.set('Access-Control-Allow-Methods','POST, OPTIONS');headers.set('Access-Control-Allow-Headers','authorization, content-type, apikey');return new Response(null,{status:204,headers});}
  try{return new Response(JSON.stringify(await serve(request,env,fetcher)),{headers});}
  catch(e){const error=e instanceof RequestError?e:new RequestError(503,'Private service unavailable');return new Response(JSON.stringify({error:error.message}),{status:error.status,headers});}
}
