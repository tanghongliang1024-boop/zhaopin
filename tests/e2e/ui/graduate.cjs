const assert = require('node:assert/strict');
const {chromium, expect} = require('@playwright/test');
const {createServer} = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');

async function run() {
  const root = path.resolve(process.env.SITE_ROOT || 'dist');
  const server = createServer(async (req,res) => {
    const url = new URL(req.url,'http://localhost');
    const filename = path.resolve(root, '.' + (url.pathname === '/' ? '/index.html' : url.pathname));
    if (!filename.startsWith(root + path.sep)) {res.writeHead(403).end(); return;}
    try {
      const data = await fs.readFile(filename);
      const type = {'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css'}[path.extname(filename)];
      res.writeHead(200,{'content-type':type || 'application/octet-stream'}).end(data);
    } catch {res.writeHead(404).end();}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base = 'http://127.0.0.1:'+server.address().port;
  const browser = await chromium.launch({...(process.platform==='win32'?{channel:'chrome'}:{})});
  try {
    const page = await browser.newPage({viewport:{width:320,height:800}});
    await page.clock.setFixedTime(new Date('2026-12-03T16:00:00+08:00'));
    const errors = [];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
    await page.goto(base);
    const entry = page.locator('a[href*="graduate.html"]:visible').first();
    assert.ok(await entry.count(),'首页缺少毕业选岗入口');
    await entry.click();
    await page.getByRole('heading',{name:'毕业选岗',exact:true}).waitFor();
    await page.locator('#v3-career option').first().waitFor({state:'attached'});
    const jobSearch = page.getByLabel('岗位条件', {exact:true});
    await jobSearch.fill('fde');
    await expect(page.locator('[data-job-id="ztccloud-2027-fde"]')).toBeVisible();
    await expect(page.locator('[data-job-id="01ai-2027-fde"]')).toBeVisible();
    await jobSearch.fill('');
    await expect(page.locator('#v3-career option')).toHaveCount(32);
    await page.locator('#v3-career').selectOption({label:'AI 前线部署工程师（FDE）'});
    await expect(page.locator('#v3-results aside')).toContainText('与客户梳理业务流程');
    await expect(page.locator('[data-job-id="ztccloud-2027-fde"]')).toBeVisible();
    await page.locator('#v3-career').selectOption('');
    await page.getByLabel('工作省份').selectOption({label:'湖北'});
    assert.ok(await page.locator('#v3-region option[value="420100"]').count());
    assert.equal(await page.locator('#v3-region option[value="430100"]').count(),0);
    await page.getByLabel('工作省份').selectOption('');
    await page.locator('#v3-career').selectOption({label:'AI 产品经理'});
    await page.locator('#v3-region').selectOption('430100');
    assert.match(await page.locator('#v3-results').innerText(),/未盘点|尚未|未完成|未核实/);
    assert.doesNotMatch(await page.locator('#v3-results').innerText(),/已核验可投 0 条/);
    await page.locator('#v3-career').selectOption('');
    await page.locator('#v3-region').selectOption('');
    await page.locator('#v3-kind').selectOption('');
    const textFilter=page.getByLabel('岗位条件',{exact:true});
    await textFilter.fill('导师带教');
    assert.match(await page.locator('#v3-results').innerText(),/已核验可投至少 2 条/);
    await textFilter.fill('合成条件：本站无任何来源包含此字符串');
    assert.equal(await page.locator('[data-job-id]').count(),0);
    const filteredSummary=await page.locator('#v3-results').innerText();
    assert.doesNotMatch(filteredSummary,/已核验可投(?:至少)?\s*\d+\s*条/);
    assert.match(filteredSummary,/盘点未完成/);
    await textFilter.fill('');
    const hvacCard=page.locator('[data-job-id="zime-10411-1"]');
    const source=hvacCard.getByRole('link',{name:'洁净暖通实施工程师助理的招聘原文'});
    assert.equal(await source.count(),1,'岗位卡须提供对应职位的原文链接');
    assert.equal(await source.getAttribute('href'),'https://jy.zime.edu.cn/my/zp_view1.aspx?id=10411');
    await page.locator('[data-job-id="accelink-2027-app-software"]').getByRole('button',{name:'查看岗位'}).click();
    assert.equal(await page.locator('#v3-detail select[data-fact="dev-code"]').count(),1,'现场布尔能力须能选择是或否');
    await page.locator('#v3-detail [data-fact="dev-code"]').selectOption('false');
    await page.getByRole('button',{name:'重新核对'}).click();
    await page.locator('#v3-detail').getByText('有明确缺口',{exact:true}).waitFor();
    const first = page.locator('[data-job-id]').first();
    await first.getByRole('button',{name:'加入比较',exact:true}).click();
    assert.ok(await page.locator('#v3-compare').getByRole('button',{name:'移出比较'}).count());
    await first.getByRole('button',{name:'查看岗位'}).click();
    await page.locator('#v3-detail').getByRole('button',{name:'加入待投递'}).click();
    await page.locator('#accountDialog[open]').waitFor();
    await page.getByRole('button',{name:'关闭账号窗口'}).click();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'320px viewport overflows');
    await require('./graduate-private.cjs').checkPrivate(page,base);
    assert.deepEqual(errors,[]);
    console.log('Graduate UI: public entry, 31 careers, unknown coverage, comparison, login gate and 320px viewport passed.');
  } finally {await browser.close(); await new Promise(resolve=>server.close(resolve));}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
