import {afterEach, describe, expect, it, vi} from 'vitest';
import {createRequire} from 'node:module';
import {EventEmitter} from 'node:events';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

const load = createRequire(import.meta.url);
const base = 'http://sheet.test/';
type Row = {visit: number; file: string; sha256?: string};
type Audit = {visit:number; finish(paths: string[]):Promise<void>; drain():Promise<void>};
const watch: (page:EventEmitter, options:{
  base:string; responses:Row[]; errors:string[]; timeout:number
})=>Audit = load('../voluntary-responses.cjs');

function fixture() {
  const frame = {};
  const page = Object.assign(new EventEmitter(), {mainFrame: () => frame});
  const responses: Row[] = [], errors: string[] = [];
  const transfer = watch(page, {base, responses, errors, timeout:1000});
  const send = (file:string, nav=false) => {
    const url = () => base + (nav ? '' : file);
    const request = {url, isNavigationRequest:() => nav, frame:() => frame,
      failure:() => ({errorText:'net::ERR_CONNECTION_RESET'})};
    page.emit('request',request);
    return {
      fail:() => page.emit('requestfailed', request),
      reply: (body=async () => readFileSync('dist/'+file),status=200,worker=false) =>
        page.emit('response', {url, request:()=>request, fromServiceWorker:()=>worker, status:()=>status, body})
    };
  };
  const open = () => send('index.html',true).reply();
  open();
  return {page,send,open,transfer,errors,responses};
}

// A checkpoint in the promised chain, without a sleep or a network race.
function observe(work:Promise<void>) {
  let state='pending';
  const settled=work.then(()=>{state='passed'},()=>{state='rejected'});
  return {settled, state:()=>state};
}
const turn = () => new Promise<void>(resolve=>setImmediate(resolve));
const required = ['index.html','voluntary.css'];
const css = readFileSync('dist/voluntary.css');
const digest = createHash('sha256').update(css).digest('hex');

describe('志愿表每次真实刷新前完成本页传输核验', () => {
  afterEach(() => vi.useRealTimers());
  it('请求已发出，响应头到达前不得放行，包括必需清单外的文件', async () => {
    const {send,transfer,responses}=fixture();
    const extra=send('exam-years.js');
    send('voluntary.css').reply();
    const wait=observe(transfer.finish(required));
    await turn();
    expect(wait.state()).toBe('pending');
    extra.reply();
    await wait.settled;
    expect(wait.state()).toBe('passed');
    expect(responses.find(r=>r.file==='voluntary.css')?.sha256).toBe(digest);
  });
  it('尚未发起的必需请求须在本轮出现并校验其响应体',async()=>{
    const {send,transfer}=fixture();
    const wait=observe(transfer.finish(required));
    await turn();
    expect(wait.state()).toBe('pending');
    send('voluntary.css').reply();
    await wait.settled;
    expect(wait.state()).toBe('passed');
  });
  it('读取期间请求增加，先到达的响应完成不能抢先放行',async()=>{
    const {send,transfer,responses}=fixture();
    let release!: (b: typeof css)=>void;
    send('voluntary.css').reply(()=>new Promise<typeof css>(resolve=>{release=resolve}));
    const wait=observe(transfer.finish(required));
    await turn();
    expect(wait.state()).toBe('pending');
    const next=send('exam-years.js');
    release(css);
    await turn();
    expect(wait.state()).toBe('pending');
    next.reply();
    await wait.settled;
    expect(wait.state()).toBe('passed');
    expect(responses.map(r=>r.visit)).toEqual([1,1,1]);
  });
  it('第二页不能沿用第一页的摘要，空表可不依赖专业目录',async()=>{
    const {send,transfer,open}=fixture();
    send('voluntary.css').reply();
    await transfer.finish(required);
    open();
    const wait=observe(transfer.finish(required));
    await turn();
    expect(wait.state()).toBe('pending');
    send('voluntary.css').reply();
    await wait.settled;
    expect(wait.state()).toBe('passed');
    open();
    await transfer.finish(['index.html']);
    expect(transfer.visit).toBe(3);
  });
  it('缺项到时应列出失败页面和具体文件',async()=>{
    vi.useFakeTimers({toFake:['setTimeout','clearTimeout']});
    const {transfer}=fixture();
    const rejected=expect(transfer.finish(required)).rejects.toThrow(/1.*voluntary\.css/);
    await Promise.all([rejected,vi.advanceTimersByTimeAsync(1000)]);
    expect(vi.getTimerCount()).toBe(0);
  });
  it('未收到成功响应时保留浏览器原始失败',async()=>{
    const {send,transfer}=fixture();
    const extra=send('exam-years.js');
    const done=expect(transfer.finish(['index.html'])).rejects.toThrow(/ERR_CONNECTION_RESET/);
    extra.fail();
    await done;
  });
  it('上一页尚未读完就进入新文档，不能把两次请求合并',async()=>{
    const {transfer,open,send}=fixture();
    const first=send('voluntary.css');
    const done=expect(transfer.finish(required)).rejects.toThrow(/navigation/);
    open();
    first.reply();
    await done;
  });
  it('必需文件的重复响应不能掩盖缺项，也不能重复计数',async()=>{
    const {send,transfer}=fixture();
    send('voluntary.css').reply();
    send('voluntary.css').reply();
    await expect(transfer.finish(required)).rejects.toThrow(/duplicate.*voluntary\.css/);
  });
  it('未读完的响应体到时应报错且不能记为有摘要',async()=>{
    vi.useFakeTimers({toFake:['setTimeout','clearTimeout']});
    const {send,transfer,responses}=fixture();
    let release!: (b: typeof css)=>void;
    send('voluntary.css').reply(()=>new Promise<typeof css>(resolve=>{release=resolve}));
    const rejected=expect(transfer.finish(required)).rejects.toThrow(/1.*voluntary\.css/);
    await Promise.all([rejected,vi.advanceTimersByTimeAsync(1000)]);
    expect(responses.find(row=>row.file==='voluntary.css')?.sha256).toBeUndefined();
    release(css);
    await transfer.drain();
  });
  it('未读完响应时关闭标签会立即中止，不等超时',async()=>{
    const {send,transfer,page}=fixture();
    send('voluntary.css');
    const done=expect(transfer.finish(required)).rejects.toThrow(/closed.*visit 1/);
    page.emit('close');
    await done;
  });
  it.each([
    ['出错状态码',()=>Promise.resolve(css),404,false],
    ['缓存来自 Service Worker',()=>Promise.resolve(css),200,true],
    ['内容摘要错误',()=>Promise.resolve(Buffer.from('changed')),200,false],
    ['无法读取上一个文档',()=>Promise.reject(new Error('document discarded')),200,false]
  ] as const)('%s 时不放行',async(_,body,status,worker)=>{
    const {send,transfer,errors}=fixture();
    send('voluntary.css').reply(body,status,worker);
    await expect(transfer.finish(required)).rejects.toThrow();
    await transfer.drain();
    expect(errors).toHaveLength(1);
  });
});

describe('每次查看志愿表所需的静态文件',()=>{
  const files=(s:string)=>({file:s+'.json',year:Number(s.substring(0,4)),type:s.split('-')[1]});
  const fixture={provinces:[
    {province:'江西',files:[files('2026-plan-36')]},
    {province:'湖南',files:['2026-plan-1','2026-plan-2','2026-rank','2026-admission',
      '2026-rule','2025-plan','2025-admission','2025-rank','2024-plan','2024-admission','2024-rank','2023-plan'].map(files)}
  ]};
  const core=['index.html','voluntary.js','voluntary.css','simulation.js','admissions.js'];
  const current=[...core,'admissions-db/simulation-index.json','admissions-db/2026-plan-1.json',
    'admissions-db/2026-plan-2.json','admissions-db/2026-rank.json','admissions-db/2026-admission.json'];
  const full=[...current,...['2025-plan','2025-admission','2025-rank','2024-plan','2024-admission','2024-rank']
    .map(f=>'admissions-db/'+f+'.json')];
  const requiredFiles:(manifest:unknown,scope:string)=>string[] = load('../voluntary-responses.cjs').requiredFiles;
  it.each([['history',full],['current',current],['empty',core]] as const)('%s 视图的清单与分片', (scope,expected)=>{
    expect(requiredFiles(fixture,scope).sort()).toEqual([...expected].sort());
  });
  it('没有目标省、缺少历史年份或发生未知模式时拒绝验收',()=>{
    expect(()=>requiredFiles({provinces:[]},'current')).toThrow(/湖南/);
    expect(()=>requiredFiles(fixture,'typo')).toThrow(/scope/);
    const incomplete={provinces:[{province:'湖南',files:fixture.provinces[1]!.files.filter(f=>f.file!=='2024-rank.json')}]};
    expect(()=>requiredFiles(incomplete,'history')).toThrow(/2024.*rank/);
  });
});
