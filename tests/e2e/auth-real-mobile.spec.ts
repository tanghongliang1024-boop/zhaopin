import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { expect } from '@playwright/test';
import { test } from './fixtures/offline-board';
import { confirmAccount, password } from './fixtures/confirm-local-account';

const site = 'http://127.0.0.1:8882';
const email = 'mobile-v4@example.test';

test('a verified browser account can sign in to the packaged V4 page and reopen its private workspace', async ({browser, page, request}) => {
  execFileSync(process.execPath, ['mobile/prepare.mjs']);
  await confirmAccount(request, page, email);
  const mobile = await browser.newContext({ viewport: {width: 390, height: 844}, serviceWorkers: 'block' });
  try {
    await mobile.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin !== site) return route.abort();
      // The test service supplies its own account configuration and all APIs.
      if (url.pathname === '/account-config.js' || /^\/(auth|rest|api)\//.test(url.pathname)) return route.continue();
      const root = path.resolve('mobile/www');
      const file = path.resolve(root, '.' + decodeURIComponent(url.pathname));
      if (!file.startsWith(root + path.sep)) return route.abort();
      await route.fulfill({ path: file });
    });
    const installed = await mobile.newPage();
    await installed.goto(site + '/journey.html');
    await installed.locator('#accountEntry').click();
    const dialog = installed.locator('#accountDialog');
    await expect(dialog.getByRole('link', {name: '在浏览器注册、验证邮箱或找回密码'})).toBeVisible();
    await expect(dialog.getByRole('button', {name: '注册', exact: true})).toBeHidden();
    await dialog.getByLabel('邮箱', {exact: true}).fill(email);
    await dialog.getByLabel('密码', {exact: true}).fill(password);
    await dialog.getByRole('button', {name: '登录账号', exact: true}).click();
    await expect(installed.locator('#accountEntry')).toHaveText('我的账号');
    await installed.reload();
    await expect(installed.locator('#accountEntry')).toHaveText('我的账号');
    const workspace = await installed.evaluate(async () => {
      const account = (window as unknown as {GaojiuAccount: {
        journeyV4(input: {op: 'read', domain: 'career'}): Promise<{revision: number, roles: unknown[]}>
      }}).GaojiuAccount;
      return account.journeyV4({op: 'read', domain: 'career'});
    });
    expect(workspace.revision).toBe(0);
    expect(workspace.roles).toEqual([]);
  } finally { await mobile.close(); }
});
