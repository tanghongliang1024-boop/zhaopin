import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {chromium, expect} from '@playwright/test';

const roots = [
  'https://tanghongliang1024-boop.github.io/zhaopin/',
  'https://xiangqi-careers-board.tanghongliang1024.chatgpt.site/',
];
const digest = value => createHash('sha256').update(value).digest('hex');
const browser = await chromium.launch({channel:'chrome'});
try {
  for (const root of roots) {
    const context = await browser.newContext({viewport:{width:320,height:800}});
    try {
      const page = await context.newPage();
      const errors = [], unexpectedWrites = [];
      page.on('pageerror', e => errors.push(e.message));
      await context.route('**/*', async route => {
        const request = route.request();
        if (['GET','HEAD','OPTIONS'].includes(request.method())) return route.continue();
        if (!new URL(request.url()).pathname.startsWith('/cdn-cgi/')) unexpectedWrites.push(request.method()+' '+new URL(request.url()).pathname);
        return route.abort();
      });
      expect((await page.goto(root))?.status()).toBe(200);
      await page.locator('a[href*="graduate.html"]:visible').first().click();
      await expect(page.getByRole('heading',{name:'毕业选岗',exact:true})).toBeVisible();
      const hashes = {};
      for (const file of ['graduate.js','graduate.css','account-service.js']) {
        const attribute = file.endsWith('.js') ? 'src' : 'href';
        const reference = await page.locator(`[${attribute}*="${file}"]`).getAttribute(attribute);
        const response = await context.request.get(new URL(reference,page.url()).href);
        expect(response.status()).toBe(200);
        hashes[file]=digest(await response.body());
        expect(hashes[file],file).toBe(digest(await readFile(new URL('../../dist/'+file,import.meta.url))));
      }
      const careers=page.locator('#v3-career'), regions=page.locator('#v3-region');
      await expect(careers.locator('option')).toHaveCount(31);
      await expect(regions.locator('option')).toHaveCount(374);
      await careers.selectOption({label:'铁路车辆检修工'});
      const job = page.locator('article[data-job-id]').filter({hasText:'铁路动客车检修操作技能岗位'});
      await job.getByRole('button',{name:'加入比较'}).click();
      await expect(page.locator('#v3-compare')).toContainText('铁路动客车检修操作技能岗位');
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
      expect(errors).toEqual([]);
      expect(unexpectedWrites).toEqual([]);
      console.log(JSON.stringify({url:page.url(),checkedAt:new Date().toISOString(),careers:30,regions:373,
        viewport:320,hashes,applicationWrites:unexpectedWrites,pageErrors:errors}));
    } finally {await context.close();}
  }
} finally {await browser.close();}
