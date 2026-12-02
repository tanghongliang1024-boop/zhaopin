import EmbeddedPostgres from 'embedded-postgres';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {access,mkdir,mkdtemp,readFile,readdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {startMailCapture} from './auth-smtp.mjs';

export const authPorts={database:55460,auth:55461,rest:55462,smtp:55463,mail:55464,site:8882};
const secret='isolated-real-auth-tests-signing-secret-never-for-production';
const localPassword='synthetic-local-auth-only';
const toolsDir=process.env.AUTH_TOOLS_DIR??'D:/codex/highjob/.growth-v2-auth-tools';
async function waitReady(url,child,logs) {
  const deadline=Date.now()+30000;
  while(Date.now()<deadline) {
    if(child.exitCode!==null)throw new Error('Isolated service exited before readiness: '+logs());
    try {const response=await fetch(url,{signal:AbortSignal.timeout(1000)});if(response.ok)return;}catch{}
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  throw new Error('Isolated service readiness deadline exceeded: '+logs());
}
async function stopChild(child) {
  if(child&&child.exitCode===null) {const done=new Promise(resolve=>child.once('exit',resolve));child.kill();await done;}
}
export async function startAuthStack() {
  const binary=process.env.AUTH_BINARY??path.join(toolsDir,'gotrue-v2.199.0-windows.exe');
  const restBinary=process.env.POSTGREST_BINARY??path.resolve('.test-tools/postgrest/postgrest.exe');
  await access(binary);await access(restBinary);
  if(createHash('sha256').update(await readFile(binary)).digest('hex')!=='6f22b3a5eb40d0337fc9ab645b6ef0bc921ccbeb4d4434fa0973640f68a45f81')throw new Error('Auth binary differs from the pinned reviewed build; reinstall with auth-install.ps1');
  await mkdir('.test-artifacts/auth',{recursive:true});
  const databaseDir=await mkdtemp(path.resolve('.test-artifacts/auth/db-'));
  const database=new EmbeddedPostgres({databaseDir,user:'postgres',password:localPassword,port:authPorts.database,persistent:true,postgresFlags:['-h','127.0.0.1'],onLog:()=>{},onError:()=>{}});
  await database.initialise();await database.start();
  const client=database.getPgClient();await client.connect();
  let mail,auth,rest;
  const authEnv={...process.env,
    GOTRUE_DB_DRIVER:'postgres',DB_NAMESPACE:'auth',DATABASE_URL:`postgres://postgres:${localPassword}@127.0.0.1:${authPorts.database}/postgres?sslmode=disable`,
    GOTRUE_API_HOST:'127.0.0.1',PORT:String(authPorts.auth),API_EXTERNAL_URL:`http://127.0.0.1:${authPorts.site}/auth/v1`,
    GOTRUE_SITE_URL:`http://127.0.0.1:${authPorts.site}/`,GOTRUE_URI_ALLOW_LIST:`http://127.0.0.1:${authPorts.site}/`,
    GOTRUE_JWT_SECRET:secret,GOTRUE_JWT_AUD:'authenticated',GOTRUE_JWT_DEFAULT_GROUP_NAME:'authenticated',GOTRUE_JWT_EXP:'3600',
    GOTRUE_EXTERNAL_EMAIL_ENABLED:'true',GOTRUE_EXTERNAL_PHONE_ENABLED:'false',GOTRUE_DISABLE_SIGNUP:'false',GOTRUE_MAILER_AUTOCONFIRM:'false',
    GOTRUE_SMTP_HOST:'127.0.0.1',GOTRUE_SMTP_PORT:String(authPorts.smtp),GOTRUE_SMTP_ADMIN_EMAIL:'no-reply@example.test',GOTRUE_SMTP_SENDER_NAME:'Gaojiu isolated tests',GOTRUE_SMTP_MAX_FREQUENCY:'1ms',
    GOTRUE_RATE_LIMIT_EMAIL_SENT:'1000',GOTRUE_RATE_LIMIT_TOKEN_VERIFICATIONS:'1000',GOTRUE_RATE_LIMIT_SIGNUPS:'1000',GOTRUE_PASSWORD_MIN_LENGTH:'8',
    GOTRUE_MAILER_URLPATHS_CONFIRMATION:'/auth/v1/verify',GOTRUE_MAILER_URLPATHS_RECOVERY:'/auth/v1/verify',GOTRUE_LOG_LEVEL:'error',LOG_LEVEL:'error',
  };
  try {
    await client.query(`create role anon nologin;create role authenticated nologin;create role service_role nologin;create role authenticator login password '${localPassword}' noinherit;grant anon,authenticated to authenticator;create schema auth;alter role postgres set search_path=auth,public;`);
    const migrate=spawn(binary,['migrate'],{windowsHide:true,env:authEnv,stdio:['ignore','pipe','pipe']});let migrationLog='';
    migrate.stdout.on('data',b=>migrationLog+=b);migrate.stderr.on('data',b=>migrationLog+=b);
    const migrationCode=await new Promise((resolve,reject)=>{migrate.once('error',reject);migrate.once('exit',resolve);});
    if(migrationCode!==0)throw new Error('Real Auth migrations failed: '+migrationLog);
    await client.query(`create or replace function auth.uid() returns uuid language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub',nullif(current_setting('request.jwt.claim.sub',true),''))::uuid $$;
      create or replace function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb) $$;grant usage on schema auth to anon,authenticated;grant execute on function auth.uid(),auth.jwt() to anon,authenticated;`);
    for(const name of ['schema.sql','choices.sql','admissions-choices.sql'])await client.query(await readFile(path.join('supabase',name),'utf8'));
    for(const name of (await readdir('supabase/migrations')).filter(n=>n.endsWith('.sql')).sort())await client.query(await readFile(path.join('supabase/migrations',name),'utf8'));
    mail=await startMailCapture({smtpPort:authPorts.smtp,httpPort:authPorts.mail});
    let authLogs='';auth=spawn(binary,['serve'],{windowsHide:true,env:authEnv,stdio:['ignore','pipe','pipe']});auth.stdout.on('data',b=>authLogs+=b);auth.stderr.on('data',b=>authLogs+=b);
    await waitReady(`http://127.0.0.1:${authPorts.auth}/health`,auth,()=>authLogs);
    const config=path.resolve('.test-artifacts/auth/postgrest.conf');
    await writeFile(config,`db-uri = "postgres://authenticator:${localPassword}@127.0.0.1:${authPorts.database}/postgres"\ndb-schemas = "public"\ndb-anon-role = "anon"\njwt-secret = "${secret}"\nserver-host = "127.0.0.1"\nserver-port = ${authPorts.rest}\nlog-level = "crit"\n`);
    let restLogs='';rest=spawn(restBinary,[config],{windowsHide:true,stdio:['ignore','pipe','pipe'],env:{...process.env,PATH:path.resolve('node_modules/@embedded-postgres/windows-x64/native/bin')+path.delimiter+process.env.PATH}});rest.stderr.on('data',b=>restLogs+=b);
    await waitReady(`http://127.0.0.1:${authPorts.rest}/`,rest,()=>restLogs);
    return {client,mail,async stop(){await stopChild(rest);await stopChild(auth);await mail.stop();await client.end();await database.stop();}};
  }catch(error){await stopChild(rest);await stopChild(auth);if(mail)await mail.stop();await client.end();await database.stop();throw error;}
}
