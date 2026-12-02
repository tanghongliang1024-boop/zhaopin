import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import vm from 'node:vm';
import { expect, it, vi } from 'vitest';

const source='https://www.iguopin.com/job/detail?id=101';
const roles=[{company:'招聘单位',title:'软件测试',source,unit:'本部'}], notices=[{company:'招聘单位'}];
const sha=createHash('sha256').update(JSON.stringify({roles,notices})).digest('hex');
const seed={version:'1111111111111111',changes:[{key:['招聘单位',source],data:{title:'测试工程师'}}]};
const fresh={version:'2222222222222222',changes:[{key:['招聘单位',source],data:{sourceStatus:'closed'}}]};
const manifest={schemaVersion:1,version:fresh.version,snapshotCommit:'b'.repeat(40),baseFingerprint:sha,
  generatedAt:'2026-12-03T00:30:00+08:00',lastRun:{status:'collected',runId:'r1',requests:2,errors:[],
    startedAt:'2026-12-03T00:20:00+08:00',finishedAt:'2026-12-03T00:20:10+08:00'}};

function openPage(fetcher:typeof fetch,storage=new Map<string,string>(),href='https://example.test/',
    options:{storageBlocked?:boolean;historyState?:unknown}={}){
  type Listener=(event:{target:object})=>void;
  const forms=[{}], listeners=new Map<string,Listener[]>(),replace=vi.fn();
  const document={forms,hidden:false,querySelector:()=>null,addEventListener:(name:string,fn:Listener)=>{
    listeners.set(name,[...(listeners.get(name)??[]),fn]);},removeEventListener:()=>{}};
  const location={href,protocol:'https:',replace,reload:vi.fn()};
  const history={state:options.historyState,replaceState(state:unknown,_title:string,url:string){history.state=state;location.href=url;}};
  const context=vm.createContext({console,URL,crypto,TextEncoder,AbortController,setTimeout,clearTimeout,document,
    fetch:fetcher,location,history,
    localStorage:{getItem:(k:string)=>storage.get(k)??null,setItem:(k:string,v:string)=>{
      if(options.storageBlocked)throw Error('Storage disabled');storage.set(k,v);}},
    POSITIONS:structuredClone(roles),RECRUITMENT:structuredClone(notices)});
  context.window=context;
  vm.runInContext(readFileSync('dist/job-snapshot-client.js','utf8'),context);
  const loader=readFileSync('dist/updates.js','utf8').replace(/^  const seed = .*;\r?$/m,()=>'  const seed = '+JSON.stringify(seed)+';');
  vm.runInContext(loader,context);
  return {context,storage,replace,dispatch:(e:string,target:object)=>listeners.get(e)?.forEach(fn=>fn({target})),form:forms[0]!};
}
const ok=(v:unknown)=>new Response(JSON.stringify(v),{status:200});

it('reads the shared manifest, keeps edits and installs the complete new revision on reload',async()=>{
  const fetcher=vi.fn<typeof fetch>().mockResolvedValueOnce(ok(manifest)).mockResolvedValueOnce(ok(fresh));
  const page=openPage(fetcher); await page.context.JOB_UPDATES_READY;
  expect(page.context.POSITIONS[0].title).toBe('测试工程师');
  page.dispatch('input',{form:page.form}); await page.context.checkJobUpdates();
  expect(fetcher.mock.calls[0]?.[0]).toBe('https://raw.githubusercontent.com/tanghongliang1024-boop/zhaopin/job-data/manifest.json');
  expect(page.replace).not.toHaveBeenCalled();expect(page.context.JOB_UPDATES_VERSION).toBe(seed.version);
  page.dispatch('reset',page.form);await vi.waitFor(()=>expect(page.replace).toHaveBeenCalledTimes(1));
  const offline=vi.fn<typeof fetch>().mockRejectedValue(new Error('offline'));
  const restored=openPage(offline,page.storage,page.replace.mock.calls[0]![0]);
  await restored.context.JOB_UPDATES_READY;await restored.context.checkJobUpdates();
  expect(restored.context.JOB_UPDATES_VERSION).toBe(fresh.version);
  expect(restored.context.POSITIONS[0]).toMatchObject({title:'软件测试',sourceStatus:'closed'});
});

it('starts with the embedded revision and leaves it intact after a network error',async()=>{
  const page=openPage(vi.fn<typeof fetch>().mockRejectedValue(new Error('offline')));
  await page.context.JOB_UPDATES_READY;await page.context.checkJobUpdates();
  expect(page.context.JOB_UPDATES_VERSION).toBe(seed.version);expect(page.replace).not.toHaveBeenCalled();
});

it('keeps a newer closed job when the CDN points back to an older open revision',async()=>{
  const open={version:'3333333333333333',changes:[{key:['招聘单位',source],data:{sourceStatus:'open'}}]};
  const key='xiangqi:verified-job-updates:'+seed.version;
  const storage=new Map([[key,JSON.stringify({baseFingerprint:sha,snapshot:fresh,generatedAt:'2026-12-05T00:00:00Z'})]]);
  const older={...manifest,version:open.version,generatedAt:'2026-12-04T00:00:00Z'};
  const fetcher=vi.fn<typeof fetch>().mockResolvedValueOnce(ok(older)).mockResolvedValueOnce(ok(open));
  const page=openPage(fetcher,storage);await page.context.JOB_UPDATES_READY;
  expect(page.context.POSITIONS[0].sourceStatus).toBe('closed');await page.context.checkJobUpdates();
  expect(fetcher).toHaveBeenCalledTimes(1);expect(page.replace).not.toHaveBeenCalled();
  expect(JSON.parse(storage.get(key)!).snapshot.version).toBe(fresh.version);
});

it('advances the watermark on a repeated content version and keeps it after reload',async()=>{
  const key='xiangqi:verified-job-updates:'+seed.version;
  const early='2026-12-03T00:00:00Z',middle='2026-12-04T00:00:00Z',later='2026-12-05T00:00:00Z';
  const storage=new Map([[key,JSON.stringify({baseFingerprint:sha,snapshot:fresh,generatedAt:early})]]);
  const repeated=vi.fn<typeof fetch>().mockResolvedValueOnce(ok({...manifest,generatedAt:later}));
  const page=openPage(repeated,storage);await page.context.JOB_UPDATES_READY;await page.context.checkJobUpdates();
  expect(page.replace).not.toHaveBeenCalled();expect(repeated).toHaveBeenCalledTimes(1);
  expect(JSON.parse(storage.get(key)!).generatedAt).toBe(later);
  const other={...fresh,version:'4444444444444444'};
  const fetcher=vi.fn<typeof fetch>().mockResolvedValueOnce(ok({...manifest,version:other.version,generatedAt:middle}))
    .mockResolvedValueOnce(ok({...manifest,version:other.version,generatedAt:'2026-12-06T00:00:00Z'})).mockResolvedValueOnce(ok(other));
  const restored=openPage(fetcher,storage);await restored.context.JOB_UPDATES_READY;await restored.context.checkJobUpdates();
  expect(restored.replace).not.toHaveBeenCalled();await restored.context.checkJobUpdates();
  expect(fetcher).toHaveBeenCalledTimes(3);expect(restored.replace).toHaveBeenCalledOnce();
  expect(JSON.parse(storage.get(key)!).snapshot.version).toBe(other.version);
});

it('retains a same-version watermark in history on a URL without dataVersion when storage is blocked',async()=>{
  const timestamp='2026-12-06T00:00:00Z';
  const initial=vi.fn<typeof fetch>().mockResolvedValueOnce(ok({...manifest,version:seed.version,generatedAt:timestamp}));
  const page=openPage(initial,undefined,undefined,{storageBlocked:true});
  await page.context.JOB_UPDATES_READY;await page.context.checkJobUpdates();
  expect(page.context.history.state.jobUpdate.generatedAt).toBe(timestamp);
  expect(page.context.location.href).toBe('https://example.test/');expect(page.replace).not.toHaveBeenCalled();
  const fetcher=vi.fn<typeof fetch>().mockResolvedValueOnce(ok(manifest));
  const restored=openPage(fetcher,undefined,undefined,{storageBlocked:true,historyState:page.context.history.state});
  await restored.context.JOB_UPDATES_READY;await restored.context.checkJobUpdates();
  expect(fetcher).toHaveBeenCalledTimes(1);expect(restored.replace).not.toHaveBeenCalled();
  expect(restored.context.JOB_UPDATES_VERSION).toBe(seed.version);
});

it('can install an already verified pending snapshot after the tab becomes visible while offline',async()=>{
  const fetcher=vi.fn<typeof fetch>();
  const page=openPage(fetcher);
  fetcher.mockResolvedValueOnce(ok(manifest)).mockImplementationOnce(async()=>{
    page.context.document.hidden=true;return ok(fresh);
  }).mockRejectedValueOnce(new Error('offline'));
  await page.context.JOB_UPDATES_READY;await page.context.checkJobUpdates();
  expect(page.replace).not.toHaveBeenCalled();
  page.context.document.hidden=false;await page.context.checkJobUpdates();
  expect(page.replace).toHaveBeenCalledOnce();
  expect(JSON.parse(page.storage.get('xiangqi:verified-job-updates:'+seed.version)!).generatedAt).toBe(manifest.generatedAt);
});

it('preserves a newer cached revision written by another tab while this tab downloads an older one',async()=>{
  const key='xiangqi:verified-job-updates:'+seed.version;
  const storage=new Map([[key,JSON.stringify({snapshot:seed,baseFingerprint:sha,generatedAt:'2026-12-01T00:00:00Z'})]]);
  const latest={...fresh,version:'5555555555555555'};
  const latestEntry={snapshot:latest,baseFingerprint:sha,generatedAt:'2026-12-05T00:00:00Z'};
  const fetcher=vi.fn<typeof fetch>().mockResolvedValueOnce(ok(manifest)).mockImplementationOnce(async()=>{
    storage.set(key,JSON.stringify(latestEntry));return ok(fresh);
  });
  const slow=openPage(fetcher,storage);await slow.context.JOB_UPDATES_READY;await slow.context.checkJobUpdates();
  expect(JSON.parse(storage.get(key)!)).toEqual(latestEntry);
  expect(slow.replace).toHaveBeenCalledWith('https://example.test/?dataVersion='+latest.version);
  const restored=openPage(vi.fn<typeof fetch>(),storage,slow.replace.mock.calls[0]![0]);
  await restored.context.JOB_UPDATES_READY;expect(restored.context.JOB_UPDATES_VERSION).toBe(latest.version);
});
