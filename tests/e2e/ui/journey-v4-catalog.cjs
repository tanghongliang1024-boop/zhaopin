const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {build}=require('esbuild');
const {chromium,expect}=require('@playwright/test');

(async()=>{
  const root=path.resolve(__dirname,'../../..');
  const bundle=await build({entryPoints:[path.join(root,'src/bootstrap/journey-v4.ts')],bundle:true,write:false,format:'iife',target:'es2022'});
  const browser=await chromium.launch({...(process.platform==='win32'?{channel:'chrome'}:{})});
  try{
    const page=await browser.newPage({viewport:{width:320,height:850}});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.clock.setFixedTime(new Date('2026-12-03T14:00:00+08:00'));
    await page.route('**/*',async route=>{
      const p=new URL(route.request().url()).pathname;
      if(p==='/journey.html')return route.fulfill({contentType:'text/html;charset=utf-8',body:await fs.readFile(path.join(root,'dist/journey.html'))});
      if(p==='/journey-v4.css')return route.fulfill({contentType:'text/css',body:await fs.readFile(path.join(root,'src/modules/journey-ui-v4/web/journey-v4.css'))});
      if(p==='/journey-v4.js')return route.fulfill({contentType:'text/javascript',body:bundle.outputFiles[0].text});
      const body=p==='/account-service.js'?`window.GaojiuAccount={ready:async()=>{},user:()=>null,subscribe:()=>()=>{},journeyFeatures:async()=>({recommendations:true,transfer:true,notifications:true,schoolReports:true}),journeyPolicy:async()=>({admissions:null,study:null,career:null})}`:'';
      return route.fulfill({contentType:'text/javascript',body});
    });
    await page.goto('https://journey.test/journey.html');
    const select=page.getByLabel('选择职业',{exact:true});
    await expect(select.locator('option')).toHaveCount(80);
    await select.selectOption('electrical-automation');
    await expect(page.getByLabel('目标城市',{exact:true}).locator('option')).toHaveCount(374);
    await page.getByLabel('目标城市',{exact:true}).selectOption('430100');
    await page.getByLabel('对照城市').selectOption('420100');
    const comparison=page.getByRole('region',{name:'城市对照'});
    await expect(comparison).toContainText('电气自动化 · 2027届');
    await expect(comparison.getByRole('heading',{name:'长沙',exact:true})).toBeVisible();
    await expect(comparison.getByRole('heading',{name:'武汉',exact:true})).toBeVisible();
    await expect(comparison).toContainText('未达到可比样本门槛');
    await page.getByLabel('专业目录层次').selectOption('college');
    await page.getByLabel('专业名称或代码').fill('460306');
    await page.getByRole('button',{name:'查专业方向'}).click();
    await page.getByLabel('匹配的专业').selectOption('460306');
    await expect(page.getByRole('region',{name:'职业与专业目录'})).toContainText('电气自动化技术');
    await page.getByRole('button',{name:'求职与录用',exact:true}).click();
    await page.getByLabel('求职职业',{exact:true}).selectOption('school-teacher');
    await page.getByLabel('求职城市',{exact:true}).selectOption('430100');
    await page.getByLabel('毕业届别',{exact:true}).fill('2026');
    await page.getByLabel('毕业届别',{exact:true}).press('Tab');
    const job=page.getByRole('region',{name:'查找岗位'}).locator('article').filter({hasText:'语文'}).first();
    await expect(job).toContainText('已截止');
    await job.getByRole('button',{name:'核对岗位及条款'}).click();
    await expect(page.getByRole('region',{name:'所选岗位'})).toContainText('高级中学或中等职业学校教师资格');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    assert.deepEqual(errors,[]);
    console.log('V4 public UI: production bundle, 80 careers, 373 regions, sourced city comparison, college code and historical Changsha teaching post passed.');
  } finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
