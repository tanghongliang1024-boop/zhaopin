import { describe, expect, test, vi } from 'vitest';
import { deferred, loadLegacy, MemoryStorage } from '../characterization/legacy-harness';

type Session={user:{id:string;email:string};access_token:string};
const session=(id:string):Session=>({user:{id,email:`${id}@example.test`},access_token:`synthetic-token-${id}`});
const success=(body:unknown={revision:1})=>({ok:true,status:200,json:async()=>body});
function bridge(fetcher:(url:string,options:RequestInit)=>Promise<unknown> = async()=>success()) {
  let current:Session|null=session('A'), listener:((_event:string,next:Session|null)=>void)|undefined;
  const timeoutController=new AbortController();
  const timeout=vi.fn((_ms:number)=>timeoutController.signal);
  const getSession=vi.fn(async()=>({data:{session:current},error:null}));
  const sdk={createClient:vi.fn(()=>({auth:{getSession,onAuthStateChange(fn:typeof listener){listener=fn;}}}))};
  const window=Object.assign(new EventTarget(),{GAOJIU_CLOUD:{url:'https://synthetic-api.invalid',publishableKey:'synthetic-public-key',journeyUrl:'https://synthetic-journey.invalid/api/journey/v4'},supabase:sdk}) as EventTarget & Record<string,any>;
  const fetch=vi.fn(fetcher);
  loadLegacy('account-service.js',{window,fetch,crypto,AbortSignal:{timeout}});
  return {window,api:window.GaojiuAccount,fetch,timeout,timeoutController,getSession,switchUser(id:string|null){current=id?session(id):null;listener?.('SIGNED_IN',current);}};
}

describe('actual account-service adapter with injected SDK and fetch; not server-auth proof',()=>{
  test.each([true,false])('an archive outage keeps ordinary identity usable, including first choice (existing=%s)',async existing=>{
    const key='gaojiu:portal:1',draft='gaojiu:admissions-plans:1',saves:unknown[]=[];
    let unavailable=true,archiveWrites=0;
    let row=existing?{choice_key:key,value:{identity:'careers'},revision:2}:null;
    const b=bridge(async(url,options)=>{
      if(url.includes('synthetic-journey.invalid')){
        const body=JSON.parse(String(options.body));
        if(body.op==='legacy.save')archiveWrites++;
        return unavailable?{ok:false,status:503,json:async()=>({})}:success(body.op==='legacy.read'?{choices:[]}:{revision:1});
      }
      if(url.includes('rpc/save_gaojiu_choice')){
        const body=JSON.parse(String(options.body));saves.push(body);
        row={choice_key:key,value:body.p_value,revision:body.p_expected_revision+1};
        return success(row.revision);
      }
      return success(row?[row]:[]);
    });
    const options={window:b.window,document:new EventTarget(),localStorage:new MemoryStorage(),navigator:{onLine:true}};
    const choices=loadLegacy('choices.js',options).GaojiuChoices;
    const identity=loadLegacy('identity.js',options).GaojiuIdentity;
    choices.connect(b.api);
    try {
      await choices.refresh();
      expect(identity.state()).toMatchObject({canChoose:true,identity:existing?'careers':null});
      expect(choices.status()).toMatchObject({loaded:false,phase:'error'});
      identity.choose('admissions');choices.setItem(draft,JSON.stringify(['本机草稿']));
      await choices.refresh();
      expect(saves).toEqual([{p_key:key,p_value:{identity:'admissions'},p_expected_revision:existing?2:0}]);
      expect(archiveWrites).toBe(0);
      unavailable=false;
      await choices.refresh();
      expect(archiveWrites).toBe(1);
      expect(choices.status()).toMatchObject({loaded:true,phase:'synced'});
    } finally {b.switchUser(null);}
  });
  test('published policy is read anonymously with only the public project key; absence or outage restores baseline',async()=>{
    const record={id:'released',ruleVersion:'reviewed1',phase:'admissions',weights:{P:10,C:20,S:55,R:15}};
    const b=bridge(async()=>success({admissions:record,study:null,career:null}));await b.api.ready();b.switchUser(null);
    expect((await b.api.journeyPolicy()).admissions).toEqual(record);
    expect(b.fetch.mock.calls[0]?.[0]).toBe('https://synthetic-api.invalid/rest/v1/rpc/read_journey_policy_v4');
    expect(b.fetch.mock.calls[0]?.[1]?.headers).toEqual({apikey:'synthetic-public-key','Content-Type':'application/json'});
    expect(await bridge(async()=>{throw Error('offline')}).api.journeyPolicy()).toEqual({admissions:null,study:null,career:null});
  });
  test('reads current feature flags without an account and keeps private credentials off that request',async()=>{
    const enabled={recommendations:true,transfer:false,schoolReports:true,notifications:false};
    const b=bridge(async()=>success(enabled));await b.api.ready();b.switchUser(null);
    expect(await b.api.journeyFeatures()).toEqual(enabled);
    const [url,options]=b.fetch.mock.calls[0]!;
    expect(url.endsWith('/api/journey/v4/features')).toBe(true);
    expect(options.credentials).toBe('omit');expect(options.headers).toBeUndefined();
    const failed=bridge(async()=>{throw Error('offline');});
    expect(await failed.api.journeyFeatures()).toEqual({recommendations:false,transfer:false,schoolReports:false,notifications:false});
  });
  test('reads three isolated admissions keys alongside paginated ordinary choices; saves a draft only to the admissions service',async()=>{
    const key='gaojiu:admissions-plans:1',draft={choice_key:key,value:['my draft'],revision:3};
    const ordinary={choice_key:'xiangqi:bookmarks:1',value:[],revision:1};
    const b=bridge(async(url,options)=>{
      if(url.startsWith('https://synthetic-journey.invalid/')){
        const envelope=JSON.parse(String(options.body));
        return success(envelope.op==='legacy.read'?{choices:[draft]}:{revision:4});
      }
      return success([ordinary]);
    });
    await b.api.ready();
    expect(await b.api.readChoices('A')).toEqual(expect.arrayContaining([draft,ordinary]));
    expect(await b.api.saveChoice(key,['changed'],3,'A')).toBe(4);
    const request=b.fetch.mock.calls.at(-1)!;
    expect(request[0]).toContain('synthetic-journey.invalid');
    expect(JSON.parse(String(request[1].body))).toMatchObject({op:'legacy.save',key,value:['changed'],expectedRevision:3,commandId:expect.stringMatching(/^[0-9a-f-]{36}$/)});
    const oldQuery=new URL(b.fetch.mock.calls.find(([url])=>url.includes('gaojiu_choices?'))![0]).searchParams;
    expect(oldQuery.get('choice_key')).toContain('not.in.');
    await expect(b.api.saveChoice(key,[],3,'B')).rejects.toMatchObject({code:'session'});
  });
  test('binds V4 ownership before waiting for account readiness',async()=>{
    const b=bridge();await b.api.ready();
    const result=b.api.journeyV4({op:'read',domain:'career'});b.switchUser('B');
    await expect(result).rejects.toMatchObject({code:'session'});expect(b.fetch).not.toHaveBeenCalled();
  });
  test('V4 uses its configured service and rejects a late private response after switching accounts',async()=>{
    const network=deferred<unknown>(),started=deferred<void>();
    const b=bridge(async()=>{started.resolve();return network.promise;});await b.api.ready();
    const operation=b.api.journeyV4({op:'read',domain:'admissions'});
    await started.promise;
    const [url,options]=b.fetch.mock.calls[0]!;
    expect(url).toBe('https://synthetic-journey.invalid/api/journey/v4');
    expect(options).toMatchObject({method:'POST',cache:'no-store',credentials:'omit',redirect:'error',headers:{Authorization:'Bearer synthetic-token-A'}});
    expect(JSON.parse(String(options.body))).toEqual({op:'read',domain:'admissions'});
    b.switchUser('B');network.resolve(success({privateValue:'A'}));
    await expect(operation).rejects.toMatchObject({code:'session'});
  });
  test('V4 denies logged-out requests and distinguishes school permission from an expired session',async()=>{
    const b=bridge(async()=>({ok:false,status:403,json:async()=>({code:'forbidden'})}));
    await b.api.ready();await expect(b.api.journeyV4({op:'report',audience:'school',period:'2027'})).rejects.toMatchObject({code:'forbidden'});
    b.switchUser(null);await expect(b.api.journeyV4({op:'read',domain:'career'})).rejects.toMatchObject({code:'session'});
    expect(b.fetch).toHaveBeenCalledTimes(1);
  });
  test('FR-005/006 sends only the defined growth RPC arguments and binds the authenticated session',async()=>{
    const b=bridge();await b.api.ready();
    await b.api.readGrowth();await b.api.saveGrowth({stage:'university'},7,true);await b.api.deleteGrowth(8);
    expect(b.fetch.mock.calls.map(([url])=>url)).toEqual([
      'https://synthetic-api.invalid/rest/v1/rpc/read_growth_profile',
      'https://synthetic-api.invalid/rest/v1/rpc/save_growth_profile',
      'https://synthetic-api.invalid/rest/v1/rpc/delete_growth_profile',
    ]);
    expect(b.fetch.mock.calls.map(([,options])=>JSON.parse(String(options.body)))).toEqual([{}, {p_profile:{stage:'university'},p_expected_revision:7,p_privacy_consent:true},{p_expected_revision:8}]);
    for(const [,options] of b.fetch.mock.calls){expect(options.credentials).toBe('omit');expect(options.cache).toBe('no-store');expect(options.headers).toEqual(expect.objectContaining({Authorization:'Bearer synthetic-token-A'}));}
  });
  test.each([undefined,false,'true',1])('FR-006 does not invent affirmative privacy consent from %j',async consent=>{
    const b=bridge();await b.api.ready();await b.api.saveGrowth({},0,consent);
    expect(JSON.parse(String(b.fetch.mock.calls[0]?.[1].body))).toEqual({p_profile:{},p_expected_revision:0,p_privacy_consent:false});
  });
  test.each([[401,'','session'],[403,'','session'],[500,'40001','conflict'],[400,'22023','validation'],[400,'22007','validation'],[400,'22008','validation'],[503,'','cloud']] as const)
  ('FR-017 maps HTTP %s / database %s to %s without returning a successful record',async(status,code,expected)=>{
    const b=bridge(async()=>({ok:false,status,json:async()=>({code,message:'synthetic internal detail'})}));await b.api.ready();
    await expect(b.api.saveGrowth({},0,true)).rejects.toMatchObject({code:expected});
  });
  test('FR-006 does not issue a private request after logout',async()=>{
    const b=bridge();await b.api.ready();b.switchUser(null);
    await expect(b.api.readGrowth()).rejects.toMatchObject({code:'session'});expect(b.fetch).not.toHaveBeenCalled();
  });
  test('FR-017 rejects an A network response after switching to B',async()=>{
    const network=deferred<unknown>(),started=deferred<void>();const b=bridge(async()=>{started.resolve();return network.promise;});await b.api.ready();
    const operation=b.api.readGrowth();await started.promise;b.switchUser('B');network.resolve(success({privateValue:'A-secret'}));
    await expect(operation).rejects.toMatchObject({code:'session'});expect(b.api.user().id).toBe('B');
  });
  test('FR-017 also rejects A data when account changes while response JSON is decoding',async()=>{
    const body=deferred<unknown>(),started=deferred<void>();const b=bridge(async()=>({ok:true,status:200,json:async()=>{started.resolve();return body.promise;}}));await b.api.ready();
    const operation=b.api.readGrowth();await started.promise;b.switchUser('B');body.resolve({privateValue:'A-secret'});
    await expect(operation).rejects.toMatchObject({code:'session'});
  });
  test.each(['readGrowth','saveGrowth','deleteGrowth'] as const)('NFR-001 %s has a 15-second AbortSignal',async method=>{
    const b=bridge();await b.api.ready();
    await (method==='readGrowth'?b.api.readGrowth():method==='saveGrowth'?b.api.saveGrowth({},0,true):b.api.deleteGrowth(0));
    expect(b.timeout).toHaveBeenCalledWith(15000);expect(b.fetch.mock.calls[0]?.[1].signal).toBe(b.timeoutController.signal);
  });
  test('NFR-001 timeout aborts an in-flight operation instead of reporting a saved record',async()=>{
    const started=deferred<void>();const b=bridge(async(_url,options)=>{
      started.resolve();
      if(!options.signal)return success();
      return new Promise((_resolve,reject)=>options.signal?.addEventListener('abort',()=>reject(options.signal?.reason),{once:true}));
    });await b.api.ready();
    const operation=b.api.saveGrowth({},0,true);await started.promise;
    const rejection=expect(operation).rejects.toBeDefined();
    b.timeoutController.abort(new DOMException('Synthetic 15-second timeout','TimeoutError'));await rejection;
  });
});

test('V3 distinguishes paused writes from connection failures so withdrawal remains available',async()=>{
  const b=bridge(async()=>({ok:false,status:503,json:async()=>({code:'PT503',message:'Writes paused'})}));
  await b.api.ready();
  await expect(b.api.graduateRpc('mutate_job_workspace_v3',{p_command_id:'synthetic',p_expected_revision:0,p_command:{type:'application.add'}})).rejects.toMatchObject({code:'paused'});
});

test.each(['A',null] as const)('growth RPC started as %s never runs under a subsequent session',async initial=>{
  const b=bridge();await b.api.ready();
  b.switchUser(initial);
  const request=b.api.growthV2Rpc('get_growth_snapshot_v2',{p_revision:4});
  b.switchUser('B');
  await expect(request).rejects.toMatchObject({code:'session'});
  expect(b.fetch).not.toHaveBeenCalled();
});
