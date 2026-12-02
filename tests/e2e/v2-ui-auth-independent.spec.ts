import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';

// Shipped SDK and account adapter run unchanged. Sessions and HTTP are synthetic;
// this proves outbound account binding, not GoTrue authentication/email delivery.
test('independent recovery review never sends A password input with a later B session token',async({page})=>{
  const requests:string[]=[];
  await page.route('http://127.0.0.1:8880/**',route=>route.fulfill({contentType:'text/html',body:'<main></main>'}));
  await page.route('https://sdk-review.invalid/**',async route=>{
    requests.push(route.request().headers().authorization||'');
    await route.fulfill({contentType:'application/json',body:JSON.stringify({id:'B',email:'b@example.test'})});
  });
  await page.goto('/');
  await page.addScriptTag({content:readFileSync('dist/supabase-2.120.0.js','utf8')});
  await page.evaluate(()=>{
    const w=window as any;
    w.reviewSession=(id:string)=>({user:{id,email:id.toLowerCase()+'@example.test'},access_token:'synthetic-token-'+id,refresh_token:'synthetic-refresh-'+id,expires_at:Math.floor(Date.now()/1000)+3600,expires_in:3600,token_type:'bearer'});
    localStorage.setItem('gaojiu-account-v1',JSON.stringify(w.reviewSession('A')));
    w.GAOJIU_CLOUD={url:'https://sdk-review.invalid',publishableKey:'synthetic-public-key'};
    const original=w.supabase.createClient;
    w.supabase={...w.supabase,createClient:(url:string,key:string,options:any)=>{w.reviewClient=original(url,key,{...options,auth:{...options.auth,autoRefreshToken:false}});return w.reviewClient;}};
  });
  await page.addScriptTag({content:readFileSync('dist/account-service.js','utf8')});
  await page.evaluate(async()=>{
    const w=window as any;await w.GaojiuAccount.ready();
    await w.reviewClient.auth._notifyAllSubscribers('PASSWORD_RECOVERY',w.reviewSession('A'));
    // The real SDK waits for a cross-tab auth lock before loading session storage.
    const gate=new Promise<void>(resolve=>w.releaseReviewLock=resolve);
    w.reviewClient.auth.lock=async(_name:string,_timeout:number,operation:()=>Promise<any>)=>{w.reviewLockEntered=true;await gate;return operation();};
    w.reviewResult=w.GaojiuAccount.updatePassword('Intended-for-A-only-23!').then(()=>null,(error:any)=>error.code);
  });
  await expect.poll(()=>page.evaluate(()=>(window as any).reviewLockEntered)).toBe(true);
  await page.evaluate(async()=>{
    const w=window as any;localStorage.setItem('gaojiu-account-v1',JSON.stringify(w.reviewSession('B')));
    await w.reviewClient.auth._notifyAllSubscribers('SIGNED_IN',w.reviewSession('B'));
    w.releaseReviewLock();await w.reviewResult;
  });
  expect(requests).not.toContain('Bearer synthetic-token-B');
});
