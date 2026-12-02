import {test,expect} from 'vitest';
// @ts-expect-error Real isolated PostgreSQL fixture, never production.
import {startDatabase} from '../../scripts/test/local-db.mjs';
// @ts-expect-error Actual native Windows pg_ctl wrapper.
import {createTestPostgres} from '../../scripts/test/postgres-process.mjs';
import {pg_ctl} from '@embedded-postgres/windows-x64';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,readFile} from 'node:fs/promises';
import path from 'node:path';
const execute=promisify(execFile);

test('the isolated cluster uses deterministic UTF8/C and preserves Chinese and supplementary characters',async()=>{
  const db=await startDatabase(55480);
  try{
    const settings=(await db.client.query("select pg_encoding_to_char(encoding) as encoding,datcollate as collate,datctype as ctype from pg_database where datname=current_database()")).rows[0];
    expect(settings).toEqual({encoding:'UTF8',collate:'C',ctype:'C'});
    const value='长沙成长😀𠀀';
    await db.client.query('create temporary table unicode_roundtrip(value text not null)');
    await db.client.query('insert into unicode_roundtrip values ($1)',[value]);
    expect((await db.client.query('select value,char_length(value) as characters from unicode_roundtrip')).rows[0]).toEqual({value,characters:6});
  }finally{await db.stop();}
},60000);

test('a port collision reports startup diagnostics and preserves the running isolated database',async()=>{
  const first=await startDatabase(55478);
  try {
    const failure=await startDatabase(55478).then(()=>({accepted:true,error:null}), (error:unknown)=>({accepted:false,error}));
    expect(failure.accepted).toBe(false);expect(failure.error).toBeInstanceOf(Error);
    expect((failure.error as Error).message).toMatch(/PostgreSQL startup failed/);
    expect((await first.client.query('select 1 as healthy')).rows[0].healthy).toBe(1);
  }finally{await first.stop();}
},60000);

test('a native zero-wait startup timeout shuts down the owned background server before rejecting',async()=>{
  const directory=await mkdtemp(path.resolve('.test-db/55479-timeout-'));
  const db=createTestPostgres({databaseDir:directory,port:55479,password:'synthetic-lifecycle-only',startWaitSeconds:0});
  await db.initialise();
  try {
    const failure=await db.start().then(()=>null,(error:unknown)=>error);
    expect(failure).toBeInstanceOf(Error);
    const status=await execute(pg_ctl,['-D',directory,'status'],{windowsHide:true}).then(()=>0,(error:{code:number})=>error.code);
    expect(status).toBe(3);
    expect(await readFile(path.join(directory,'test-postgres.log'),'utf8')).toMatch(/database system is shut down/);
  }finally{
    // Test cleanup targets only this unique directory, even when the red implementation leaks it.
    await execute(pg_ctl,['-D',directory,'-w','-t','30','-m','fast','stop'],{windowsHide:true}).catch(()=>{});
    await db.stop();
  }
},60000);
