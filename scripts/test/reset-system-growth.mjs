import pg from 'pg';
import {readFile,readdir} from 'node:fs/promises';
// Fixture-only connection: fixed loopback, fixed synthetic credentials, no env override.
const client=new pg.Client({host:'127.0.0.1',port:55436,user:'postgres',password:'synthetic-local-test-only',database:'postgres'});
await client.connect();
try {
  const count=await client.query('select count(*)::integer n from auth.users');
  if(count.rows[0].n!==2)throw new Error('Not the two-user system fixture');
  await client.query('begin');
  await client.query('drop function if exists public.read_growth_profile(); drop function if exists public.save_growth_profile(jsonb,bigint); drop function if exists public.save_growth_profile(jsonb,bigint,boolean); drop function if exists public.delete_growth_profile(bigint); drop schema if exists growth_private cascade;');
  const name=(await readdir('supabase/migrations')).find(n=>n.endsWith('_growth_beta.sql'));
  await client.query(await readFile('supabase/migrations/'+name,'utf8'));
  await client.query("notify pgrst,'reload schema'");await client.query('commit');
  console.log('Only isolated system-fixture growth data reset');
}catch(e){await client.query('rollback');throw e;}finally{await client.end();}
