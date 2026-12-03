import {afterAll,beforeAll,expect,it} from 'vitest';
// @ts-expect-error Existing isolated PostgreSQL fixture is JavaScript.
import {startDatabase} from '../../scripts/test/local-db.mjs';
import {Client} from 'pg';

let db: Awaited<ReturnType<typeof startDatabase>>;
const port=55573;
beforeAll(async()=>{db=await startDatabase(port); await db.migrate();});
afterAll(async()=>{if(db) await db.stop();});

it('lists only the authenticated owner’s revision/goal pairs and excludes private evidence and revoked versions',async()=>{
  const client=new Client({host:'127.0.0.1',port,user:'postgres',database:'postgres',password:'synthetic-local-test-only'});
  await client.connect();
  try {
    const a='00000000-0000-4000-8000-000000000001', b='00000000-0000-4000-8000-000000000002';
    await client.query('set role authenticated');
    const asOwner=(id:string)=>client.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:id,role:'authenticated',email:'synthetic@example.test'})]);
    const get=async()=> (await client.query('select public.list_job_growth_choices_v3() as choices')).rows[0].choices;
    await asOwner(a);
    const profile={stage:'university',education:'college',major:'私人专业',term:'学期',goals:[{careerId:'software-development',regionCodes:['430100']}],
      travel:'unknown',shifts:'unknown',evidence:[],taskStates:{},taskNotes:{}};
    await client.query('select public.save_growth_profile($1::jsonb,0,true)',[JSON.stringify(profile)]);
    const choices=await get();
    expect(choices).toHaveLength(1);
    expect(choices[0]).toEqual({revision:1,careerId:'software-development'});
    await asOwner(b);
    expect(await get()).toEqual([]);
    await asOwner(a);
    await client.query('select public.delete_growth_profile(1)');
    expect(await get()).toEqual([]);
    await client.query('reset role');
    await client.query('set role anon');
    await expect(get()).rejects.toMatchObject({code:'42501'});
  } finally {await client.end();}
});
