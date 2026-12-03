const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium,expect} = require('@playwright/test');
const {build} = require('esbuild');

async function run() {
  const root = path.resolve(__dirname,'../../..');
  const html = await fs.readFile(path.join(root,'dist/journey.html'),'utf8').catch(()=> '');
  assert.match(html,/<main[^>]+id="journey"/,'学生需要一个可访问的 V4 页面入口');
  const output = await build({
    bundle:true,write:false,platform:'browser',target:'es2022',format:'iife',
    entryPoints:[path.join(__dirname,'journey-v4-fixture.ts')],
  });
  const browser = await chromium.launch({...(process.platform==='win32'?{channel:'chrome'}:{})});
  try {
    const page = await browser.newPage({viewport:{width:320,height:800}});
    page.setDefaultTimeout(5500);
    const errors=[];
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
    await page.route('**/*',async route=>{
      const name=new URL(route.request().url()).pathname;
      if(name==='/journey.html')return route.fulfill({contentType:'text/html; charset=utf-8',body:html});
      if(name==='/journey-v4.js')return route.fulfill({contentType:'text/javascript',body:output.outputFiles[0].text});
      if(name==='/journey-v4.css')return route.fulfill({contentType:'text/css',body:await fs.readFile(path.join(root,'src/modules/journey-ui-v4/web/journey-v4.css'),'utf8')});
      return route.fulfill({contentType:'text/javascript',body:''});
    });
    await page.goto('http://journey.test/journey.html');
    await page.getByRole('heading',{name:'学业与职业规划'}).waitFor();
    await page.getByRole('button',{name:'探索职业与城市'}).click();
    await page.getByLabel('选择职业',{exact:true}).selectOption('school-teacher');
    await expect(page.getByRole('region',{name:'职业资料'})).toContainText('测试试讲材料');
    await expect(page.getByRole('region',{name:'职业资料'}).getByRole('link',{name:'查看职业依据'})).toHaveAttribute('href','https://example.org/teacher');
    await page.getByRole('button',{name:'学期成长',exact:true}).click();
    await expect(page.getByRole('button',{name:'登录后保存个人资料'})).toBeVisible();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'320 像素页面产生水平溢出');
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
}
run().catch(error=>{ console.error(error);process.exitCode=1; });
