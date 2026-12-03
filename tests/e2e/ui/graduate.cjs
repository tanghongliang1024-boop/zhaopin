const assert = require('node:assert/strict');
const {chromium} = require('@playwright/test');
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
    const errors = [];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
    await page.goto(base);
    const entry = page.locator('a[href*="graduate.html"]:visible').first();
    assert.ok(await entry.count(),'首页缺少毕业选岗入口');
    await entry.click();
    await page.getByRole('heading',{name:'毕业选岗',exact:true}).waitFor();
    assert.equal(await page.locator('#v3-career option').count(),31);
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
    console.log('Graduate UI: public entry, 30 careers, unknown coverage, comparison, login gate and 320px viewport passed.');
  } finally {await browser.close(); await new Promise(resolve=>server.close(resolve));}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
