import EmbeddedPostgres from 'embedded-postgres';
import { mkdir, mkdtemp, readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
export async function startDatabase(port=55432) {
  await mkdir(path.join(root,'.test-db'),{recursive:true});
  const databaseDir=await mkdtemp(path.join(root,'.test-db',String(port)+'-'));
  const database=new EmbeddedPostgres({databaseDir,user:'postgres',password:'synthetic-local-test-only',port,persistent:true,postgresFlags:['-h','127.0.0.1'],onLog:()=>{},onError:(e)=>{if(String(e).includes('FATAL')) process.stderr.write(String(e));}});
  await database.initialise();await database.start();
  const client=database.getPgClient();await client.connect();
  try { await client.query(`
    create role anon nologin;
    create role authenticated nologin;
    create role authenticator login password 'synthetic-local-test-only' noinherit;
    grant anon,authenticated to authenticator;
    create schema auth;
    create table auth.users(id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable as $$ select (nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid $$;
  `);
  await client.query(`create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb) $$;
    grant usage on schema auth to anon,authenticated;
    grant execute on function auth.uid(),auth.jwt() to anon,authenticated;
    insert into auth.users values ('00000000-0000-4000-8000-000000000001','a@example.test'),('00000000-0000-4000-8000-000000000002','b@example.test');`);
  } catch(error) {await client.end();await database.stop();throw error;}
  return {database,client,port,async migrate(){
    for(const name of ['schema.sql','choices.sql','admissions-choices.sql']) await client.query(await readFile(path.join(root,'supabase',name),'utf8'));
    const names=(await readdir(path.join(root,'supabase/migrations'))).filter(n=>/^\d+_growth_(?:beta|v2)\.sql$/.test(n)).sort();
    if(!names.some(n=>n.endsWith('_growth_beta.sql'))) throw new Error('V1 baseline migration is required');
    for(const name of names) await client.query(await readFile(path.join(root,'supabase/migrations',name),'utf8'));
  },async stop(){await client.end();await database.stop();}};
}
if(process.argv[1]===fileURLToPath(import.meta.url)) {
  const db=await startDatabase(Number(process.env.TEST_PG_PORT??55432));
  console.log('Local synthetic PostgreSQL ready on 127.0.0.1:'+db.port);
  for(const signal of ['SIGINT','SIGTERM']) process.on(signal,()=>void db.stop().then(()=>process.exit(0)));
}
