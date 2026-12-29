import { expect, type Page } from '@playwright/test';
import {openFullBoard,test} from './fixtures/offline-board';
import { readFile } from 'node:fs/promises';
// @ts-expect-error Node-only synthetic JWT issuer used with the real local API.
import { tokenFor } from '../../scripts/test/api-server.mjs';

const A='00000000-0000-4000-8000-000000000001';
const signed=()=>({access_token:tokenFor(A),refresh_token:'fixture',expires_at:Math.floor(Date.now()/1000)+3600,expires_in:3600,token_type:'bearer',user:{id:A,email:'a@example.test',role:'authenticated',aud:'authenticated'}});
async function authenticate(page:Page){await page.addInitScript(value=>{if(!localStorage.getItem('gaojiu-account-v1'))localStorage.setItem('gaojiu-account-v1',JSON.stringify(value));},signed());}
async function synced(page:Page){await expect.poll(()=>page.evaluate(()=>(window as any).GaojiuChoices?.status().phase)).toBe('synced');}
async function growthState(request:import('@playwright/test').APIRequestContext){const response=await request.post('/rest/v1/rpc/read_growth_v2',{headers:{Authorization:'Bearer '+tokenFor(A)},data:{}});expect(response.ok()).toBe(true);return response.json();}
test.beforeEach(async({request})=>{
  const headers={Authorization:'Bearer '+tokenFor(A)};
  const response=await request.get('/rest/v1/gaojiu_choices?select=choice_key,revision',{headers});expect(response.ok()).toBe(true);
  for(const row of await response.json() as {choice_key:string;revision:number}[]){
    const cleared=await request.post('/rest/v1/rpc/save_gaojiu_choice',{headers,data:{p_key:row.choice_key,p_value:null,p_expected_revision:row.revision}});expect(cleared.ok()).toBe(true);
  }
});

test('standard career scope shares a selection, keeps unclassified positions visible and resets',async({page})=>{
  await page.clock.setFixedTime(new Date('2026-12-06T04:00:00Z'));
  await openFullBoard(page);
  const selector=page.getByLabel('标准职业',{exact:true});
  await expect(selector).toBeVisible();
  await expect(selector.locator('option')).toHaveCount(82);
  const count=page.locator('#resultCount');
  const total=Number(await count.innerText());
  await selector.selectOption('unclassified');
  const unclassified=Number(await count.innerText());
  expect(unclassified).toBeGreaterThan(0);
  expect(unclassified).toBeLessThan(total);
  await expect(page).toHaveURL(/career=unclassified/);
  await page.goto('/#positions?career=software-development');
  await expect(selector).toHaveValue('software-development');
  expect(Number(await count.innerText())).toBeGreaterThan(0);
  expect(Number(await count.innerText())).toBeLessThan(total);
  await page.reload();
  await expect(selector).toHaveValue('software-development');
  await page.locator('#cards [data-detail]').first().click();
  const graduateLink=page.getByRole('link',{name:'毕业选岗 · 软件开发'});
  await expect(graduateLink).toHaveAttribute('href','./graduate.html?career=software-development');
  // Record the prompt after the board's click handler and before the browser follows the link.
  await page.evaluate(()=>window.addEventListener('click',()=>{
    sessionStorage.setItem('test:career-navigation-prompt',String(document.getElementById('submissionPrompt')?.hidden));
  },{once:true}));
  await graduateLink.click();
  await expect(page).toHaveURL(/graduate\.html\?career=software-development/);
  expect(await page.evaluate(()=>sessionStorage.getItem('test:career-navigation-prompt'))).toBe('true');
  await page.goBack();
  if(await page.getByRole('button',{name:'关闭详情'}).isVisible())await page.getByRole('button',{name:'关闭详情'}).click();
  await page.locator('#reset').click();
  await expect(selector).toHaveValue('');
  await expect(count).toHaveText(String(total));
  await page.goto('/#positions?career=unknown-old-value');
  await expect(selector).toHaveValue('');
  await page.goto('/#positions?career=software-development&search='+encodeURIComponent('浙江省机电设计研究院有限公司 软件开发工程师'));
  await page.locator('#cards [data-detail]').first().click();
  await expect(page.locator('#detail')).toContainText('历史职业归类');
  await page.getByRole('button',{name:'关闭详情'}).click();
  await page.goto('/#board');
  await expect(selector).toBeHidden();
});

test('offline board stops listing positions after a newer source review confirms an earlier closing date',async({page})=>{
  const route='/#positions?search='+encodeURIComponent('中国联合水泥集团有限公司 电气自动化');
  await page.clock.setFixedTime(new Date('2026-12-06T19:00:00+08:00'));
  await page.goto(route);
  const title=page.locator('#cards').getByRole('button',{name:'电气自动化',exact:true});
  await expect(title.first()).toBeVisible();
  await page.clock.setFixedTime(new Date('2026-12-06T21:00:00+08:00'));
  await page.reload();
  await expect(page.locator('#viewTitle')).toHaveText('招聘岗位');
  await expect(title).toHaveCount(0);
});

test('a signed-in default opens and can change while the independent admissions archive is unavailable',async({page,request})=>{
  const key='gaojiu:portal:1',headers={Authorization:'Bearer '+tokenFor(A)};
  const lookup=async()=>{
    const r=await request.get('/rest/v1/gaojiu_choices?select=value,revision&choice_key=eq.'+key,{headers});
    expect(r.ok()).toBe(true);
    return (await r.json())[0];
  };
  const seed=await request.post('/rest/v1/rpc/save_gaojiu_choice',{headers,data:{
    p_key:key,p_value:{identity:'careers'},p_expected_revision:(await lookup())?.revision??0}});
  expect(seed.ok()).toBe(true);
  await authenticate(page);
  await page.route('**/api/journey/v4',route=>route.fulfill({status:503,json:{error:'isolated archive unavailable'}}));
  await page.goto('/#home');
  await expect(page).toHaveURL(/#positions$/);
  await page.locator('#identitySwitch').click();
  await page.locator('#identityDialog [data-choose-identity="admissions"]').click();
  await expect.poll(async()=>(await lookup())?.value?.identity).toBe('admissions');
  await page.goto('/#home');await page.reload();await expect(page).toHaveURL(/#admissions$/);
});

test('an online browser can restore the account component after a failed first script load',async({page})=>{
  const sdk='**/supabase-2.120.0.js*';
  await page.route(sdk,route=>route.abort());
  await page.goto('/#home');
  const home=page.locator('#portalApp');
  await expect(home.getByRole('button',{name:'重新读取'})).toBeVisible();
  expect(await page.evaluate(()=>navigator.onLine)).toBe(true);
  await expect(home).not.toContainText('请恢复网络');
  await expect(home.locator('[data-choose-identity]')).toHaveCount(0);
  await home.getByRole('link',{name:'先看招聘岗位'}).click();
  await expect(page).toHaveURL(/#positions$/);
  expect(await page.evaluate(()=>localStorage.getItem('gaojiu:portal:1'))).toBeNull();
  await page.goto('/#home');
  await page.unroute(sdk);
  await home.getByRole('button',{name:'重新读取'}).click();
  await expect(home.locator('[data-choose-identity="admissions"]')).toBeVisible();
  await home.locator('[data-choose-identity="admissions"]').click();
  await expect(page).toHaveURL(/#admissions$/);
  await page.reload();await expect(page.locator('#identityBrand')).toContainText('高考志愿');
});

test('an online preference read failure leaves both public entrances usable and cannot replace the saved default',async({page,request})=>{
  const key='gaojiu:portal:1',headers={Authorization:'Bearer '+tokenFor(A)};
  const previous=await request.get('/rest/v1/gaojiu_choices?select=revision&choice_key=eq.'+key,{headers});
  const revision=(await previous.json())[0]?.revision??0;
  const saved=await request.post('/rest/v1/rpc/save_gaojiu_choice',{headers,data:{p_key:key,p_value:{identity:'careers'},p_expected_revision:revision}});
  expect(saved.ok()).toBe(true);
  const writes:string[]=[];
  page.on('request',r=>{if(r.url().includes('/rpc/save_gaojiu_choice'))writes.push(r.url());});
  await authenticate(page);
  const settings='**/rest/v1/gaojiu_choices?*';
  await page.route(settings,route=>route.fulfill({status:503,json:{message:'isolated preferences unavailable'}}));
  await page.goto('/#home');
  const home=page.locator('#portalApp');
  await expect(home.getByRole('button',{name:'重新读取'})).toBeVisible();
  await expect(home.getByRole('heading',{level:1})).toHaveText('你现在主要想做什么？');
  await expect(home.locator('[data-choose-identity]')).toHaveCount(0);
  await home.getByRole('link',{name:'先看高考志愿'}).click();await expect(page).toHaveURL(/#admissions$/);
  expect(writes).toEqual([]);
  await page.goto('/#home');await page.unroute(settings);
  await home.getByRole('button',{name:'重新读取'}).click();await expect(page).toHaveURL(/#positions$/);
  expect(writes).toEqual([]);
});

test('a public entrance chosen while an account is being restored stays open after its other default arrives',async({page,request})=>{
  const key='gaojiu:portal:1',headers={Authorization:'Bearer '+tokenFor(A)};
  const existing=await request.get('/rest/v1/gaojiu_choices?select=revision&choice_key=eq.'+key,{headers});
  const seeded=await request.post('/rest/v1/rpc/save_gaojiu_choice',{headers,data:{p_key:key,p_value:{identity:'careers'},p_expected_revision:(await existing.json())[0]?.revision??0}});
  expect(seeded.ok()).toBe(true);
  const session=signed();
  await page.addInitScript(s=>localStorage.setItem('gaojiu-account-v1',JSON.stringify({...s,expires_at:1})),session);
  let release!:()=>void;
  const wait=new Promise<void>(r=>{release=r;});
  await page.route('**/auth/v1/token?grant_type=refresh_token',async route=>{
    await wait;await route.fulfill({json:session});
  });
  try{
    await page.goto('/#home');
    await page.locator('#portalApp').getByRole('link',{name:'先看高考志愿'}).click();
    await expect(page).toHaveURL(/#admissions$/);
  }finally{release();}
  await synced(page);
  await expect(page.locator('#identityBrand')).toContainText('招聘就业');
  await expect(page).toHaveURL(/#admissions$/);
});

test('FR-018 admissions query and cloud plan survive refresh and a growth visit',async({page})=>{
  test.setTimeout(60000);
  await page.clock.setFixedTime(new Date('2026-12-29T02:00:00Z'));await authenticate(page);
  await page.goto('/#admissions/data?province=湖南&type=plan&year=2026');await synced(page);
  const admissions=page.locator('#admissionsApp');
  await expect(admissions.getByRole('heading',{name:'招生数据查询',exact:true})).toBeVisible();
  await expect(admissions.locator('.ad-facts-results tbody tr').first()).toBeVisible();
  await expect(admissions.locator('[data-facts-form] [name=year]')).toHaveValue('2026');
  await expect(admissions.locator('[data-facts-form] [name=type]')).toHaveValue('plan');
  await admissions.locator('[data-facts-form] [name=year]').selectOption('2025');
  await expect(admissions.locator('.ad-facts-results tbody tr').first()).toBeVisible();
  await expect(admissions.locator('.ad-facts-results tbody tr').first()).toContainText('2025');
  await page.goto('/#admissions/profile');
  const form=admissions.locator('#ad-profile-form');
 await page.locator('#ad-profile-form summary').click();
  await form.locator('[name=province]').selectOption('湖南');await form.locator('[name=year]').selectOption('2027');await form.locator('[name=track]').selectOption('新高考选科');
 await page.locator('#ad-profile-form summary').click();
  for(const subject of ['物理','化学','生物'])await form.getByRole('checkbox',{name:subject,exact:true}).check();
  // A real response between focusing an empty rank and typing used to prepend 30013.
  let unblock!:()=>void;
  const gate=new Promise<void>(resolve=>{unblock=resolve});
  const shard='**/admissions-db/province-43-rank-2026-01.json';
  await page.route(shard,async route=>{await gate;await route.continue()},{times:1});
  const rank=form.locator('[name=rank]');
  try{
    await Promise.all([page.waitForRequest(shard),form.locator('[name=score]').fill('580')]);
    await rank.focus();await expect(rank).toHaveValue('');
  }finally{unblock()}
  await expect(rank).toHaveValue('30013');await expect(rank).toBeFocused();
  await page.keyboard.insertText('20000');await expect(rank).toHaveValue('20000');
  const key='gaojiu:admissions-profile:1';
  const expected={province:'湖南',year:'2027',score:'580',rank:'20000',manualRank:true};
  const answer=(op:string)=>page.waitForResponse(r=>{
    if(new URL(r.url()).pathname!=='/api/journey/v4'||r.request().method()!=='POST')return false;
    const data=r.request().postDataJSON();
    return data.op===op&&(op!=='legacy.save'||data.key===key);
  });
  const [write]=await Promise.all([answer('legacy.save'),form.getByRole('button',{name:'保存高考信息',exact:true}).click()]);
  expect(write.ok()).toBe(true);expect(write.request().postDataJSON().value).toMatchObject(expected);
  const revision=(await write.json()).revision;expect(revision).toBeGreaterThan(0);
  await expect(form).toBeHidden();await expect(page).toHaveURL(/#admissions\/plans$/);await synced(page);
  await admissions.locator('#ad-create-plan [name=name]').fill('系统回归合成志愿');
  await admissions.getByRole('button',{name:'新建方案',exact:true}).click();
  await admissions.locator('#ad-add-entry [name=schoolId]').selectOption({label:'湖南大学 · 湖南'});
  await admissions.locator('#ad-add-entry [name=majorId]').selectOption({label:'电气工程及其自动化（普通本科 · 080601）'});
  await admissions.locator('#ad-add-entry [name=note]').fill('=HYPERLINK("https://example.org")');
  await admissions.getByRole('button',{name:'加入当前方案',exact:true}).click();await synced(page);
  await expect(admissions.locator('.ad-entry')).toHaveCount(1);
  const downloaded=page.waitForEvent('download');await admissions.getByRole('button',{name:'导出草表 CSV',exact:true}).click();
  const artifact=await downloaded;const file=await artifact.path();expect(file).not.toBeNull();const csv=await readFile(file!,'utf8');expect(csv).toContain('湖南大学');expect(csv).toContain('电气工程及其自动化（普通本科 · 080601）');expect(csv).toContain("'=HYPERLINK");
  await page.goto('/#growth');await expect(page.locator('#growthApp').getByRole('heading',{name:'成长规划',exact:true})).toBeVisible();
  await page.goto('/#admissions/plans');
  const [read]=await Promise.all([answer('legacy.read'),page.reload()]);
  expect(read.ok()).toBe(true);
  const profiles=(await read.json()).choices.filter((row:{choice_key:string})=>row.choice_key===key);
  expect(profiles).toHaveLength(1);expect(profiles[0]).toMatchObject({revision,value:expected});
  await synced(page);
  await expect(admissions.locator('.ad-entry')).toHaveCount(1);await expect(admissions.locator('.ad-entry')).toContainText('湖南大学');
  await expect(admissions.locator('.ad-entry')).toContainText('电气工程及其自动化（普通本科 · 080601）');
  await expect(admissions.locator('#ad-rename-plan [name=name]')).toHaveValue('系统回归合成志愿');
  await page.goto('/#admissions/profile');await expect(admissions.locator('[name=rank]')).toHaveValue('20000');
});

test('FR-018 recruitment search, bookmark and application state persist through growth and refresh',async({page,request})=>{
  test.setTimeout(60000);await authenticate(page);await openFullBoard(page);await synced(page);
  const before=await growthState(request);
  await page.locator('#search').fill('软件');await expect(page.locator('#cards .articlebtn').first()).toBeVisible();
  const title=(await page.locator('#cards .articlebtn').first().textContent())||'';
  await page.locator('#cards .articlebtn').first().click();const details=page.locator('#detail');
  await expect(details).toBeVisible();await expect(details.locator('#dialogTitle')).toHaveText(title);
  await details.getByRole('button',{name:'收藏岗位',exact:true}).click();await synced(page);
  const tracker=details.locator('#trackerPanel');await tracker.getByRole('button',{name:'加入待投递',exact:true}).click();
  await tracker.getByRole('button',{name:'编辑进度',exact:true}).click();
  await tracker.locator('[name=stage]').selectOption('面试');await tracker.locator('[name=interviewAt]').fill('2026-12-20T10:00');await tracker.locator('[name=note]').fill('系统回归合成投递备注');
  await tracker.getByRole('button',{name:'保存进度',exact:true}).click();await synced(page);
  await details.getByRole('button',{name:'关闭详情',exact:true}).click();
  await page.goto('/#growth');await expect(page.locator('#growthApp').getByRole('heading',{name:'成长规划',exact:true})).toBeVisible();
  await page.goto('/#tracking');await page.reload();await synced(page);
  await expect(page.locator('#cards')).toContainText(title);await page.locator('#cards .articlebtn').first().click();
  await expect(tracker).toContainText('面试');await expect(tracker).toContainText('系统回归合成投递备注');
  await details.getByRole('button',{name:'关闭详情',exact:true}).click();await page.goto('/#saved');
  await expect(page.locator('#cards')).toContainText(title);await expect(page.locator('#cards .savebtn[aria-pressed=true]')).toHaveCount(1);
  expect(await growthState(request)).toEqual(before);
});

test('FR-018 account form validates locally and a synthetic SDK session signs out',async({page})=>{
  const authRequests:string[]=[];page.on('request',request=>{if(request.url().includes('/auth/v1/'))authRequests.push(new URL(request.url()).pathname);});
  await page.goto('/#positions');await page.locator('#accountEntry').click();const dialog=page.locator('#accountDialog');
  await expect(dialog.getByLabel('邮箱',{exact:true})).toBeVisible();
  await dialog.getByLabel('邮箱',{exact:true}).fill('invalid-email');await dialog.getByLabel('密码',{exact:true}).fill('synthetic-not-a-password');
  await dialog.getByRole('button',{name:'登录账号',exact:true}).click();
  expect(await dialog.getByLabel('邮箱',{exact:true}).evaluate((input:HTMLInputElement)=>input.validity.valid)).toBe(false);expect(authRequests).toEqual([]);
  await dialog.getByRole('button',{name:'注册',exact:true}).click();
  await dialog.getByLabel('邮箱',{exact:true}).fill('a@example.test');await dialog.getByLabel('密码',{exact:true}).fill('synthetic-first');await dialog.getByLabel('确认密码',{exact:true}).fill('synthetic-second');
  await dialog.getByRole('button',{name:'注册账号',exact:true}).click();await expect(dialog.getByRole('alert')).toContainText('两次输入的密码不一致');expect(authRequests).toEqual([]);
  await dialog.getByRole('button',{name:'关闭账号窗口',exact:true}).click();
  await page.evaluate(value=>localStorage.setItem('gaojiu-account-v1',JSON.stringify(value)),signed());await page.reload();await synced(page);
  await page.locator('#accountEntry').click();await expect(dialog.locator('[data-address]')).toHaveText('a@example.test');
  await dialog.getByRole('button',{name:'退出登录',exact:true}).click();await expect(dialog.locator('[data-status]')).toHaveText('已退出登录。');
  expect(await page.evaluate(()=>(window as any).GaojiuAccount.user())).toBeNull();expect(await page.evaluate(()=>localStorage.getItem('gaojiu-account-v1'))).toBeNull();
  await dialog.getByRole('button',{name:'关闭账号窗口',exact:true}).click();await page.goto('/#growth/profile');
  await expect(page.locator('#growthApp').getByLabel('实际专业')).toHaveValue('');
  expect(authRequests).toEqual(['/auth/v1/logout']);
});

test('FR-018 legacy entry does not read growth data until the user enters growth',async({page,request})=>{
  const before=await growthState(request),reads:string[]=[],writes:string[]=[];page.on('request',request=>{if(request.url().includes('/rpc/read_growth_v2'))reads.push(request.url());if(request.url().includes('/rpc/mutate_growth_v2'))writes.push(request.url());});
  await authenticate(page);await page.goto('/#admissions/profile');await synced(page);
  await expect(page.locator('#ad-profile-form')).toBeVisible();expect(reads).toEqual([]);
  await page.goto('/#growth/profile');await expect(page.locator('#growthApp').getByRole('status')).toHaveText(before.needsUpgrade?/升级说明/:/已读取|还没有成长档案/);expect(reads).toHaveLength(1);
  await page.goto('/#positions');await expect(page.locator('#careersApp')).toBeVisible();await page.goto('/#growth/tasks');
  if(before.needsUpgrade)await expect(page.locator('#growthApp').getByRole('button',{name:'升级成长档案',exact:true})).toBeVisible();else await expect(page.locator('#growthApp').getByRole('heading',{name:'成长任务',exact:true})).toBeVisible();expect(reads).toHaveLength(1);expect(writes).toEqual([]);expect(await growthState(request)).toEqual(before);
});
