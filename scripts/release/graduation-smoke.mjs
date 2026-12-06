import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {chromium, expect} from '@playwright/test';

const roots = [
  'https://tanghongliang1024-boop.github.io/zhaopin/',
  'https://xiangqi-careers-board.tanghongliang1024.chatgpt.site/',
];
const digest = value => createHash('sha256').update(value).digest('hex');
const files = ['graduate.js','graduate.css','account-service.js'];
const cwd = new URL('../../',import.meta.url);
const revision = execFileSync('git',['rev-parse','HEAD'],{cwd,encoding:'utf8'}).trim();
const expectedHashes = Object.fromEntries(files.map(file => [
  file, digest(execFileSync('git',['cat-file','blob',revision+':dist/'+file],{cwd,maxBuffer:16*1024*1024})),
]));
const browser = await chromium.launch({channel:'chrome'});
try {
  for (const root of roots) {
    const context = await browser.newContext({viewport:{width:320,height:800},serviceWorkers:'block'});
    context.setDefaultTimeout(30_000);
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
      const responses = new Map();
      page.on('response', response => {
        const request = response.request();
        if (request.frame() === page.mainFrame() && ['script','stylesheet'].includes(request.resourceType())) {
          responses.set(response.url(),response);
        }
      });
      await page.locator('a[href*="graduate.html"]:visible').first().click();
      await expect(page.getByRole('heading',{name:'毕业选岗',exact:true})).toBeVisible();
      await page.waitForLoadState('load');
      const hashes = {}, statuses = {};
      for (const file of files) {
        const attribute = file.endsWith('.js') ? 'src' : 'href';
        const tag = attribute === 'src' ? 'script' : 'link[rel="stylesheet"]';
        const asset = page.locator(`${tag}[${attribute}*="${file}"]`);
        await expect(asset,`Asset tag for ${file}`).toHaveCount(1);
        const url = new URL(await asset.evaluate((element,attr) => element[attr],attribute));
        expect(url.origin,file).toBe(new URL(page.url()).origin);
        const response = responses.get(url.href);
        expect(response,`Browser response for ${url.href}`).toBeDefined();
        statuses[file]=response.status();
        expect(statuses[file],url.href).toBe(200);
        hashes[file]=digest(await response.body());
        expect(hashes[file],url.href).toBe(expectedHashes[file]);
      }
      const careers=page.locator('#v3-career'), regions=page.locator('#v3-region');
      await expect(careers.locator('option')).toHaveCount(81);
      await expect(regions.locator('option')).toHaveCount(374);
      await careers.selectOption('ai-application');
      await page.getByLabel('职业方向').selectOption('ai-forward-deployed-engineer');
      await expect(page.locator('[data-job-id="ztccloud-2027-fde"]')).toBeVisible();
      await careers.selectOption({label:'铁路车辆检修工'});
      const job = page.locator('article[data-job-id]').filter({hasText:'铁路动客车检修操作技能岗位'});
      await job.getByRole('button',{name:'加入比较'}).click();
      await expect(page.locator('#v3-compare')).toContainText('铁路动客车检修操作技能岗位');
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
      expect(errors).toEqual([]);
      expect(unexpectedWrites).toEqual([]);
      console.log(JSON.stringify({url:page.url(),checkedAt:new Date().toISOString(),careers:await careers.locator('option[value]:not([value=""])').count(),regions:373,
        viewport:320,revision,statuses,hashes,applicationWrites:unexpectedWrites,pageErrors:errors}));
    } finally {await context.close();}
  }
} finally {await browser.close();}
