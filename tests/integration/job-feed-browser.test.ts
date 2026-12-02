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

function openPage(fetcher:typeof fetch,storage=new Map<string,string>(),href='https://example.test/'){
  type Listener=(event:{target:object})=>void;
  const forms=[{}], listeners=new Map<string,Listener[]>(),replace=vi.fn();
  const document={forms,hidden:false,querySelector:()=>null,addEventListener:(name:string,fn:Listener)=>{
    listeners.set(name,[...(listeners.get(name)??[]),fn]);},removeEventListener:()=>{}};
  const context=vm.createContext({console,URL,crypto,TextEncoder,AbortController,setTimeout,clearTimeout,document,
    fetch:fetcher,location:{href,protocol:'https:',replace},history:{state:null},
    localStorage:{getItem:(k:string)=>storage.get(k)??null,setItem:(k:string,v:string)=>storage.set(k,v)},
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
