import {expect, type APIRequestContext, type Page} from '@playwright/test';
import {test} from './fixtures/offline-board';

const base = 'http://127.0.0.1:8882';
const password = 'Local-only-graduate-27!';

// The local GoTrue service sends to the fixture SMTP inbox. No production
// address or real inbox is involved, including when verification fails.
async function confirmAccount(request: APIRequestContext, page: Page, email: string) {
  const signup = await request.post(base + '/auth/v1/signup', {data: {email, password}});
  expect(signup.ok(), 'isolated signup').toBe(true);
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
  await expect(page.locator('#v3-message')).toContainText(/保存|同步成功/);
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
  await expect(page.locator('#v3-message')).toContainText(/撤回|删除/);
  await page.reload();
  await expect(outcome.getByLabel('去向状态')).not.toHaveValue('employed');
});
