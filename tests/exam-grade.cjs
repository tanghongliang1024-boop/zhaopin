'use strict';
// User example and explicit school-year fixtures in docs/testing/exam-grade-428.md.
// Local by default. Public smoke mode accepts only read-only static deployments.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const site=process.env.GRADE_SITE;
if (site) assert.ok(['https://139.199.78.12/zhaopin/','https://tanghongliang1024-boop.github.io/zhaopin/'].includes(site));
const evidence=process.env.GRADE_EVIDENCE;
const expected=[
  ['2027','高三2027年高考'],['2028','高二2028年高考'],['2029','高一2029年高考'],['2026','往届2026年高考']
];
const layouts=[[1280,820,'profile'],[375,812,'plans'],[320,640,'profile']];
async function run(browser,[width,height,start]){
  const context=await browser.newContext({viewport:{width,height},serviceWorkers:'block',reducedMotion:'reduce',timezoneId:'America/Los_Angeles'});
  const page=await context.newPage(),base=site||'http://grades.test/',root=width===1280?'.':'dist';
  const errors=[],blocked=[],bad=[],trace=[];
  page.on('pageerror',err=>errors.push(err.message));
  page.on('response',r=>{if(r.status()>=400)bad.push([new URL(r.url()).pathname,r.status()])});
  page.setDefaultTimeout(site?45000:8000);
  await page.route('**/*',r=>{
    const req=r.request(),u=new URL(req.url());
    if(!req.url().startsWith(base)||req.method()!=='GET'){
      blocked.push([u.origin,req.method()]);return r.abort();
    }
    if(site)return r.continue();
    const file=path.join(root,u.pathname.slice(1)||'index.html');
    if(!fs.existsSync(file)||!fs.statSync(file).isFile()){
      blocked.push([u.pathname,'missing']);return r.abort();
    }
    return r.fulfill({path:file});
  });
  const form=page.getByRole('dialog',{name:'请填写您的高考信息'});
  const grade=form.getByRole('combobox',{name:'所属年级',exact:true});
  const field=name=>form.locator('[name='+name+']');
  const shot=async name=>{
    if(!evidence)return;
    fs.mkdirSync(evidence,{recursive:true});
    await page.screenshot({path:path.join(evidence,width+'-'+name+'.png')});
  };
  async function verify(year,text,note){
    await grade.scrollIntoViewIfNeeded();
    const state=await grade.evaluate(select=>{
      const css=getComputedStyle(select),r=select.getBoundingClientRect();
      const ctx=document.createElement('canvas').getContext('2d');
      ctx.font=[css.fontWeight,css.fontSize,css.fontFamily].join(' ');
      const label=select.selectedOptions[0].label;
      return {year:select.value,text:label,
        fits:select.clientWidth-parseFloat(css.paddingLeft)-parseFloat(css.paddingRight)-22,
        textWidth:ctx.measureText(label).width,
        hit:select===document.elementFromPoint(r.left+r.width/2,r.top+r.height/2),
        inDialog:select.closest('dialog').scrollWidth<=select.closest('dialog').clientWidth,
        inView:r.left>=0 && r.right<=innerWidth};
    });
    trace.push({note,...state});
    assert.deepEqual([state.year,state.text],[year,text],note);
    assert.ok(state.fits>=state.textWidth && state.inView && state.hit && state.inDialog,note+' '+JSON.stringify(state));
    assert.match(await form.locator('.exam-batch').innerText(),new RegExp('^'+year+' 年'));
  }
  const verifyRank=async()=>{
    const label=form.locator('.exam-range');
    await label.filter({hasText:/同分位次|未收录|查询失败|暂无.*位次/}).waitFor();
    assert.equal(await form.getByRole('spinbutton',{name:'对应位次'}).inputValue(),'18876','湖南物理 600 分，各届都应显示已公布的 2026 年同分末位');
    assert.match(await label.innerText(),/2026 年.*18384.*18876/);
  };
  const options=()=>grade.locator('option').evaluateAll(opts=>opts.map(o=>[o.value,o.label]));
  const profile=()=>page.evaluate(()=>window.GaojiuAdmissions.getProfile());
  const open=async()=>{await page.goto(base+'#admissions/profile');await grade.waitFor()};
  const save=async year=>{
    await form.getByRole('button',{name:'保存高考信息',exact:true}).click();
    await page.waitForURL('**/#admissions/plans');
    await form.waitFor({state:'hidden'});
    await page.locator('#ad-create-plan').waitFor();
    assert.equal((await profile()).year,year);
    assert.ok((await page.locator('.ad-profile').innerText()).includes(year+' 年高考'));
  };
  try{
    await page.clock.setFixedTime(new Date('2026-12-28T07:39:36Z'));
    await page.goto(base+'#admissions/'+start,{waitUntil:'domcontentloaded'});
    await grade.waitFor();
    await shot('01-new');
    assert.deepEqual(await options(),expected,'完整名称与真正保存的年份必须同时匹配');
    await verify('2027','高三2027年高考','新访客');
    await field('province').selectOption('湖南');
    for(const s of ['物理','化学','生物'])await form.locator('input[value="'+s+'"]').check();
    await field('score').fill('600');
    await verifyRank();
    await grade.selectOption({label:'往届2026年高考'});
    await verify('2026','往届2026年高考','往届演练');
    await verifyRank();
    assert.match(await field('batch').innerText(),/批次线 400/);
    for(const [value,label] of [expected[2],expected[1],expected[0]]){
      await grade.selectOption({label});
      await verify(value,label,'按完整文案选择');
      await verifyRank();
      assert.doesNotMatch(await field('batch').innerText(),/批次线|推荐/);
      await shot('02-select-'+value);
      await save(value);
      await page.locator('.ad-recommend').getByText(/未使用其他年份替代/).waitFor();
      assert.equal(await page.locator('.ad-recommend article').count(),0);
      assert.equal((await profile()).rank,'','跨年估算不能写入本届正式位次');
      await page.locator('.ad-profile').filter({hasText:/2026 年参考位次 18876/}).waitFor();
      assert.match(await page.locator('.ad-simulation strong').first().innerText(),/2026 年参考位次 18876/);
      if(value==='2029'){
        await page.locator('.ad-recommend').getByText('查看 2026 年历史演练').click();
        await page.getByText(/不写入 2029 年志愿表/).waitFor();
        assert.equal((await profile()).year,'2029');
        await page.getByRole('button',{name:'返回高考信息年份'}).click();
        await page.locator('.ad-recommend').getByText(/未使用其他年份替代/).waitFor();
        await page.locator('#ad-create-plan [name=name]').fill('合成测试表');
        await page.locator('#ad-create-plan button').click();
        await page.locator('#ad-plan-select option').filter({hasText:'合成测试表 · 湖南 2029'}).waitFor({state:'attached'});
      }
      await page.reload();
      await page.locator('#ad-plan-select').waitFor();
      assert.equal((await profile()).year,value,'刷新后高考年份');
      assert.equal(await page.locator('#ad-plan-select option').allTextContents().then(t=>t.join()),'合成测试表 · 湖南 2029');
      await page.getByRole('link',{name:'修改高考信息',exact:true}).click();
      await verify(value,label,'保存刷新后再编辑');
      await verifyRank();
      await shot('03-reopen-'+value);
    }
    await form.getByText('艺术类',{exact:true}).click();
    await grade.selectOption({label:'高一2029年高考'});
    await field('culture').fill('500');await field('artScore').fill('220');
    await verify('2029','高一2029年高考','艺术类');
    assert.equal(await field('combined').inputValue(),'');
    await save('2029');
    assert.equal((await profile()).examType,'艺术类');
    await page.clock.setFixedTime(new Date('2027-08-31T16:00:00Z'));
    await open();
    await verify('2029','高二2029年高考','换届仍保留高考年份');
    assert.deepEqual(await options(),[['2028','高三2028年高考'],['2029','高二2029年高考'],['2030','高一2030年高考'],
      ['2027','往届2027年高考'],['2026','往届2026年高考']]);
    await shot('04-rollover');
    await grade.selectOption({label:'高一2030年高考'});
    await form.getByRole('button',{name:'关闭',exact:true}).click();
    await page.waitForURL('**/#admissions');
    await open();
    await verify('2029','高二2029年高考','取消不改原年');
    assert.deepEqual({errors,blocked,bad},{errors:[],blocked:[],bad:[]});
    console.log('PASS',site||root,width,height,start,'2027/28/29 + 往届 2026，保存刷新、2029 方案、历史隔离、艺术、换届及取消',trace.length);
  }catch(e){
    console.error('FAIL',width,height,start,e.message);
    await shot('failure').catch(error=>console.error('screenshot failed',error.message));
    throw e;
  }finally{
    if(evidence)fs.writeFileSync(path.join(evidence,width+'-checks.json'),JSON.stringify({base,width,height,start,trace,errors,blocked,bad},null,2));
    await context.close();
  }
}
(async()=>{
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||(process.platform==='win32'?'chrome':undefined)});
  const failed=[];
  try{
    for(const layout of layouts)try{await run(browser,layout)}catch(error){failed.push(error)}
    await require('./exam-actions.cjs')(browser,{site,evidence});
  }finally{await browser.close()}
  if(failed.length)throw new AggregateError(failed,'所属年级 '+failed.length+' 个浏览器场景未通过');
})().catch(err=>{console.error(err);process.exitCode=1});
