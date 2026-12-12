const {chromium}=require('@playwright/test');
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');

(async()=>{
  const browser=await chromium.launch({headless:true,channel:'chrome'});
  try {
    const page=await browser.newPage({serviceWorkers:'block',viewport:{width:320,height:800}});
    page.setDefaultTimeout(8000);
    await page.clock.setFixedTime(new Date('2026-12-12T20:27:00+08:00'));
    const base='https://audit.example.test/';
    await page.route('**/*',route=>{
      const url=new URL(route.request().url());
      const file=path.resolve('dist','.'+(url.pathname==='/'?'/index.html':url.pathname));
      if (url.origin!==new URL(base).origin || !file.startsWith(path.resolve('dist')+path.sep) ||
          !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.abort();
      return route.fulfill({path:file});
    });
    await page.goto(base+'#growth/targets');
    await page.getByRole('button',{name:'添加职业目标',exact:true}).click();
    await page.getByLabel('目标 1 · 职业').selectOption('software-testing');
    await page.getByRole('button',{name:'全选该目标的试点地区'}).click();
    await page.evaluate(()=>{
      window.POSITIONS=[{company:'核查示例',title:'软件测试工程师',code:'post',
        source:'https://example.test/notice',location:'长沙市某某科技有限公司',
        requirements:'需接受出差或倒班，二者任选其一',deadline:'2027-05-20'}];
    });
    await page.getByRole('link',{name:'真实岗位',exact:true}).click();
    await page.getByLabel('岗位范围').selectOption('all');
    const row=page.locator('.gr-job').filter({hasText:'核查示例'});
    const body=await row.innerText();
    for(const text of ['地区依据：具体工作地待确认','本地记录版本','来源版本未提供','资料核验时间：未知',
      '需接受出差或倒班，二者任选其一','无法确认对应的站内详情']){
      assert.ok(body.includes(text),text);
    }
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=320));
    console.log('Growth UI fixture passed: original wording, uncertain city, revision source, missing detail and 320px.');
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
