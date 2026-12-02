import {readFile,mkdir,writeFile} from 'node:fs/promises';
const config=await readFile('dist/account-config.js','utf8');
const url=/url:'([^']+)'/.exec(config)?.[1],key=/publishableKey:'([^']+)'/.exec(config)?.[1];
if(url!=='https://xaklxubzlqzxnaropcnt.supabase.co'||!key?.startsWith('sb_publishable_'))throw new Error('Unexpected deployment configuration');
const headers={apikey:key};
const auth=await fetch(url+'/auth/v1/settings',{headers,signal:AbortSignal.timeout(15000)});
if(!auth.ok)throw new Error('Auth configuration unavailable: '+auth.status);
const settings=await auth.json();
const checks=[];
for(const name of ['profiles','versions','growth_private.profiles']){
  const response=await fetch(url+'/rest/v1/'+name,{headers,signal:AbortSignal.timeout(15000)});
  checks.push({path:name,status:response.status});
  if(response.status!==404)throw new Error('Unexpected private table endpoint status '+name+': '+response.status);
}
const denied=await fetch(url+'/rest/v1/rpc/read_growth_profile',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(15000)});
if(![401,403].includes(denied.status))throw new Error('Anonymous growth read not denied as expected: '+denied.status);
const privateSchema=await fetch(url+'/rest/v1/profiles',{headers:{...headers,'Accept-Profile':'growth_private'},signal:AbortSignal.timeout(15000)});
if(privateSchema.status!==406)throw new Error('Private schema unexpectedly exposed: '+privateSchema.status);
const report={checkedAt:new Date().toISOString(),project:'xaklxubzlqzxnaropcnt',authSettingsStatus:auth.status,emailProviderEnabled:settings.external?.email,signupDisabled:settings.disable_signup,mailAutoconfirm:settings.mailer_autoconfirm,privateTables:checks,anonymousGrowthRead:denied.status,privateSchema:privateSchema.status,scope:'Read-only public configuration and anonymous rejection; no login, email or personal test writes'};
await mkdir('artifacts/release',{recursive:true});await writeFile('artifacts/release/cloud-preflight.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
