import {readFile,mkdir,writeFile} from 'node:fs/promises';
const config=await readFile('dist/account-config.js','utf8');
const url=/url:'([^']+)'/.exec(config)?.[1],key=/publishableKey:'([^']+)'/.exec(config)?.[1];
if(url!=='https://xaklxubzlqzxnaropcnt.supabase.co'||!key?.startsWith('sb_publishable_'))throw new Error('Unexpected deployment configuration');
const headers={apikey:key};
const auth=await fetch(url+'/auth/v1/settings',{headers,signal:AbortSignal.timeout(15000)});
if(!auth.ok)throw new Error('Auth configuration unavailable: '+auth.status);
const settings=await auth.json();
const checks=[];
for(const name of ['profiles','versions','semester_plans','plan_tasks','evidence_items','evidence_links','mutation_receipts','feedback_reports','growth_private.profiles']){
  const response=await fetch(url+'/rest/v1/'+name,{headers,signal:AbortSignal.timeout(15000)});
  checks.push({path:name,status:response.status});
  if(response.status!==404)throw new Error('Unexpected private table endpoint status '+name+': '+response.status);
}
const denied=await fetch(url+'/rest/v1/rpc/read_growth_profile',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(15000)});
if(![401,403].includes(denied.status))throw new Error('Anonymous growth read not denied as expected: '+denied.status);
const v2Checks=[];
for(const [name,args] of [
  ['read_growth_v2',{}],
  ['mutate_growth_v2',{p_command:{type:'delete'},p_expected_revision:0,p_command_id:'00000000-0000-4000-8000-000000000000',p_privacy_consent:false}],
  ['list_growth_history_v2',{p_anchor_revision:null,p_before_revision:null,p_limit:20}],
  ['get_growth_snapshot_v2',{p_revision:1}],
]){
  // No authenticated session: PostgREST must refuse execution before any command.
  // A missing migration (404) is a failure, never evidence of correct authorization.
  const response=await fetch(url+'/rest/v1/rpc/'+name,{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(args),signal:AbortSignal.timeout(15000)});
  if(![401,403].includes(response.status))throw new Error('V2 RPC absent or anonymous execution not denied: '+name+' '+response.status);
  v2Checks.push({rpc:name,status:response.status});
}
const privateSchema=await fetch(url+'/rest/v1/profiles',{headers:{...headers,'Accept-Profile':'growth_private'},signal:AbortSignal.timeout(15000)});
if(privateSchema.status!==406)throw new Error('Private schema unexpectedly exposed: '+privateSchema.status);
const report={checkedAt:new Date().toISOString(),project:'xaklxubzlqzxnaropcnt',authSettingsStatus:auth.status,emailProviderEnabled:settings.external?.email,signupDisabled:settings.disable_signup,mailAutoconfirm:settings.mailer_autoconfirm,privateTables:checks,anonymousGrowthRead:denied.status,v2AnonymousRejection:v2Checks,privateSchema:privateSchema.status,scope:'Read-only public configuration and anonymous execution rejection; no login, email or personal test writes'};
await mkdir('artifacts/release',{recursive:true});await writeFile('artifacts/release/cloud-preflight.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
