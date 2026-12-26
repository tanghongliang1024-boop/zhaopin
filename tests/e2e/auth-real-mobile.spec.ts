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
    // Exercise the installed deep link used by graduate.html. Hold each local
    // file at the WebView boundary, without timers or relying on network speed.
    function barrier() {
      let release!: () => void;
      const promise = new Promise<void>(resolve => { release = resolve; });
      return {promise, release};
    }
    const jobLink = site + '/index.html#positions?career=datacenter-operations';
    for (const blocked of ['account-ui.js', 'jobs.js']) {
      const switching = await mobile.newPage();
      const pause = barrier();
      const files:string[] = [];
      switching.on('request', request => files.push(new URL(request.url()).pathname));
      await switching.route('**/'+blocked+'*', async route => {
        await pause.promise;
        await route.fallback();
      });
      try {
        const requested = switching.waitForRequest('**/'+blocked+'*');
        await switching.goto(jobLink, {waitUntil:'commit'});
        await requested;
        await switching.locator('.brand').click();
        await switching.locator('#portalApp a[href="#admissions"]').click();
        await expect(switching).toHaveURL(site + '/index.html#admissions');
        if (blocked === 'account-ui.js') pause.release();
        // A file already being read by a previous route can't hold the new route.
        await expect.soft(switching.locator('#admissionsApp [data-plan-years]').first()).toBeVisible();
        pause.release();
        await expect(switching.locator('#admissionsApp [data-plan-years]').first()).toBeVisible();
        if (blocked === 'jobs.js') {
          await switching.waitForFunction(() => Array.isArray((window as unknown as {RECRUITMENT: unknown}).RECRUITMENT));
          await switching.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
        }
        if (blocked === 'account-ui.js') expect.soft(files).not.toContain('/jobs.js');
        expect.soft(files).not.toContain('/art.js');
        for (const file of ['/positions.js','/workbook.js','/updates.js','/app.js'])
          expect.soft(files).not.toContain(file);
      } finally {
        pause.release();
        await switching.close();
      }
    }
    // Two board links need the same base scripts. The new visit must join
    // the live request, without starting the next table early or duplicating it.
    const shared = await mobile.newPage();
    const base = barrier();
    const fetched:string[] = [];
    shared.on('request', request => fetched.push(new URL(request.url()).pathname));
    await shared.route('**/jobs.js*', async route => {
      await base.promise;
      await route.fallback();
    });
    try {
      const firstTable = shared.waitForRequest('**/jobs.js*');
      await shared.goto(jobLink, {waitUntil:'commit'});
      await firstTable;
      await shared.locator('.gj-career-nav [data-nav=board]').click();
      await expect(shared).toHaveURL(site + '/index.html#positions?find=1');
      await shared.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => done())));
      expect.soft(fetched).not.toContain('/positions.js');
      base.release();
      await expect(shared.locator('#cards .articlebtn').first()).toBeVisible();
      for (const file of ['/jobs.js','/positions.js','/workbook.js','/updates.js','/app.js'])
        expect(fetched.filter(name => name === file)).toHaveLength(1);
    } finally {
      base.release();
      await shared.close();
    }
    const holdAccount = barrier();
    const holdJobs = barrier();
    await installed.setViewportSize({width:820,height:844});
    // Neither missing nor slow artwork should hold a user-initiated tool.
    const holdArt = barrier();
    const artwork = installed.waitForRequest('**/art.js*');
    await installed.route('**/art.js*', async route => {
      await holdArt.promise;
      await route.abort();
    });
    await installed.route('**/account-ui.js*', async route => {
      await holdAccount.promise;
      await route.fallback();
    });
    await installed.route('**/jobs.js*', async route => {
      await holdJobs.promise;
      await route.fallback();
    });
    const accountRequest = installed.waitForRequest('**/account-ui.js*');
    const jobsRequest = installed.waitForRequest('**/jobs.js*');
    await installed.goto(jobLink, {waitUntil:'commit'});
    const mountedFiles = () => installed.locator('head > script[src]').evaluateAll(nodes =>
      nodes.map(script => new URL((script as HTMLScriptElement).src).pathname));
    try {
      await accountRequest;
      expect(await mountedFiles()).not.toContain('/jobs.js');
      holdAccount.release();
      await jobsRequest;
      expect(await mountedFiles()).not.toContain('/positions.js');
      expect.soft(await mountedFiles()).not.toContain('/art.js');
    } finally {
      holdAccount.release();
      holdJobs.release();
    }
    await expect(installed.locator('#careerFilter')).toHaveValue('datacenter-operations');
    await expect(installed.locator('#cards .articlebtn').first()).toBeVisible();
    await expect(installed.locator('#careerToolsNav [data-career-tool=resume]')).toBeVisible();
    try {
      await artwork;
      await installed.locator('#careerToolsNav [data-career-tool=resume]').click();
      await expect(installed.locator('#ct-resume-text')).toBeVisible();
    } finally {
      holdArt.release();
    }
    await expect(installed.locator('#skyline')).toHaveAttribute('hidden', '');
    await installed.locator('[data-close-tool]').click();
    await installed.setViewportSize({width:390,height:844});
    await installed.goto(site + '/index.html#my');
    await expect(installed.locator('#accountEntry')).toHaveText('我的账号');
    await installed.locator('#accountEntry').click();
    await installed.locator('[data-logout]').click();
    await expect(gate).toBeVisible();
    await installed.goBack();
    await expect(gate).toBeVisible();
    await expect(installed).toHaveURL(jobLink);
    await expect(installed.locator('#careersApp, #careerFilter, #cards')).toHaveCount(0);
    await installed.goBack();
    await expect(installed).toHaveURL(site + '/journey.html');
    await expect(gate).toBeVisible();
    await expect(installed.locator('#journey')).toHaveCount(0);
  } finally { await mobile.close(); }
});
