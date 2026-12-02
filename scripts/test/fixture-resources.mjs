import {createServer} from 'node:net';
// Test-only ownership helpers. Every callback/child belongs to this startup attempt.
export async function assertPortsFree(ports){
  for(const port of ports){
    const probe=createServer();
    await new Promise((resolve,reject)=>{probe.once('error',reject);probe.listen(port,'127.0.0.1',resolve);});
    await new Promise((resolve,reject)=>probe.close(error=>error?reject(error):resolve()));
  }
}
export function onceCleanup(steps){
  let stopping;
  return ()=>stopping??=(async()=>{
    const errors=[];
    for(const step of steps)try{await step();}catch(error){errors.push(error);}
    if(errors.length)throw new AggregateError(errors,'Owned fixture cleanup failed');
  })();
}
export async function rethrowAfterCleanup(error,stop){
  try{await stop();}catch(cleanupError){throw new AggregateError([error,cleanupError],'Fixture startup and cleanup both failed',{cause:error});}
  throw error;
}
export async function stopOwnedChild(child){
  if(!child?.pid||child.exitCode!==null||child.signalCode!==null)return;
  await new Promise((resolve,reject)=>{
    const done=error=>{clearTimeout(timer);child.off('exit',exited);child.off('error',done);error?reject(error):resolve();};
    const exited=()=>done();
    const timer=setTimeout(()=>done(new Error('Owned fixture child did not stop within 10 seconds')),10000);
    child.once('exit',exited);child.once('error',done);try{child.kill();}catch(error){done(error);}
  });
}
export async function waitForReady(url,child,logs,timeout=30000){
  let failure;const onError=error=>{failure=error;};child.on('error',onError);
  try{
    const deadline=Date.now()+timeout;
    while(Date.now()<deadline){
      if(failure)throw failure;
      if(child.exitCode!==null||child.signalCode!==null)throw new Error('Isolated service exited before readiness: '+logs());
      try{const response=await fetch(url,{signal:AbortSignal.timeout(1000)});if(response.ok)return;}catch{}
      await new Promise(resolve=>setTimeout(resolve,100));
    }
    throw new Error('Isolated service readiness deadline exceeded: '+logs());
  }finally{child.off('error',onError);}
}
