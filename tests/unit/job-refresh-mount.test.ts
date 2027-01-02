import {createHash} from 'node:crypto';
import {describe,expect,it,vi} from 'vitest';
import {mount,type BoardHost} from '../../src/modules/job-refresh/web/mount';
import {deferred} from '../characterization/legacy-harness';

const catalogue = {roles:[{company:'示例集团',title:'开发',source:'https://example.test/1'}],notices:[{company:'示例集团'}]};
const seed = {version:'1111111111111111',changes:[]};
const fresh = {version:'2222222222222222',changes:[]};
const manifest = {
  schemaVersion:1, version:fresh.version, snapshotCommit:'a'.repeat(40),
  baseFingerprint:createHash('sha256').update(JSON.stringify(catalogue)).digest('hex'),
  generatedAt:'2026-12-15T00:30:00+08:00',
  lastRun:{status:'collected',runId:'test',requests:2,errors:[],
    startedAt:'2026-12-15T00:20:00+08:00',finishedAt:'2026-12-15T00:20:09+08:00'},
};

function page(protocol='https:') {
  const doc = Object.assign(new EventTarget(), {hidden:false,forms:[],querySelector:vi.fn().mockReturnValue(null)});
  const location={protocol,href:protocol+'//fixture.invalid/?a=1#positions',replace:vi.fn(),reload:vi.fn()};
  const history={state:null,replaceState:vi.fn()};
  const localStorage={getItem:vi.fn().mockReturnValue(null),setItem:vi.fn()};
  const fetch=vi.fn<typeof globalThis.fetch>();
  const host={crypto,location,localStorage,history,fetch,POSITIONS:catalogue.roles,RECRUITMENT:catalogue.notices} as unknown as BoardHost;
  const start=()=>mount(host,doc as unknown as Document,seed);
  return {doc,host,location,fetch,history,localStorage,start};
}
describe('招聘岗位自动更新控制器',()=>{
  it.each(['file:','https:'])('非网络页面或后台标签不检查，前台网络页可以重试 %s',async protocol=>{
    const {doc,host,fetch,start}=page(protocol);
    fetch.mockResolvedValue(Response.json({...manifest,version:seed.version}));
    doc.hidden=protocol==='https:';
    const dispose=start();
    await host.JOB_UPDATES_READY;
    await host.checkJobUpdates!();
    expect(fetch).not.toHaveBeenCalled();
    doc.hidden=false;
    await host.checkJobUpdates!();
    expect(fetch).toHaveBeenCalledTimes(protocol==='https:'?1:0);
    expect(host.JOB_UPDATES_VERSION).toBe(seed.version);
    dispose();
  });

  it('并发检查只发一次请求，卸载后迟到的岗位包不能写缓存或触发跳转',async()=>{
    const {host,fetch,start,localStorage,location,history,doc}=page();
    const started=deferred<void>(), response=deferred<Response>();
    fetch.mockResolvedValueOnce(Response.json(manifest)).mockImplementationOnce(()=>{
      started.resolve();
      return response.promise;
    });
    const remove=vi.spyOn(doc,'removeEventListener');
    const dispose=start();
    const check=host.checkJobUpdates!;
    const pending=check();
    await started.promise;
    await check();
    expect(fetch).toHaveBeenCalledTimes(2);
    dispose();
    expect(host.checkJobUpdates).toBeUndefined();
    expect(remove.mock.calls.map(call=>call[0]).sort()).toEqual(['close','input','reset','submit']);
    response.resolve(Response.json(fresh));
    await pending;
    await check();
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(localStorage.setItem).not.toHaveBeenCalled();
    expect(history.replaceState).not.toHaveBeenCalled();
    expect(location.replace).not.toHaveBeenCalled();
    expect(location.reload).not.toHaveBeenCalled();
    expect(host.JOB_UPDATES_VERSION).toBe(seed.version);
  });

  it('编辑投递时暂缓，在离线重试时保留原查询与页面锚点，只切换一次',async()=>{
    const {host,fetch,start,doc,location,localStorage}=page();
    doc.querySelector.mockImplementation((selector:string)=>selector==='#detail[open] .tracker-form'?{}:null);
    fetch.mockResolvedValueOnce(Response.json(manifest)).mockResolvedValueOnce(Response.json(fresh))
      .mockRejectedValue(Error('offline'));
    const dispose=start();
    await host.checkJobUpdates!();
    expect(location.replace).not.toHaveBeenCalled();
    expect(localStorage.setItem).not.toHaveBeenCalled();
    doc.querySelector.mockReturnValue(null);
    await host.checkJobUpdates!();
    await host.checkJobUpdates!();
    expect(location.replace).toHaveBeenCalledExactlyOnceWith('https://fixture.invalid/?a=1&dataVersion=2222222222222222#positions');
    expect(JSON.parse(localStorage.setItem.mock.calls[0]![1])).toMatchObject({snapshot:fresh,generatedAt:manifest.generatedAt});
    dispose();
  });

  it('两种存储都不可写时保持当前页，恢复后才切换，卸载旧实例不删新入口',async()=>{
    const {host,fetch,start,location,localStorage,history}=page();
    localStorage.setItem.mockImplementation(()=>{throw Error('disabled');});
    history.replaceState.mockImplementationOnce(()=>{throw Error('blocked');});
    fetch.mockResolvedValueOnce(Response.json(manifest)).mockResolvedValueOnce(Response.json(fresh))
      .mockRejectedValue(Error('offline'));
    const dispose=start();
    await host.checkJobUpdates!();
    expect(history.replaceState).toHaveBeenCalledOnce();
    expect(location.replace).not.toHaveBeenCalled();
    await host.checkJobUpdates!();
    expect(history.replaceState).toHaveBeenCalledTimes(2);
    expect(location.replace).toHaveBeenCalledOnce();
    const nextDispose=start();
    const nextCheck=host.checkJobUpdates;
    expect(nextCheck).toBeTypeOf('function');
    dispose();
    expect(host.checkJobUpdates).toBe(nextCheck);
    nextDispose();
    expect(host.checkJobUpdates).toBeUndefined();
  });
});
