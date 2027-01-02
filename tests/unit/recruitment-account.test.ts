import { describe, expect, it, vi } from 'vitest';
import { deferred, loadLegacy } from '../characterization/legacy-harness';

const endpoint = 'https://fixture.invalid/rest/v1/';
const draft = {body:'合成项目说明', keywords:'软件测试'};
const command = {
  p_command_id:'00000000-0000-4000-8000-000000000007',
  p_expected_revision:7,
  p_command:{type:'application.add', jobId:'example', batch:'2027'}
};
const session = (id: string) => ({user:{id}, access_token:'synthetic-'+id});
type Session = ReturnType<typeof session> | null;

async function account() {
  let current: Session = session('A');
  let notify: (event: string, next: Session) => void;
  const auth = {
    getSession: async () => ({data:{session:current},error:null}),
    onAuthStateChange(listener: typeof notify) { notify = listener; }
  };
  const window = {
    GAOJIU_CLOUD: {url:'https://fixture.invalid',publishableKey:'public-fixture'},
    supabase: {createClient: () => ({auth})}
  };
  const fetch = vi.fn<(url:string, options:RequestInit) => Promise<Pick<Response,'ok'|'status'|'json'>>>();
  const api = loadLegacy('account-service.js', {window,fetch,AbortSignal}).GaojiuAccount;
  await api.ready();
  return {api, fetch, change(id: string | null) {
    current = id ? session(id) : null;
    notify(id ? 'SIGNED_IN' : 'SIGNED_OUT', current);
  }};
}

describe('招聘简历账号适配', () => {
  it('按当前账号读取必要字段，区分无存档与已有存档，切换后重新绑定账号', async () => {
    const {api,fetch,change} = await account();
    fetch.mockResolvedValueOnce(Response.json([])).mockResolvedValueOnce(Response.json([{...draft,revision:3}]));
    await expect(api.readResume()).resolves.toBeNull();
    change('B');
    await expect(api.readResume()).resolves.toEqual({...draft,revision:3});
    for (const [index,id] of ['A','B'].entries()) {
      const [url,options] = fetch.mock.calls[index]!;
      expect(url).toBe(endpoint+'gaojiu_resumes?select=body,keywords,revision,updated_at&user_id=eq.'+id);
      expect(options).toMatchObject({cache:'no-store',credentials:'omit',headers:{Authorization:'Bearer synthetic-'+id}});
    }
  });

  it.each([0,3])('按版本 %i 保存简历，忽略调用方夹带的账号，兼容对象和单行结果', async revision => {
    const {api,fetch} = await account();
    const saved = {...draft,revision:revision+1};
    fetch.mockResolvedValueOnce(Response.json(revision === 0 ? [saved] : saved));
    await expect(api.saveResume({...draft,user_id:'B',verified:true}, revision)).resolves.toEqual(saved);
    const [url,options] = fetch.mock.calls[0]!;
    expect(url).toBe(endpoint+'rpc/save_gaojiu_resume');
    expect(options).toMatchObject({method:'POST',headers:{Authorization:'Bearer synthetic-A'}});
    expect(JSON.parse(String(options.body))).toEqual({p_body:draft.body,p_keywords:draft.keywords,p_expected_revision:revision});
  });

  it('简历保存遇到版本冲突不重试覆盖，也不向界面泄露数据库详情', async () => {
    const {api,fetch} = await account();
    fetch.mockResolvedValueOnce(Response.json({code:'40001',message:'private-detail'},{status:409}));
    await expect(api.saveResume(draft,3)).rejects.toMatchObject({code:'conflict',message:expect.not.stringContaining('private-detail')});
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('简历响应解析期间切换账号，拒收旧账号正文', async () => {
    const {api,fetch,change} = await account();
    const decoding = deferred<void>(), result = deferred<unknown>();
    fetch.mockResolvedValueOnce({ok:true,status:200,json:async () => {decoding.resolve(); return result.promise;}});
    const pending = api.readResume();
    await decoding.promise;
    change('B');
    result.resolve([{...draft,revision:3}]);
    await expect(pending).rejects.toMatchObject({code:'session'});
  });
});

describe('V3 求职账号调用', () => {
  it.each([
    ['read_job_workspace_v3',{}],
    ['list_job_growth_choices_v3',{}],
    ['mutate_job_workspace_v3',command],
    ['read_job_metrics_v3',{p_month:'2026-11-01'}]
  ] as const)('按签名转发 %s，携带登录会话并禁用缓存', async (name,args) => {
    const {api,fetch} = await account();
    fetch.mockResolvedValueOnce(Response.json({revision:8}));
    await expect(api.graduateRpc(name,args)).resolves.toEqual({revision:8});
    const [url,options] = fetch.mock.calls[0]!;
    expect(url).toBe(endpoint+'rpc/'+name);
    expect(options).toMatchObject({method:'POST',cache:'no-store',credentials:'omit',headers:{Authorization:'Bearer synthetic-A'}});
    expect(JSON.parse(String(options.body))).toEqual(args);
    expect(options.signal).toBeInstanceOf(AbortSignal);
  });

  it.each([
    ['read_growth_v2',{}],
    ['read_job_workspace_v3',{user_id:'B'}],
    ['read_job_metrics_v3',{p_owner:'B'}],
    ['mutate_job_workspace_v3',{p_command:command.p_command,p_expected_revision:7}],
    ['mutate_job_workspace_v3',{...command,owner_domain:'other'}]
  ] as const)('拒绝未声明的端点或参数 %s %j', async (name,args) => {
    const {api,fetch} = await account();
    await expect(api.graduateRpc(name,args)).rejects.toMatchObject({code:'validation'});
    expect(fetch).not.toHaveBeenCalled();
  });

  it('登出时不读取简历或工作区，也不发送任何写入', async () => {
    const {api,fetch,change} = await account();
    change(null);
    await expect(api.readResume()).rejects.toMatchObject({code:'session'});
    await expect(api.saveResume(draft,0)).rejects.toMatchObject({code:'session'});
    await expect(api.graduateRpc('read_job_workspace_v3',{})).rejects.toMatchObject({code:'session'});
    await expect(api.graduateRpc('mutate_job_workspace_v3',command)).rejects.toMatchObject({code:'session'});
    expect(fetch).not.toHaveBeenCalled();
  });

  it('发送前切换身份不会以新账号写旧草稿，也不会错发投递记录', async () => {
    const {api,fetch,change} = await account();
    const resume = api.saveResume(draft,3), application = api.graduateRpc('mutate_job_workspace_v3',command);
    change('B');
    await Promise.all([resume,application].map(request => expect(request).rejects.toMatchObject({code:'session'})));
    expect(fetch).not.toHaveBeenCalled();
  });

  it('投递请求已发出后切换账号，不把迟到回执呈现给新账号', async () => {
    const {api,fetch,change} = await account();
    const sent = deferred<void>(), response = deferred<Response>();
    fetch.mockImplementationOnce(async () => {sent.resolve(); return response.promise;});
    const pending = api.graduateRpc('mutate_job_workspace_v3',command);
    await sent.promise;
    change('B');
    response.resolve(Response.json({revision:8}));
    await expect(pending).rejects.toMatchObject({code:'session'});
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it.each([
    [404,'PT404','conflict'],[409,'PT409','conflict'],[400,'22007','validation'],[403,'42501','session']
  ] as const)('投递写入失败 %i / %s 转为 %s', async (status,code,expected) => {
    const {api,fetch} = await account();
    fetch.mockResolvedValueOnce(Response.json({code},{status}));
    await expect(api.graduateRpc('mutate_job_workspace_v3',command)).rejects.toMatchObject({code:expected});
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('运营月报权限不足单独提示，账号仍然可用', async () => {
    const {api,fetch} = await account();
    fetch.mockResolvedValueOnce(Response.json({code:'42501'},{status:403}));
    await expect(api.graduateRpc('read_job_metrics_v3',{p_month:'2026-11-01'})).rejects.toMatchObject({code:'forbidden'});
    expect(api.user().id).toBe('A');
  });
});
