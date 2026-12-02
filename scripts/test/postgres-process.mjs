import EmbeddedPostgres from 'embedded-postgres';
import {pg_ctl} from '@embedded-postgres/windows-x64';
import {execFile,execFileSync} from 'node:child_process';
import {promisify} from 'node:util';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
const execute=promisify(execFile);

// PostgreSQL's supported Windows launcher drops administrative privileges.
// Direct postgres.exe spawning rejects elevated CI users instead of doing this.
export function createTestPostgres({databaseDir,port,password,onError=()=>{},startWaitSeconds=30}){
  if(process.platform!=='win32'||!Number.isInteger(port)||port<1024||port>65535)throw new Error('Expected a Windows isolated database port');
  const directory=path.resolve(databaseDir),logFile=path.join(directory,'test-postgres.log');
  let startupLog='',owned=false;
  const embedded=new EmbeddedPostgres({databaseDir:directory,user:'postgres',password,port,persistent:true,onLog:message=>{startupLog=(startupLog+String(message)).slice(-12000);},onError});
  if(!Number.isInteger(startWaitSeconds)||startWaitSeconds<0||startWaitSeconds>30)throw new Error('Invalid isolated startup deadline');
  const control=(args,waitSeconds=30)=>execute(pg_ctl,['-D',directory,'-w','-t',String(waitSeconds),...args],{windowsHide:true,timeout:(waitSeconds+5)*1000,maxBuffer:32000});
  const stopOnExit=()=>{if(owned)try{execFileSync(pg_ctl,['-D',directory,'-w','-t','5','-m','immediate','stop'],{windowsHide:true,timeout:7000,stdio:'ignore'});}catch{}};
  const clearOwnership=()=>{owned=false;process.removeListener('exit',stopOnExit);};
  async function stopOwned(){
    if(!owned)return;
    const deadline=Date.now()+35000;
    for(;;){
      try{await control(['-m','fast','stop']);clearOwnership();return;}
      catch(cause){
        const status=await control(['status']).then(()=>0,error=>error.code);
        const log=await readFile(logFile,'utf8').catch(()=>'');
        if(status===3&&/FATAL:|database system is shut down/.test(log)){clearOwnership();return;}
        if(Date.now()>=deadline)throw new Error('Owned PostgreSQL cleanup could not be confirmed: '+log.slice(-4000),{cause});
        // A timed-out pg_ctl may have launched a server before its PID file exists.
        // Poll that actual lifecycle state with a deadline; never kill by port.
        await new Promise(resolve=>setTimeout(resolve,100));
      }
    }
  }
  return {
    async initialise(){try{await embedded.initialise();}catch(cause){throw new Error('PostgreSQL initialization failed: '+startupLog,{cause});}},
    async start(){
      if(owned)throw new Error('This isolated PostgreSQL instance already owns a startup attempt');
      owned=true;process.once('exit',stopOnExit);
      try{await control(['-l',logFile,'-o',`-p ${port} -h 127.0.0.1`,'start'],startWaitSeconds);}
      catch(cause){
        const log=await readFile(logFile,'utf8').catch(()=>startupLog);let cleanup='';
        if(['ENOENT','EACCES'].includes(cause.code))clearOwnership();
        else try{await stopOwned();}catch(error){cleanup='; '+error.message;}
        throw new Error('PostgreSQL startup failed: '+log.slice(-12000)+cleanup,{cause});
      }
    },
    getPgClient:(...args)=>embedded.getPgClient(...args),
    stop:stopOwned,
  };
}
