import {afterEach,describe,expect,it} from 'vitest';
import {mkdtemp,mkdir,writeFile,readFile,copyFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {GitRefreshRunner,command} from '../../src/modules/job-refresh/adapters/git-runner.ts';
import {runScheduledRefresh} from '../../src/modules/job-refresh/application/run.ts';
import type {Collection,Manifest} from '../../src/modules/job-refresh/domain/types.ts';

const roots:string[]=[];
const now='2026-12-02T16:20:00.000Z',version='a'.repeat(16);
const collection=(runId='synthetic-1'):Collection=>({
  receipt:{schemaVersion:1,runId,status:'collected',startedAt:now,finishedAt:'2026-12-02T16:21:00.000Z',requests:1,errors:[],snapshotSaved:true,stateSaved:true,afterVersion:version},
  snapshot:JSON.stringify({version,changes:[{key:['public-fixture','https://example.org/job/1'],data:{title:'Synthetic job'}}]})+'\n',state:'{"sources":{"fixture":{"page":2}}}\n',
});
afterEach(async()=>{for(const root of roots.splice(0)){if(!path.basename(root).startsWith('highjob-scheduler-test-'))throw new Error('Unexpected test cleanup root');await rm(root,{recursive:true,force:true});}});
async function fixture(){
  const root=await mkdtemp(path.join(tmpdir(),'highjob-scheduler-test-'));roots.push(root);
  const code=path.join(root,'code'),remote=path.join(root,'remote.git');await mkdir(code);
  for(const dir of ['scripts','dist','.openai','refresh'])await mkdir(path.join(code,dir));
  await copyFile(fileURLToPath(new URL('../../scripts/export-base.cjs',import.meta.url)),path.join(code,'scripts/export-base.cjs'));
  await writeFile(path.join(code,'dist/jobs.js'),'window.RECRUITMENT=[{company:"Public fixture"}];');
  await writeFile(path.join(code,'dist/positions.js'),'window.POSITIONS=[{company:"Public fixture",title:"Synthetic software role"}];');
  await writeFile(path.join(code,'dist/workbook.js'),'// no additions');
  await writeFile(path.join(code,'dist/updates-data.json'),JSON.stringify({version:'b'.repeat(16),changes:[]}));
  await writeFile(path.join(code,'.openai/hosting.json'),JSON.stringify({static:{directory:'dist'}}));
  await writeFile(path.join(code,'refresh/state.json'),'{}');
  const git=(args:string[])=>command(code,'git',args);
  await git(['init','-b','main']);await git(['config','user.name','Synthetic test']);await git(['config','user.email','synthetic@example.invalid']);
  await git(['add','.']);await git(['-c','commit.gpgsign=false','commit','-m','Synthetic baseline']);
  await git(['clone','--bare',code,remote]);await git(['remote','add','origin',remote]);
  let count=0;
  const remoteFile=(file:string)=>command(code,'git',['--git-dir',remote,'show','refs/heads/job-data:'+file]);
  const runner=(name:string,result=collection(),alterManifest?:(value:Manifest)=>unknown)=>new GitRefreshRunner({codeRoot:code,dataRoot:path.join(root,name),artifactsRoot:path.join(root,'artifacts-'+name),repository:'fixture/jobs',now:()=>now,
    collector:async()=>{count++;return result;},readSnapshot:async(sha)=>Buffer.from(await command(code,'git',['--git-dir',remote,'show',sha+':updates-data.json'])),
    readManifest:async()=>{const value=JSON.parse(await remoteFile('manifest.json')) as Manifest;return alterManifest?alterManifest(value):value;}});
  return {root,code,remote,git,runner,remoteFile,calls:()=>count};
}

describe('job-data publication against a real local bare Git remote',()=>{
  it('publishes C1/C2, verifies immutable bytes, and skips the same window without collecting',async()=>{
    const f=await fixture(),main=(await f.git(['rev-parse','HEAD'])).trim();
    const result=await runScheduledRefresh(f.runner('first'));
    expect(result.status).toBe('verified');
    const manifest=JSON.parse(await f.remoteFile('manifest.json')) as Manifest;
    expect(manifest.lastSuccessSlot).toBe('2026-12-03T00:20:00+08:00');
    expect(JSON.parse(await f.remoteFile('refresh/publication.json'))).toMatchObject({status:'verified',snapshotCommit:manifest.snapshotCommit});
    expect(await command(f.code,'git',['--git-dir',f.remote,'show',manifest.snapshotCommit+':updates-data.json'])).toBe(collection().snapshot);
    expect((await f.git(['ls-remote','origin','refs/heads/main'])).split(/\s/)[0]).toBe(main);
    expect((await runScheduledRefresh(f.runner('second'))).status).toBe('skipped');
    expect(f.calls()).toBe(1);
    expect(JSON.parse(await f.remoteFile('refresh/last-run.json'))).toMatchObject({status:'skipped',requests:0});
  });
  it('does not create another publication when the exact collection is replayed',async()=>{
    const f=await fixture(),runner=f.runner('first');await runScheduledRefresh(runner);
    const before=await f.git(['ls-remote','origin','refs/heads/job-data']);
    await runner.publish(collection(),'2026-12-03T00:20:00+08:00');
    expect(await f.git(['ls-remote','origin','refs/heads/job-data'])).toBe(before);
  });
  it.each(['snapshotCommit','version'] as const)('does not verify when public manifest has a stale %s',async field=>{
    const f=await fixture(),runner=f.runner('stale-public-manifest',collection(),value=>({...value,[field]:'d'.repeat(field==='version'?16:40)}));
    await expect(runScheduledRefresh(runner)).rejects.toThrow(/manifest readback/i);
    expect((JSON.parse(await f.remoteFile('manifest.json')) as Manifest).lastSuccessSlot).toBeUndefined();
    await expect(f.remoteFile('refresh/publication.json')).rejects.toThrow();
  });
  it('rejects a stale non-fast-forward writer without overwriting the winner',async()=>{
    const f=await fixture();await runScheduledRefresh(f.runner('seed'));
    const first=f.runner('writer-a'),stale=f.runner('writer-b');await first.load();await stale.load();
    const a={...collection('heartbeat-a').receipt,status:'skipped',requests:0};
    await first.saveReceipt(a);
    await expect(stale.saveReceipt({...a,runId:'heartbeat-b'})).rejects.toThrow();
    expect(JSON.parse(await f.remoteFile('refresh/last-run.json')).runId).toBe('heartbeat-a');
  });
  it('keeps published data and cursor together when a source fails',async()=>{
    const f=await fixture();await runScheduledRefresh(f.runner('seed'));
    const previousManifest=await f.remoteFile('manifest.json'),previousState=await f.remoteFile('refresh/state.json');
    const failed=collection('failed-1');failed.receipt.status='failed';failed.receipt.errors=['Synthetic source unavailable'];failed.state='{"sources":{"fixture":{"page":99}}}';
    const runner=f.runner('failed',failed);
    await runner.load();await runner.saveReceipt(failed.receipt);
    expect(await f.remoteFile('manifest.json')).toBe(previousManifest);
    expect(await f.remoteFile('refresh/state.json')).toBe(previousState);
    expect(JSON.parse(await f.remoteFile('refresh/last-run.json')).status).toBe('failed');
  });
  it('records an initial source failure without publishing and can recover from the original seed',async()=>{
    const f=await fixture(),failed=collection('first-failed');failed.receipt.status='failed';failed.receipt.errors=['Synthetic first source failure'];
    expect((await runScheduledRefresh(f.runner('failed-first',failed))).status).toBe('failed');
    await expect(f.remoteFile('manifest.json')).rejects.toThrow();
    await expect(f.remoteFile('refresh/state.json')).rejects.toThrow();
    expect(JSON.parse(await f.remoteFile('refresh/last-run.json')).status).toBe('failed');
    expect((await runScheduledRefresh(f.runner('recovered',collection('recovered')))).status).toBe('verified');
    expect(f.calls()).toBe(2);
  });
  it('retains Retry-After across failed runs without advancing source cursors',async()=>{
    const f=await fixture();await runScheduledRefresh(f.runner('seed'));
    const previousManifest=await f.remoteFile('manifest.json'),failed=collection('rate-limited');
    failed.receipt.status='failed';failed.receipt.errors=['Synthetic HTTP 429'];
    failed.state=JSON.stringify({sources:{fixture:{page:99}},backoff:{'gp-api.iguopin.com':1796250000}});
    const runner=f.runner('limited',failed);await runner.load();await runner.saveFailure(failed);
    expect(JSON.parse(await f.remoteFile('refresh/state.json'))).toEqual({sources:{fixture:{page:2}},backoff:{'gp-api.iguopin.com':1796250000}});
    expect(await f.remoteFile('manifest.json')).toBe(previousManifest);
    // A fresh checkout must retain a longer existing cooldown, never shorten it.
    const next=f.runner('retry');await next.load();
    await next.saveFailure({...failed,state:JSON.stringify({sources:{fixture:{page:100}},backoff:{'gp-api.iguopin.com':1796240000}})});
    expect(JSON.parse(await f.remoteFile('refresh/state.json'))).toEqual({sources:{fixture:{page:2}},backoff:{'gp-api.iguopin.com':1796250000}});
  });
  it('fails baseline mismatch before any source call',async()=>{
    const f=await fixture();await runScheduledRefresh(f.runner('seed'));
    await writeFile(path.join(f.code,'dist/positions.js'),'window.POSITIONS=[];');
    await expect(runScheduledRefresh(f.runner('new-base'))).rejects.toThrow(/baseline mismatch/i);
    expect(f.calls()).toBe(1);
  });
  it('runs the actual TypeScript entry point and writes a failed artifact before any network when configuration is absent',async()=>{
    const root=await mkdtemp(path.join(tmpdir(),'highjob-scheduler-test-'));roots.push(root);
    const repo=fileURLToPath(new URL('../../',import.meta.url));
    await expect(promisify(execFile)(process.execPath,['--import','tsx','scripts/run-job-refresh.ts'],{cwd:repo,env:{...process.env,GITHUB_REPOSITORY:'',GITHUB_STEP_SUMMARY:'',JOB_REFRESH_ARTIFACTS:root},windowsHide:true})).rejects.toMatchObject({code:1});
    expect(JSON.parse(await readFile(path.join(root,'outcome.json'),'utf8'))).toMatchObject({status:'failed',error:'GITHUB_REPOSITORY is required'});
  });
});
