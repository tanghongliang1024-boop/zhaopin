import {afterEach,describe,expect,test,vi} from 'vitest';
import {deferred,loadLegacy} from '../characterization/legacy-harness';
function bridge(fetcher:(url:string,options:RequestInit)=>Promise<unknown>=async()=>({ok:true,json:async()=>({revision:1})})) {
  let current={user:{id:'A'},access_token:'synthetic-A'},listener:((event:string,session:unknown)=>void)|undefined;
  const fetch=vi.fn(fetcher),timeout=vi.fn(()=>new AbortController().signal);
  const window=Object.assign(new EventTarget(),{GAOJIU_CLOUD:{url:'https://fixture.invalid',publishableKey:'public-test'},supabase:{createClient:()=>({auth:{getSession:async()=>({data:{session:current},error:null}),onAuthStateChange(fn:typeof listener){listener=fn;}}})}}) as EventTarget & Record<string,any>;
  loadLegacy('account-service.js',{window,fetch,AbortSignal:{timeout}});
  return {api:window.GaojiuAccount,fetch,timeout,switchUser(){current={user:{id:'B'},access_token:'synthetic-B'};listener?.('SIGNED_IN',current);}};
}
afterEach(()=>vi.useRealTimers());
describe('V2 public RPC bridge boundaries',()=>{
  test.each([
    ['read_growth_v2',{}],
    ['mutate_growth_v2',{p_command:{type:'test-contract-only'},p_expected_revision:1,p_command_id:'synthetic-command',p_privacy_consent:true}],
    ['list_growth_history_v2',{p_anchor_revision:8,p_before_revision:6,p_limit:20}],
    ['get_growth_snapshot_v2',{p_revision:3}],
  ])('forwards only %s and its exact declared arguments',async(name,args)=>{
    const b=bridge();await b.api.ready();await b.api.growthV2Rpc(name,args);
    expect(b.fetch.mock.calls[0]?.[0]).toBe(`https://fixture.invalid/rest/v1/rpc/${name}`);
    expect(JSON.parse(String(b.fetch.mock.calls[0]?.[1].body))).toEqual(args);expect(b.timeout).toHaveBeenCalledWith(15000);
  });
  test.each([
    ['save_growth_profile',{}],['../../admin',{}],['read_growth_v2',{user_id:'B'}],['read_growth_v2',{p_owner:'B'}],['get_growth_snapshot_v2',{p_revision:1,extra:1}],['read_growth_v2',[]],[['read_growth_v2'],{}],
  ])('rejects undeclared endpoint or argument without network access: %s %j',async(name,args)=>{
    const b=bridge();await b.api.ready();await expect(b.api.growthV2Rpc(name,args)).rejects.toMatchObject({code:'validation'});expect(b.fetch).not.toHaveBeenCalled();
  });
  test('rejects a late V2 response after account changes',async()=>{
    const gate=deferred<unknown>(),started=deferred<void>();const b=bridge(async()=>{started.resolve();return gate.promise;});await b.api.ready();
    const pending=b.api.growthV2Rpc('read_growth_v2',{});await started.promise;b.switchUser();gate.resolve({ok:true,json:async()=>({private:'A'})});
    await expect(pending).rejects.toMatchObject({code:'session'});
  });
  test.each(['consent','upgrade_required','limit','not_found','validation','conflict'])('maps the safe business hint %s without revealing internal detail',async hint=>{
    const b=bridge(async()=>({ok:false,status:400,json:async()=>({code:'P0001',hint,message:'internal-private-database-message',details:'internal-private-details'})}));await b.api.ready();
    const result=await b.api.growthV2Rpc('read_growth_v2',{}).catch((error:Error&{code:string})=>error);
    expect(result.code).toBe(hint);expect(result.message).not.toContain('internal-private');
  });
  test('unrecognised server errors use network rather than exposing arbitrary server hints',async()=>{
    const b=bridge(async()=>({ok:false,status:500,json:async()=>({code:'P0001',hint:'<script>private</script>',message:'internal-private'})}));await b.api.ready();
    await expect(b.api.growthV2Rpc('read_growth_v2',{})).rejects.toMatchObject({code:'network'});
  });
  test('the complete V2 operation deadline uses the declared network error code',async()=>{
    vi.useFakeTimers();const b=bridge(()=>new Promise(()=>{}));await b.api.ready();
    const pending=b.api.growthV2Rpc('read_growth_v2',{});const rejected=expect(pending).rejects.toMatchObject({code:'network'});
    await vi.advanceTimersByTimeAsync(15000);await rejected;
  });
});
