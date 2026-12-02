// Regression for Windows Playwright fixture ownership. No process is killed by port.
import assert from 'node:assert/strict';
import {spawn,execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createConnection} from 'node:net';
import path from 'node:path';
import pg from 'pg';
import {pg_ctl} from '@embedded-postgres/windows-x64';

const definitions={
  system:{ports:[8877,55441,55436],database:55436,password:'synthetic-local-test-only',directoryPrefix:path.resolve('.test-db','55436-'),args:['--config','playwright.config.ts','--project=system','legacy-resume-system.spec.ts']},
  auth:{ports:[8882,55461,55462,55463,55464,55460],database:55460,password:'synthetic-local-auth-only',directoryPrefix:path.resolve('.test-artifacts/auth/db-'),args:['--config','playwright.auth.config.ts','--grep','real registration']},
};
function listening(port){return new Promise(resolve=>{const socket=createConnection({host:'127.0.0.1',port});const done=value=>{socket.destroy();resolve(value);};socket.setTimeout(500,()=>done(false));socket.once('connect',()=>done(true));socket.once('error',()=>done(false));});}
async function openPorts(definition){const states=await Promise.all(definition.ports.map(async port=>({port,open:await listening(port)})));return states.filter(s=>s.open).map(s=>s.port);}
async function captureOwnedDirectory(definition,child){
  const deadline=Date.now()+60000;
  while(Date.now()<deadline&&child.exitCode===null){
    const client=new pg.Client({host:'127.0.0.1',port:definition.database,user:'postgres',password:definition.password,database:'postgres',connectionTimeoutMillis:500});
    try{await client.connect();const result=await client.query('show data_directory');const directory=path.resolve(result.rows[0].data_directory);assert.ok(directory.startsWith(definition.directoryPrefix),'Unexpected database ownership directory');return directory;}
    catch(error){if(error.code==='ERR_ASSERTION')throw error;}
    finally{await client.end().catch(()=>{});}
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  throw new Error('Could not capture the database created by this Playwright run');
}
for(const name of process.argv.slice(2).length?process.argv.slice(2):['system','auth']){
  const definition=definitions[name];assert.ok(definition,'Expected system or auth');
  for(let attempt=1;attempt<=2;attempt++){
    assert.deepEqual(await openPorts(definition),[],name+' must not reuse an existing service');
    const child=spawn(process.execPath,['node_modules/@playwright/test/cli.js','test',...definition.args],{stdio:'inherit',windowsHide:true});
    const exited=new Promise((resolve,reject)=>{child.once('error',reject);child.once('exit',resolve);});
    let directory;
    try{
      directory=await captureOwnedDirectory(definition,child);
      assert.equal(await exited,0,name+' real test must pass before checking teardown');
      assert.deepEqual(await openPorts(definition),[],name+' Playwright completed but owned fixture ports remain open');
      console.log(name+' lifecycle attempt '+attempt+': actual test passed and all owned ports closed');
    }finally{
      // Red-test cleanup uses only the exact directory obtained from this run's DB.
      // It neither searches directories nor terminates unknown listeners by port.
      if(directory&&await listening(definition.database))await promisify(execFile)(pg_ctl,['-D',directory,'-w','-t','10','-m','fast','stop'],{windowsHide:true,timeout:15000});
    }
  }
}
