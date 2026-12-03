import {expect, type APIRequestContext, type Page} from '@playwright/test';
import {test} from './fixtures/offline-board';

const base = 'http://127.0.0.1:8882';
const password = 'Local-only-graduate-27!';

// The local GoTrue service sends to the fixture SMTP inbox. No production
// address or real inbox is involved, including when verification fails.
async function confirmAccount(request: APIRequestContext, page: Page, email: string) {
  await page.goto(base + '/#positions');
  await page.locator('#accountEntry').click();
  const dialog = page.locator('#accountDialog');
  await dialog.getByRole('button',{name:'注册',exact:true}).click();
  await dialog.getByLabel('邮箱',{exact:true}).fill(email);
  await dialog.getByLabel('密码',{exact:true}).fill(password);
  await dialog.getByLabel('确认密码',{exact:true}).fill(password);
  await dialog.getByRole('button',{name:'注册账号',exact:true}).click();
  await expect(dialog.locator('[data-status]')).toContainText('需要验证邮箱');
  let link: string | undefined;
  await expect.poll(async () => {
    const response = await request.get('http://127.0.0.1:55464/messages');
    const messages = await response.json() as {recipients: string[]; raw: string}[];
    const mail = messages.find(message => message.recipients.includes(email));
    const decoded = mail?.raw.replace(/=\r\n/g, '').replace(/=3D/g, '=').replace(/&amp;/g, '&');
    link = decoded?.match(/http:\/\/127\.0\.0\.1:8882\/auth\/v1\/verify[^\s"<>]+/)?.[0];
    return Boolean(link);
  }, {message: 'signup must send a usable local verification link'}).toBe(true);
  await page.goto(link!);
  await expect.poll(() => page.evaluate(() => (window as any).GaojiuAccount?.user()?.email)).toBe(email);
}

test('graduates can enter from the public board and compare without logging in at 320px', async ({page}) => {
  await page.setViewportSize({width: 320, height: 800});
  await page.goto(base);
  const entry = page.locator('a[href*="graduate.html"]:visible').first();
  await expect(entry).toBeVisible();
  await entry.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/graduate\.html/);
  const career = page.locator('#v3-career');
  await expect(career.locator('option').filter({hasText: '铁路车辆检修工'})).toHaveCount(1);
  await career.selectOption({label: '铁路车辆检修工'});
  const job = page.locator('article[data-job-id]').first();
  await job.getByRole('button', {name: '加入比较', exact: true}).click();
  await expect(page.locator('#v3-compare')).toContainText(/检修/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('real confirmed accounts can record a destination, isolate it, and withdraw after a reload', async ({page,request}) => {
  test.setTimeout(75000);
  // Assert the normal public entry before creating any synthetic records.
  expect((await page.goto(base + '/graduate.html'))?.ok()).toBe(true);
  await confirmAccount(request, page, 'graduate-owner@example.test');
  await page.goto(base + '/graduate.html');
  const outcome = page.locator('#v3-outcome');
  await outcome.getByLabel('去向状态').selectOption('employed');
  await outcome.getByRole('button', {name: '保存去向', exact: true}).click();
  await expect(page.locator('#v3-message')).toHaveText('已同步');
  await page.reload();
  await expect(outcome.getByLabel('去向状态')).toHaveValue('employed');
  await page.locator('#accountEntry').click();
  await page.locator('#accountDialog').getByRole('button', {name: '退出登录', exact: true}).click();
  await confirmAccount(request, page, 'graduate-peer@example.test');
  await page.goto(base + '/graduate.html');
  await expect(outcome.getByLabel('去向状态')).not.toHaveValue('employed');
  await page.locator('#accountEntry').click();
  const dialog = page.locator('#accountDialog');
  await dialog.getByRole('button', {name: '退出登录', exact: true}).click();
  if (!await dialog.isVisible()) await page.locator('#accountEntry').click();
  await dialog.getByLabel('邮箱', {exact: true}).fill('graduate-owner@example.test');
  await dialog.getByLabel('密码', {exact: true}).fill(password);
  await dialog.getByRole('button', {name: '登录账号', exact: true}).click();
  await expect.poll(() => page.evaluate(() => (window as any).GaojiuAccount?.user()?.email)).toBe('graduate-owner@example.test');
  await page.goto(base + '/graduate.html');
  await expect(outcome.getByLabel('去向状态')).toHaveValue('employed');
  await outcome.getByRole('button', {name: '撤回去向', exact: true}).click();
  await outcome.getByRole('button', {name: '确认撤回去向', exact: true}).click();
  await expect(page.locator('#v3-message')).toHaveText('已同步');
  await page.reload();
  await expect(outcome.getByLabel('去向状态')).not.toHaveValue('employed');
});

test('a graduate brings an exact electrical goal to a real job, tracks it, and withdraws consent while retaining the application',async ({page,request})=>{
  test.setTimeout(75000);
  await confirmAccount(request,page,'graduate-journey@example.test');
  await page.evaluate(async () => {
    const api=(window as any).GaojiuAccount;
    const state=await api.growthV2Rpc('read_growth_v2',{});
    const profile={stage:'university',education:'college',major:'电气自动化技术',phase:'job-search',
      goals:[{careerId:'electrical-automation',regionCodes:['430100']}],travel:'yes',shifts:'unknown',
      admissionDate:'2024-09-01',expectedGraduationDate:'2027-06-30',claims:{}};
    const upgraded=await api.growthV2Rpc('mutate_growth_v2',{p_command:{type:'upgrade',profile,catalogVersion:state.catalog.version},
      p_expected_revision:state.revision,p_command_id:crypto.randomUUID(),p_privacy_consent:true});
    return api.growthV2Rpc('mutate_growth_v2',{p_command:{type:'plan.save',id:null,termKey:'2026-秋',title:'毕业求职',
      status:'active',startsOn:'2026-09-01',endsOn:'2027-01-31'},p_expected_revision:upgraded.workspace.revision,
      p_command_id:crypto.randomUUID(),p_privacy_consent:true});
  });
  await page.goto(base+'/graduate.html');
  const personal=page.locator('#v3-personal');
  await personal.getByRole('button',{name:'选择档案版本'}).click();
  await personal.getByLabel('目标与版本').selectOption({label:'版本 2 · 电气自动化'});
  await personal.getByRole('button',{name:'确认带入所选档案'}).click();
  await expect(page.locator('#v3-message')).toContainText('已带入');
  await page.locator('#v3-career').selectOption({label:'电气自动化'});
  const hvac=page.locator('article[data-job-id]').filter({hasText:'洁净暖通实施工程师助理'});
  await hvac.getByRole('button',{name:'加入比较'}).click();
  await hvac.getByRole('button',{name:'查看岗位'}).click();
  await expect(page.locator('#v3-detail')).toContainText('洁净暖通');
  await page.locator('#v3-detail select[data-fact="electrical-drawing"]').selectOption('false');
  await page.locator('#v3-detail').getByRole('button',{name:'重新核对'}).click();
  await page.locator('#v3-detail').getByRole('button',{name:'确认加入成长计划'}).click();
  await expect(page.locator('#v3-message')).toContainText('已加入成长计划');
  const taskKeys=await page.evaluate(async()=>{
    const w=await (window as any).GaojiuAccount.growthV2Rpc('read_growth_v2',{});
    return w.tasks.map((t:{templateKey:string})=>t.templateKey);
  });
  expect(taskKeys).toContain('electrical-automation:electrical-drawing:job-search');
  await page.locator('#v3-compare').getByRole('button',{name:'加入待投递'}).click();
  const application=personal.locator('article[data-app]').filter({hasText:'洁净暖通实施工程师助理'});
  await expect(application).toContainText('待投递');
  await application.getByLabel('投递阶段').selectOption('已投递');
  await application.getByLabel('选岗理由').fill('有暖通实训经历');
  await application.getByLabel('我确认当前展示的条款是实际提交时的条款').check();
  await application.getByRole('button',{name:'保存进度'}).click();
  await expect(application.locator('small').first()).toContainText('已投递');
  const outcome=personal.locator('#v3-outcome');
  await outcome.getByLabel('去向状态').selectOption('employed');
  await outcome.getByLabel('机会来源').selectOption('internal');
  await outcome.getByLabel('关联申请').selectOption((await application.getAttribute('data-app'))!);
  await outcome.getByLabel('实际工作地').selectOption('330100');
  await outcome.getByRole('button',{name:'保存去向'}).click();
  await expect(page.locator('#v3-message')).toHaveText('已同步');
  await page.reload();
  await expect(outcome.getByLabel('关联申请')).toHaveValue((await application.getAttribute('data-app'))!);
  await expect(outcome.getByLabel('实际工作地')).toHaveValue('330100');
  await outcome.getByRole('button',{name:'撤回去向',exact:true}).click();
  await outcome.getByRole('button',{name:'确认撤回去向',exact:true}).click();
  await expect(outcome.getByLabel('去向状态')).toHaveValue('');
  await personal.getByRole('button',{name:'撤回档案授权'}).click();
  await expect(personal.getByRole('button',{name:'撤回档案授权'})).toHaveCount(0);
  await application.locator('summary').filter({hasText:'申请时的依据'}).click();
  await expect(application).toContainText('关联材料已撤回');
  await expect(application).toContainText('有暖通实训经历');
});
