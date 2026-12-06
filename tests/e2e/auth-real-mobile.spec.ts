import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { expect } from '@playwright/test';
import { test } from './fixtures/offline-board';
import { confirmAccount, password } from './fixtures/confirm-local-account';

const site = 'http://127.0.0.1:8882';
const email = 'mobile-v4@example.test';

test('a verified browser account can sign in to the packaged V4 page and reopen its private workspace', async ({browser, page, request}) => {
  execFileSync(process.execPath, ['mobile/prepare.mjs']);
  await confirmAccount(request, page, email, true);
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
    for (const path of ['/index.html#positions', '/graduate.html', '/journey.html']) {
      await installed.goto(site + path);
      await expect(installed.getByRole('link', {name:'注册账号',exact:true})).toHaveAttribute('href', /app_signup=1/);
      await expect(installed.locator('#portalApp, #v3-results, #journey')).toHaveCount(0);
    }
    const gate = installed.locator('#app-account-gate');
    // Corrupt persisted credentials still carry plausible display metadata.
    await installed.evaluate(() => localStorage.setItem('gaojiu-account-v1', JSON.stringify({
      access_token:'invalid-test-credential', refresh_token:'invalid', expires_at: Math.floor(Date.now()/1000)+3600,
      user:{id:'fixture',email:'mobile-v4@example.test',email_confirmed_at:'2026-01-01T00:00:00Z',is_anonymous:false}
    })));
    await installed.reload();
    await expect(gate.locator('[role=status]')).toContainText('重新登录');
    await expect(installed.locator('#journey')).toHaveCount(0);
    await gate.getByLabel('邮箱').fill(email);
    await gate.getByLabel('密码').fill('Incorrect-for-test!');
    await gate.getByRole('button', {name:'登录', exact:true}).click();
    await expect(gate.locator('[role=status]')).toContainText('邮箱或密码有误');
    await gate.getByLabel('密码').fill(password);
    await gate.getByRole('button', {name:'登录', exact:true}).click();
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
    await installed.goto(site + '/index.html#my');
    await expect(installed.locator('#accountEntry')).toHaveText('我的账号');
    await installed.locator('#accountEntry').click();
    await installed.locator('[data-logout]').click();
    await expect(gate).toBeVisible();
    await installed.goBack();
    await expect(gate).toBeVisible();
    await expect(installed.locator('#journey')).toHaveCount(0);
  } finally { await mobile.close(); }
});
