import { afterEach, describe, expect, test, vi } from 'vitest';
import { deferred, loadLegacy } from '../characterization/legacy-harness';

type Session = {user:{id:string;email:string};access_token:string};
const makeSession=(id:string):Session=>({user:{id,email:`${id}@example.test`},access_token:`synthetic-${id}`});
function setup() {
  let current:Session|null=null, notify:((event:string,session:Session|null)=>void)|undefined;
  const auth={
    getSession:vi.fn(async()=>({data:{session:current},error:null})),
    onAuthStateChange:vi.fn((listener:typeof notify)=>{notify=listener;}),
    resend:vi.fn(async(_args:unknown)=>({data:{},error:null as null|{code:string}})),
    resetPasswordForEmail:vi.fn(async(_email:string,_args:unknown)=>({data:{},error:null as null|{code:string}})),
    updateUser:vi.fn(async(_args:unknown)=>({data:{user:current?.user},error:null as null|{code:string}})),
    signUp:vi.fn(async(_args:unknown)=>({data:{session:null},error:null as null|{status:number;message:string;code?:string}})),
  };
  const window=Object.assign(new EventTarget(),{GAOJIU_CLOUD:{url:'https://synthetic.invalid',publishableKey:'test-public'},supabase:{createClient:()=>({auth})}}) as EventTarget & Record<string,any>;
  const fetch=vi.fn(async(_url:string,_options:RequestInit)=>({ok:true,status:200,json:async()=>current?.user}));
  loadLegacy('account-service.js',{window,location:{origin:'https://site.example.test',pathname:'/app',search:'?private=never-copy',hash:'#growth'},AbortSignal,fetch});
  return {api:window.GaojiuAccount,auth,fetch,event(event:string,id:string|null='A'){current=id?makeSession(id):null;notify?.(event,current);}};
}
afterEach(()=>vi.useRealTimers());

describe('V2 real account adapter; SDK injection does not prove email delivery',()=>{
  test('resend uses signup type, a trimmed email and a fixed same-site return path',async()=>{
    const b=setup();await b.api.ready();await b.api.resendVerification(' a@example.test ');
    expect(b.auth.resend).toHaveBeenCalledWith({type:'signup',email:'a@example.test',options:{emailRedirectTo:'https://site.example.test/app'}});
  });
  test('password reset requests use the provider recovery flow without password or private URL fields',async()=>{
    const b=setup();await b.api.ready();await b.api.requestPasswordReset(' a@example.test ');
    expect(b.auth.resetPasswordForEmail).toHaveBeenCalledWith('a@example.test',{redirectTo:'https://site.example.test/app'});
  });
  test.each(['bad-address','',null])('rejects invalid email %j before invoking either provider method',async email=>{
    const b=setup();await b.api.ready();
    await expect(b.api.requestPasswordReset(email)).rejects.toMatchObject({code:'validation'});
    await expect(b.api.resendVerification(email)).rejects.toMatchObject({code:'validation'});
    expect(b.auth.resetPasswordForEmail).not.toHaveBeenCalled();expect(b.auth.resend).not.toHaveBeenCalled();
  });
  test('a normal signed-in session cannot masquerade as a password recovery event',async()=>{
    const b=setup();await b.api.ready();b.event('SIGNED_IN');
    expect(b.api.recoveryPending()).toBe(false);
    await expect(b.api.updatePassword('New-password-4!')).rejects.toMatchObject({code:'recovery_required'});
    expect(b.auth.updateUser).not.toHaveBeenCalled();
  });
  test('PASSWORD_RECOVERY notifies consumers and password update consumes recovery mode',async()=>{
    const b=setup();await b.api.ready();const changed=vi.fn();b.api.subscribe(changed);b.event('PASSWORD_RECOVERY');
    expect(b.api.recoveryPending()).toBe(true);expect(changed).toHaveBeenCalled();
    await b.api.updatePassword('New-password-4!');
    expect(b.auth.updateUser).not.toHaveBeenCalled();expect(b.fetch).toHaveBeenCalledWith('https://synthetic.invalid/auth/v1/user',expect.objectContaining({method:'PUT',body:JSON.stringify({password:'New-password-4!'}),headers:expect.objectContaining({Authorization:'Bearer synthetic-A'})}));expect(b.api.recoveryPending()).toBe(false);
  });
  test('logout clears recovery state and rejects subsequent password update',async()=>{
    const b=setup();await b.api.ready();b.event('PASSWORD_RECOVERY');b.event('SIGNED_OUT',null);
    expect(b.api.recoveryPending()).toBe(false);
    await expect(b.api.updatePassword('New-password-4!')).rejects.toMatchObject({code:'recovery_required'});
  });
  test('too-short passwords do not reach the provider or consume the recovery event',async()=>{
    const b=setup();await b.api.ready();b.event('PASSWORD_RECOVERY');
    await expect(b.api.updatePassword('short')).rejects.toMatchObject({code:'validation'});
    expect(b.auth.updateUser).not.toHaveBeenCalled();expect(b.api.recoveryPending()).toBe(true);
  });
  test('provider rate limiting is surfaced as a failure, never a sent-email success',async()=>{
    const b=setup();await b.api.ready();b.auth.resend.mockResolvedValue({data:{},error:{code:'over_email_send_rate_limit'}});
    await expect(b.api.resendVerification('a@example.test')).rejects.toMatchObject({code:'over_email_send_rate_limit',message:'验证邮件发送频繁，请稍后再试。'});
  });
  test('a late A password response is rejected after switching to B',async()=>{
    const b=setup();await b.api.ready();b.event('PASSWORD_RECOVERY');const gate=deferred<any>(),started=deferred<void>();
    b.fetch.mockImplementation(async()=>{started.resolve();return gate.promise;});
    const request=b.api.updatePassword('New-password-4!');await started.promise;b.event('SIGNED_IN','B');gate.resolve({ok:true,status:200,json:async()=>({id:'A'})});
    await expect(request).rejects.toMatchObject({code:'session'});expect(b.api.user().id).toBe('B');expect(b.api.recoveryPending()).toBe(false);
  });
  test('a provider that never finishes times out without claiming an email was sent',async()=>{
    vi.useFakeTimers();const b=setup();await b.api.ready();b.auth.resetPasswordForEmail.mockImplementation(()=>new Promise(()=>{}));
    const result=b.api.requestPasswordReset('a@example.test');const rejected=expect(result).rejects.toMatchObject({code:'timeout'});
    await vi.advanceTimersByTimeAsync(15000);await rejected;
  });
  test('maps the actual SDK retryable SMTP error even when its 500 response has no code',async()=>{
    const b=setup();await b.api.ready();b.auth.signUp.mockResolvedValue({data:{session:null},error:{status:500,message:'Error sending confirmation email'}});
    await expect(b.api.signUp('a@example.test','Synthetic-password-19!')).rejects.toMatchObject({code:'confirmation_email_failed'});
  });
  test('does not mislabel an unrelated server failure as an email delivery failure',async()=>{
    const b=setup();await b.api.ready();b.auth.signUp.mockResolvedValue({data:{session:null},error:{status:500,message:'Database error finding user'}});
    await expect(b.api.signUp('a@example.test','Synthetic-password-19!')).rejects.toMatchObject({code:'network'});
  });
  test('rejects a B session loaded after waiting for the SDK lock before any password request',async()=>{
    const b=setup();await b.api.ready();b.event('PASSWORD_RECOVERY');const gate=deferred<any>(),started=deferred<void>();
    b.auth.getSession.mockImplementation(async()=>{started.resolve();return gate.promise;});
    const pending=b.api.updatePassword('Intended-for-A-only-23!');await started.promise;b.event('SIGNED_IN','B');gate.resolve({data:{session:makeSession('B')},error:null});
    await expect(pending).rejects.toMatchObject({code:'session'});expect(b.fetch).not.toHaveBeenCalled();expect(b.auth.updateUser).not.toHaveBeenCalled();
  });
});
