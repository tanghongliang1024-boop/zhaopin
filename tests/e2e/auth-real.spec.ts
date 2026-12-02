import {expect,type Page,type APIRequestContext} from '@playwright/test';
import {test} from './fixtures/offline-board';
import pg from 'pg';
const mailUrl='http://127.0.0.1:55464/messages';
const password='Original-test-password-19!';
type Mail={id:number;recipients:string[];raw:string};
async function verificationMail(request:APIRequestContext,email:string,type:'signup'|'recovery',after=0) {
  let match:Mail|undefined;
  await expect.poll(async()=>{
    const mails=await (await request.get(mailUrl)).json() as Mail[];
    match=mails.filter(m=>m.id>after&&m.recipients.includes(email)&&m.raw.includes(`type=${type}`)).at(-1);
    // Go's MIME encoder may encode '=' as '=3D'. Decode before identifying the actual flow.
    match??=mails.filter(m=>m.id>after&&m.recipients.includes(email)&&m.raw.replace(/=\r\n/g,'').replace(/=3D/g,'=').includes(`type=${type}`)).at(-1);
    return !!match;
  },{timeout:10000,message:'Actual GoTrue SMTP message must arrive in the isolated sink'}).toBe(true);
  const decoded=match!.raw.replace(/=\r\n/g,'').replace(/=3D/g,'=').replace(/&amp;/g,'&');
  const link=decoded.match(/http:\/\/127\.0\.0\.1:8882\/auth\/v1\/verify[^\s"<>]+/)?.[0];
  expect(link).toBeTruthy();return {id:match!.id,link:link!};
}
async function startSignup(page:Page,email:string) {
  await page.goto('/#positions');await page.locator('#accountEntry').click();const dialog=page.locator('#accountDialog');
  await dialog.getByRole('button',{name:'注册',exact:true}).click();
  await dialog.getByLabel('邮箱',{exact:true}).fill(email);await dialog.getByLabel('密码',{exact:true}).fill(password);await dialog.getByLabel('确认密码',{exact:true}).fill(password);
  await dialog.getByRole('button',{name:'注册账号',exact:true}).click();await expect(dialog.locator('[data-status]')).toContainText('需要验证邮箱');
  expect(await page.evaluate(()=>(window as any).GaojiuAccount.user())).toBeNull();return dialog;
}
async function login(page:Page,email:string,pass:string) {
  const dialog=page.locator('#accountDialog');if(!await dialog.isVisible())await page.locator('#accountEntry').click();
  await dialog.getByLabel('邮箱',{exact:true}).fill(email);await dialog.getByLabel('密码',{exact:true}).fill(pass);await dialog.getByRole('button',{name:'登录账号',exact:true}).click();return dialog;
}
test('real registration, confirmation resend, password login and authorized growth storage',async({page,request})=>{
  const email='registered@example.test';const dialog=await startSignup(page,email);const first=await verificationMail(request,email,'signup');
  await login(page,email,password);await expect(dialog.locator('[data-status]')).toContainText('先打开注册邮箱');
  await dialog.getByRole('button',{name:'重发验证邮件',exact:true}).click();await expect(dialog.locator('[data-status]')).toContainText('如果该邮箱需要验证');
  const resent=await verificationMail(request,email,'signup',first.id);await page.goto(resent.link);
  await expect.poll(()=>page.evaluate(()=>(window as any).GaojiuAccount.user()?.email)).toBe(email);
  await page.locator('#accountEntry').click();await dialog.getByRole('button',{name:'退出登录',exact:true}).click();await login(page,email,password);await expect(dialog.locator('[data-address]')).toHaveText(email);
  const profile={stage:'university',education:'bachelor',major:'软件工程',goals:[{careerId:'software-development',regionCodes:['430100']}],travel:'unknown',shifts:'unknown',phase:'foundation',admissionDate:'2026-09-01',expectedGraduationDate:'2030-06-30',claims:{}};
  const saved=await page.evaluate(async value=>{
    const api=(window as any).GaojiuAccount,initial=await api.growthV2Rpc('read_growth_v2',{});
    return api.growthV2Rpc('mutate_growth_v2',{p_command:{type:'upgrade',profile:value,catalogVersion:initial.catalog.version},p_expected_revision:initial.revision,p_command_id:crypto.randomUUID(),p_privacy_consent:true});
  },profile);expect(saved.workspace.revision).toBe(1);expect(saved.workspace.schemaVersion).toBe(2);
  await page.reload();await expect.poll(()=>page.evaluate(()=>(window as any).GaojiuAccount.user()?.email)).toBe(email);
  const restored=await page.evaluate(()=>(window as any).GaojiuAccount.growthV2Rpc('read_growth_v2',{}));expect(restored.profile.major).toBe('软件工程');
  const second=await page.context().newPage();await second.goto('/#positions');await expect.poll(()=>second.evaluate(()=>(window as any).GaojiuAccount.user()?.email)).toBe(email);
  await page.locator('#accountEntry').click();await dialog.getByRole('button',{name:'退出登录',exact:true}).click();
  await expect.poll(()=>second.evaluate(()=>(window as any).GaojiuAccount.user())).toBeNull();expect(await page.evaluate(()=>(window as any).GaojiuAccount.user())).toBeNull();await second.close();await page.goto(resent.link);
  await page.locator('#accountEntry').click();await expect(dialog.locator('[data-status]')).toContainText('验证链接');expect(await page.evaluate(()=>(window as any).GaojiuAccount.user())).toBeNull();
});
test('real recovery email opens a new-password form, validates confirmation, and changes credentials',async({page,request})=>{
  const email='recovered@example.test';const dialog=await startSignup(page,email);const confirmation=await verificationMail(request,email,'signup');await page.goto(confirmation.link);
  await expect.poll(()=>page.evaluate(()=>(window as any).GaojiuAccount.user()?.email)).toBe(email);
  expect((await page.evaluate(()=>(window as any).GaojiuAccount.growthV2Rpc('read_growth_v2',{}))).profile).toBeNull();
  await page.locator('#accountEntry').click();await dialog.getByRole('button',{name:'退出登录',exact:true}).click();
  await dialog.getByLabel('邮箱',{exact:true}).fill(email);await dialog.getByRole('button',{name:'找回密码',exact:true}).click();
  await expect(dialog.locator('[data-status]')).toContainText('如果该邮箱已注册');const recovery=await verificationMail(request,email,'recovery');await page.goto(recovery.link);
  await expect(dialog).toBeVisible();await expect(dialog.getByRole('button',{name:'保存新密码',exact:true})).toBeVisible();
  await expect(dialog.getByLabel('密码',{exact:true})).toBeFocused();await page.keyboard.press('Tab');await expect(dialog.getByLabel('确认密码',{exact:true})).toBeFocused();await page.keyboard.press('Tab');await expect(dialog.getByRole('button',{name:'保存新密码',exact:true})).toBeFocused();
  await page.screenshot({path:'.test-artifacts/auth-recovery-390.png',fullPage:true});
  await dialog.getByLabel('密码',{exact:true}).fill('Updated-test-password-20!');await dialog.getByLabel('确认密码',{exact:true}).fill('wrong-confirmation');await dialog.getByRole('button',{name:'保存新密码',exact:true}).click();
  await expect(dialog.getByRole('alert')).toContainText('两次输入的密码不一致');
  await dialog.getByLabel('确认密码',{exact:true}).fill('Updated-test-password-20!');await dialog.getByRole('button',{name:'保存新密码',exact:true}).click();await expect(dialog.locator('[data-status]')).toContainText('密码已更新');
  await dialog.getByRole('button',{name:'退出登录',exact:true}).click();await login(page,email,password);await expect(dialog.locator('[data-status]')).toContainText('邮箱或密码有误');
  await login(page,email,'Updated-test-password-20!');await expect(dialog.locator('[data-address]')).toHaveText(email);
});
test('tampered and expired actual verification links cannot create a session and show a recovery action',async({page,request})=>{
  const email='expired@example.test';await startSignup(page,email);const mail=await verificationMail(request,email,'signup');
  const tampered=new URL(mail.link);tampered.searchParams.set('token','invalid-test-token');await page.goto(tampered.href);
  await page.locator('#accountEntry').click();await expect(page.locator('#accountDialog [data-status]')).toContainText('验证链接');
  expect(await page.evaluate(()=>(window as any).GaojiuAccount.user())).toBeNull();
  const db=new pg.Client({host:'127.0.0.1',port:55460,database:'postgres',user:'postgres',password:'synthetic-local-auth-only'});
  await db.connect();try {
    // Expire a real issued token in the isolated database; no fabricated auth session or sleep.
    await db.query("update auth.users set confirmation_sent_at=now()-interval '2 days' where email=$1",[email]);
    await db.query("update auth.one_time_tokens set expires_at=now()-interval '1 day' where user_id in(select id from auth.users where email=$1)",[email]);
  }finally{await db.end();}
  await page.goto(mail.link);await page.locator('#accountEntry').click();await expect(page.locator('#accountDialog [data-status]')).toContainText('验证链接');
  expect(await page.evaluate(()=>(window as any).GaojiuAccount.user())).toBeNull();
});
test('a real SMTP rejection is shown as failure and never as a sent or verified account',async({page,request})=>{
  const fault='http://127.0.0.1:55464/fault';expect((await request.post(fault,{data:{rejectData:true}})).ok()).toBe(true);
  try {
    await page.goto('/#positions');await page.locator('#accountEntry').click();const dialog=page.locator('#accountDialog');await dialog.getByRole('button',{name:'注册',exact:true}).click();
    await dialog.getByLabel('邮箱',{exact:true}).fill('smtp-failed@example.test');await dialog.getByLabel('密码',{exact:true}).fill(password);await dialog.getByLabel('确认密码',{exact:true}).fill(password);await dialog.getByRole('button',{name:'注册账号',exact:true}).click();
    await expect(dialog.locator('[data-status]')).toContainText('验证邮件发送失败');expect(await page.evaluate(()=>(window as any).GaojiuAccount.user())).toBeNull();
    const messages=await(await request.get(mailUrl)).json() as Mail[];expect(messages.some(m=>m.recipients.includes('smtp-failed@example.test'))).toBe(false);
  }finally{await request.post(fault,{data:{rejectData:false}});}
});
