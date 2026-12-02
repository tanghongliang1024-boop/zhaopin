import {execFile} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import path from 'node:path';
import {promisify} from 'node:util';
import type {RefreshPorts} from '../application/run.ts';
import type {Collection,LoadedState,Manifest,Publication,Receipt} from '../domain/types.ts';
import {isCollected,validateManifest} from '../domain/schedule.ts';
import {mergeBackoff} from '../domain/backoff.ts';

const execute=promisify(execFile);
export async function command(cwd:string,file:string,args:string[],timeout=120_000):Promise<string>{
  const {stdout}=await execute(file,args,{cwd,encoding:'utf8',timeout,maxBuffer:64*1024*1024,windowsHide:true});
  return stdout;
}
async function optionalText(file:string):Promise<string|null>{try{return await readFile(file,'utf8');}catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT')return null;throw error;}}
async function put(root:string,file:string,content:string){const target=path.join(root,file);await mkdir(path.dirname(target),{recursive:true});await writeFile(target,content);}
const json=(value:unknown)=>JSON.stringify(value,null,2)+'\n';
export interface RunnerOptions {
  codeRoot:string;dataRoot:string;artifactsRoot:string;repository:string;
  now?:()=>string;collector?:()=>Promise<Collection>;readSnapshot?:(commit:string)=>Promise<Uint8Array>;
  readManifest?:()=>Promise<unknown>;
}

/** Git credentials come from the caller's checkout configuration, never from data files. */
export class GitRefreshRunner implements RefreshPorts {
  readonly codeRoot:string;readonly dataRoot:string;readonly artifactsRoot:string;
  private staticRoot='';private sourceCommit='';private fingerprint='';
  private manifest:Manifest|null=null;private publication:Publication|null=null;
  private snapshot='';private state='';
  constructor(private readonly options:RunnerOptions){
    this.codeRoot=path.resolve(options.codeRoot);this.dataRoot=path.resolve(options.dataRoot);this.artifactsRoot=path.resolve(options.artifactsRoot);
    if(this.codeRoot===this.dataRoot||this.codeRoot.startsWith(this.dataRoot+path.sep))throw new Error('Data worktree must be separate from the code checkout');
    if(!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(options.repository))throw new Error('Invalid repository name');
  }
  now=():string=>this.options.now?.()??new Date().toISOString();
  newRunId=():string=>randomUUID();
  private git(args:string[],cwd=this.dataRoot){return command(cwd,'git',args);}
  async load():Promise<LoadedState>{
    this.sourceCommit=(await this.git(['rev-parse','HEAD'],this.codeRoot)).trim();
    const hosting=JSON.parse(await readFile(path.join(this.codeRoot,'.openai/hosting.json'),'utf8')) as {static:{directory:string}};
    this.staticRoot=path.resolve(this.codeRoot,hosting.static.directory);
    if(this.staticRoot!==this.codeRoot&&!this.staticRoot.startsWith(this.codeRoot+path.sep))throw new Error('Static directory escapes code checkout');
    // export-base prints JSON bytes with roles before notices, without a trailing newline.
    const base=await command(this.codeRoot,'node',['scripts/export-base.cjs',this.staticRoot]);
    this.fingerprint=createHash('sha256').update(Buffer.from(base,'utf8')).digest('hex');
    const refs=await this.git(['ls-remote','--heads','origin','refs/heads/job-data'],this.codeRoot);
    if(refs.trim()){
      await this.git(['fetch','--no-tags','origin','refs/heads/job-data'],this.codeRoot);
      const head=(await this.git(['rev-parse','FETCH_HEAD'],this.codeRoot)).trim();
      await this.git(['worktree','add','--detach',this.dataRoot,head],this.codeRoot);
    }else{
      await this.git(['worktree','add','--detach',this.dataRoot,this.sourceCommit],this.codeRoot);
      await this.git(['switch','--orphan','job-refresh-seed-'+randomUUID()]);
    }
    await this.git(['config','user.name','github-actions[bot]']);
    await this.git(['config','user.email','41898282+github-actions[bot]@users.noreply.github.com']);
    const baseline=await optionalText(path.join(this.dataRoot,'baseline.json'));
    if(refs.trim()&&!baseline)throw new Error('Existing job-data has no baseline; explicit reconciliation required');
    if(baseline&&(JSON.parse(baseline) as {baseFingerprint:string}).baseFingerprint!==this.fingerprint)throw new Error('Job data baseline mismatch; refusing to reuse old patches');
    const manifest=await optionalText(path.join(this.dataRoot,'manifest.json'));
    if(manifest){
      this.manifest=validateManifest(JSON.parse(manifest));
      if(this.manifest.baseFingerprint!==this.fingerprint)throw new Error('Job data baseline mismatch; refusing to reuse old patches');
      await this.git(['merge-base','--is-ancestor',this.manifest.snapshotCommit,'HEAD']);
      this.snapshot=await this.git(['show',this.manifest.snapshotCommit+':updates-data.json']);
      if((JSON.parse(this.snapshot) as {version:string}).version!==this.manifest.version)throw new Error('Stored snapshot differs from manifest');
    }else this.snapshot=await readFile(path.join(this.staticRoot,'updates-data.json'),'utf8');
    this.state=await optionalText(path.join(this.dataRoot,'refresh/state.json'))??await readFile(path.join(this.codeRoot,'refresh/state.json'),'utf8');
    const publication=await optionalText(path.join(this.dataRoot,'refresh/publication.json'));
    this.publication=publication?JSON.parse(publication) as Publication:null;
    return {baseFingerprint:this.fingerprint,manifest:this.manifest,publication:this.publication};
  }
  async collect():Promise<Collection>{
    if(this.options.collector)return this.options.collector();
    await writeFile(path.join(this.staticRoot,'updates-data.json'),this.snapshot);
    await put(this.codeRoot,'refresh/state.json',this.state);
    await rm(path.join(this.codeRoot,'refresh/last-run.json'),{force:true});
    await mkdir(this.artifactsRoot,{recursive:true});
    let failure:unknown;
    try{
      const output=await command(this.codeRoot,'python',['scripts/refresh.py','--root',this.codeRoot,'--budget','60'],20*60_000);
      await put(this.artifactsRoot,'collector.log',output);
    }catch(error){
      failure=error;
      const e=error as Error & {stdout?:string;stderr?:string};
      await put(this.artifactsRoot,'collector.log',(e.stdout??'')+'\n'+(e.stderr??'')+'\n'+e.message);
    }
    const rawReceipt=await optionalText(path.join(this.codeRoot,'refresh/last-run.json'));
    if(!rawReceipt)throw new Error('Collector did not produce an execution receipt: '+String(failure));
    const receipt=JSON.parse(rawReceipt) as Receipt;
    if(failure&&receipt.status==='collected'){receipt.status='failed';receipt.errors.push('Collector exited unsuccessfully despite a collected receipt');}
    if(receipt.status==='running'){receipt.status='failed';receipt.errors.push('Collector interrupted before completion');receipt.finishedAt=this.now();}
    await put(this.artifactsRoot,'collection-receipt.json',json(receipt));
    return {receipt,snapshot:await readFile(path.join(this.staticRoot,'updates-data.json'),'utf8'),state:await readFile(path.join(this.codeRoot,'refresh/state.json'),'utf8')};
  }
  private async commit(message:string,files:string[]):Promise<string>{
    await this.git(['add','--',...files]);
    const staged=await this.git(['diff','--cached','--name-only']);
    if(staged.trim())await this.git(['-c','commit.gpgsign=false','commit','-m',message]);
    return (await this.git(['rev-parse','HEAD'])).trim();
  }
  private async push(){await this.git(['push','origin','HEAD:refs/heads/job-data']);}
  private async saveBaseline(){await put(this.dataRoot,'baseline.json',json({schemaVersion:1,baseFingerprint:this.fingerprint,sourceCommit:this.sourceCommit}));}
  async saveReceipt(receipt:Receipt):Promise<void>{
    await this.saveBaseline();await put(this.dataRoot,'refresh/last-run.json',json(receipt));
    await this.commit('Record job refresh '+receipt.status,['baseline.json','refresh/last-run.json']);await this.push();
  }
  async saveFailure(collection:Collection):Promise<void>{
    const previous:unknown=JSON.parse(this.state),retained=mergeBackoff(previous,JSON.parse(collection.state) as unknown);
    await this.saveBaseline();await put(this.dataRoot,'refresh/last-run.json',json({...collection.receipt,status:'failed'}));
    const files=['baseline.json','refresh/last-run.json'];
    if(JSON.stringify(retained)!==JSON.stringify(previous)){
      this.state=json(retained);await put(this.dataRoot,'refresh/state.json',this.state);files.push('refresh/state.json');
    }
    await this.commit('Record failed collection and retain source cooldowns',files);await this.push();
  }
  async publish(collection:Collection,_slot:string):Promise<Manifest>{
    const {receipt}=collection;
    if(!isCollected(receipt))throw new Error('Refusing to publish a failed collection');
    if(this.manifest?.lastRun.runId===receipt.runId){
      const previousSnapshot=await this.git(['show',this.manifest.snapshotCommit+':updates-data.json']);
      const previousState=await readFile(path.join(this.dataRoot,'refresh/state.json'),'utf8');
      if(previousSnapshot!==collection.snapshot||previousState!==collection.state)throw new Error('Replayed run ID has different collection data');
      return this.manifest;
    }
    const snapshot=JSON.parse(collection.snapshot) as {version:string;changes:unknown[]};
    if(!Array.isArray(snapshot.changes)||snapshot.version!==receipt.afterVersion)throw new Error('Snapshot and receipt version differ');
    const parsedState:unknown=JSON.parse(collection.state);
    if(!parsedState||typeof parsedState!=='object'||Array.isArray(parsedState))throw new Error('Invalid collector state');
    const lastRun={status:'collected' as const,runId:receipt.runId,startedAt:receipt.startedAt,finishedAt:receipt.finishedAt!,requests:receipt.requests,errors:receipt.errors};
    const candidate:Manifest={schemaVersion:1,version:snapshot.version,baseFingerprint:this.fingerprint,snapshotCommit:'0'.repeat(40),generatedAt:this.now(),lastRun};
    if(this.manifest?.lastSuccessSlot)candidate.lastSuccessSlot=this.manifest.lastSuccessSlot;
    validateManifest(candidate);
    await this.saveBaseline();
    await put(this.dataRoot,'updates-data.json',collection.snapshot);
    await put(this.dataRoot,'refresh/state.json',collection.state);
    await put(this.dataRoot,'refresh/last-run.json',json(receipt));
    candidate.snapshotCommit=await this.commit('Save collected job snapshot '+snapshot.version,['baseline.json','updates-data.json','refresh/state.json','refresh/last-run.json']);
    await put(this.dataRoot,'manifest.json',json(candidate));
    await this.commit('Point job manifest to immutable snapshot',['manifest.json']);
    await this.push();this.manifest=candidate;
    return candidate;
  }
  private async withReadRetries<T>(read:()=>Promise<T>):Promise<T>{
    let error:unknown;
    for(let attempt=0;attempt<4;attempt++){
      try{
        return await read();
      }catch(cause){error=cause;if(attempt<3)await new Promise(resolve=>setTimeout(resolve,1500*2**attempt));}
    }
    throw error;
  }
  private async readRaw(ref:string,file:string):Promise<Uint8Array>{
    const url=`https://raw.githubusercontent.com/${this.options.repository}/${ref}/${file}?run=${randomUUID()}`;
    const reply=await fetch(url,{signal:AbortSignal.timeout(15_000),headers:{'Cache-Control':'no-cache'}});
    if(!reply.ok)throw new Error('Public job data HTTP '+reply.status);
    return new Uint8Array(await reply.arrayBuffer());
  }
  async verify(manifest:Manifest,collection:Collection):Promise<void>{
    const actual=await (this.options.readSnapshot?.(manifest.snapshotCommit)??this.withReadRetries(()=>this.readRaw(manifest.snapshotCommit,'updates-data.json')));
    if(!Buffer.from(actual).equals(Buffer.from(collection.snapshot,'utf8')))throw new Error('Immutable snapshot readback content mismatch');
    if((JSON.parse(Buffer.from(actual).toString('utf8')) as {version:string}).version!==manifest.version)throw new Error('Immutable snapshot readback version mismatch');
    const checkManifest=async()=>{
      const raw=await (this.options.readManifest?.()??this.readRaw('job-data','manifest.json').then(bytes=>JSON.parse(Buffer.from(bytes).toString('utf8')) as unknown));
      const published=validateManifest(raw);
      if(published.version!==manifest.version||published.baseFingerprint!==manifest.baseFingerprint||published.snapshotCommit!==manifest.snapshotCommit||published.lastRun.runId!==manifest.lastRun.runId)throw new Error('Public manifest readback does not select the collected snapshot');
    };
    if(this.options.readManifest)await checkManifest();else await this.withReadRetries(checkManifest);
  }
  async markVerified(manifest:Manifest,slot:string):Promise<void>{
    const verified={...manifest,lastSuccessSlot:slot};
    const publication:Publication={status:'verified',slot,snapshotCommit:manifest.snapshotCommit,version:manifest.version,verifiedAt:this.now()};
    await put(this.dataRoot,'manifest.json',json(verified));await put(this.dataRoot,'refresh/publication.json',json(publication));
    await this.commit('Verify job snapshot for '+slot,['manifest.json','refresh/publication.json']);await this.push();
    this.manifest=verified;this.publication=publication;
  }
}
