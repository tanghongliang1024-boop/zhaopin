'use strict';
// A synthetic Hunan student, using an isolated static site or an approved read-only smoke origin.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {chromium}=require('playwright');
const {VIEW_SITE:site,VIEW_EVIDENCE:dest}=process.env;
if(site)assert.ok(['https://139.199.78.12/zhaopin/','https://tanghongliang1024-boop.github.io/zhaopin/'].includes(site));
const base=site||'http://first.localhost/';
const profile={province:'湖南',year:'2026',batch:'本科批',examType:'普通类',track:'新高考选科',subjects:['物理','化学','生物'],score:'600',rank:'18876',scoreMode:'estimate'};
async function run(browser,width,height,year='2026'){
 const ctx=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',serviceWorkers:'block'});
 const page=await ctx.newPage(),errors=[];
 page.setDefaultTimeout(site?50000:6500);
 page.on('pageerror',error=>errors.push(error.message));
 page.on('response',r=>{if(r.status()>=400)errors.push([r.status(),r.url()])});
 await page.route('**/*',route=>{
   const req=route.request(),u=new URL(req.url());
   if(!u.href.startsWith(base)||!['GET','HEAD'].includes(req.method())){errors.push(req.method()+' '+u.origin);return route.abort()}
   if(site)return route.continue();
   const file=path.join('dist',u.pathname.slice(1)||'index.html');
   return fs.existsSync(file)&&fs.statSync(file).isFile()?route.fulfill({path:file}):route.abort();
 });
 await page.addInitScript(p=>localStorage.setItem('gaojiu:admissions-profile:1',JSON.stringify(p)),{...profile,year,rank:year==='2026'?'18876':''});
 const shot=async label=>{if(dest){fs.mkdirSync(dest,{recursive:true});await page.screenshot({path:path.join(dest,year+'-'+width+'x'+height+'-'+label+'.png')})}};
 const check=async(sel,what)=>{
  const locator=page.locator(sel).first();
  assert.ok(await locator.isVisible(),what+'已渲染');
  const result=await locator.evaluate(el=>{
    const r=el.getBoundingClientRect();
    const seen=(x,y)=>{const hit=document.elementFromPoint(x,y);return hit&&(el.contains(hit)||hit===el)};
    const x=(r.left+r.right)/2;
    return {top:Math.round(r.top),bottom:Math.round(r.bottom),height:innerHeight,
     usable:r.width>0&&r.height>0&&r.left>=0&&r.right<=innerWidth+.5&&r.top>=0&&r.bottom<=innerHeight&&!!seen(x,r.top+3)&&!!seen(x,r.bottom-3)};
  });
  assert.ok(result.usable,what+'应在可操作区域 '+JSON.stringify(result));
 };
 try{
  await page.goto(base+'#admissions/plans',{waitUntil:'domcontentloaded'});
  const host=page.locator('.ad-recommend');
  if(year!=='2026')await host.getByRole('button',{name:'查看 2026 年历史演练'}).click();
  await host.locator('.rec-card .rec-expand').first().waitFor();
  await shot('first');
  if(year==='2026'){
    assert.equal(await page.evaluate(()=>scrollY),0,'打开本页无需自动滚动');
    await check('.ad-recommend .rec-bands','冲稳保');
    await check('[data-rec-search]','搜索');
    if(height>=750)await check('.ad-recommend .rec-card h3','第一所推荐院校');
    if(width>=1100)await check('.ad-recommend .rec-card .rec-expand','可填专业');
    const hint=await host.locator('[data-rec-search]').evaluate(el=>{
      const style=getComputedStyle(el),box=document.createElement('span');
      box.style.cssText='position:fixed;visibility:hidden;white-space:pre;inset:0 auto auto 0';
      box.style.font=getComputedStyle(el,'::placeholder').font||style.font;
      box.textContent=el.placeholder;el.after(box);
      const pixels=box.getBoundingClientRect().width;box.remove();
      return {text:el.placeholder,needed:Math.ceil(pixels),available:el.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight)};
    });
    assert.match(hint.text,/名称或代码/);
    assert.ok(hint.available>=hint.needed,'搜索提示完整可读 '+JSON.stringify(hint));
    assert.match(await host.innerText(),/同分位次\s*18384–18876/);
    await check('.rec-range','同分位次范围');
    const profileHeader=page.locator('.ad-profile');
    assert.match(await profileHeader.innerText(),/2026 年高考/);
    assert.match(await profileHeader.innerText(),/600 分/);
    assert.match(await profileHeader.innerText(),/18876/);
    assert.match(await profileHeader.innerText(),/物理.+化学.+生物/);
    const policy=host.locator('details.rec-policy');
    const disclosure=policy.locator('summary');
    assert.equal(await disclosure.count(),1,'可用键盘展开的分档与数据说明');
    await check('.rec-policy summary','口径及数据缺口');
    assert.match(await disclosure.innerText(),/分档/);
    assert.match(await disclosure.innerText(),/演练/);
    assert.match(await disclosure.innerText(),/未收全|不完整/);
    assert.equal(await policy.evaluate(d=>d.open),false);
    await disclosure.focus();
    await disclosure.press('Enter');
    assert.ok(await policy.evaluate(d=>d.open));
    const copy=await policy.innerText();
    for(const term of ['不会提交至考试院','不代表不招生','同分末位','分档','等效分','本次已收录','暂无可核数据','首次保存志愿'])assert.ok(copy.includes(term),term);
    await shot('expanded');
    await disclosure.press('Space');
    assert.equal(await policy.evaluate(d=>d.open),false);
    assert.ok(await disclosure.evaluate(e=>e===document.activeElement));
    for(const name of ['管理方案','历年同分位次','投档线查询'])assert.ok(await host.getByRole('button',{name,exact:true}).isVisible(),name);
    assert.ok(await profileHeader.getByRole('link',{name:'修改高考信息'}).isVisible());
  }
  const input=host.locator('[data-rec-search]');
  const card=host.locator('article.rec-card');
  const stable=host.locator('[data-band="稳"]');
  const keep=host.locator('[data-band="保"]');
  const tally=host.locator('.rec-total');
  const focused=locator=>locator.evaluate(el=>el===document.activeElement);
  const failures=[];
  async function attempt(name,verify){
    try{await verify()}catch(e){failures.push(name+' '+e.message);await shot(name+'-failed')}
  }
  if(year!=='2026'){
    await page.locator('.ad-profile').getByText(/2026 年参考位次 18876/).first().waitFor();
    await attempt('history',async()=>{
      await check('.rec-audit','历史年只读提醒');
      assert.match(await host.locator('.rec-audit').innerText(),new RegExp('不写入 '+year+' 年志愿表'));
      await check('.ad-recommend .rec-bands','历史演练冲稳保');
      await check('[data-rec-search]','历史演练搜索');
      assert.match(await host.innerText(),/历史演练.+2026/);
      assert.match(await page.locator('.ad-profile').innerText(),/2026 年参考位次 18876/);
    });
  }
  await attempt('keyboard',async()=>{
    await stable.focus();
    await page.keyboard.press('Enter');
    assert.equal(await stable.getAttribute('aria-pressed'),'true');
    assert.ok(await focused(stable),'选择稳妥后保留键盘焦点');
    await page.keyboard.press('Tab');
    assert.ok(await focused(keep),'按 Tab 移到保底');
    await page.keyboard.press('Space');
    assert.equal(await keep.getAttribute('aria-pressed'),'true');
    assert.ok(await focused(keep),'选择保底后保留键盘焦点');
    await page.keyboard.press('Shift+Tab');
    assert.ok(await focused(stable),'按 Shift+Tab 回稳妥');
  });
  await host.locator('[data-band="全部"]').click();
  await attempt('more',async()=>{
    const more=host.getByRole('button',{name:'显示更多',exact:true});
    for(const method of ['keyboard','click']){
      const previous=await card.locator('h3').allInnerTexts();
      assert.equal(previous.length,method==='keyboard'?6:18);
      if(method==='keyboard'){
        await more.focus();
        await page.keyboard.press('Enter');
      }else await more.click();
      const current=await card.locator('h3').allInnerTexts();
      assert.equal(current.length,previous.length+12);
      assert.deepEqual(current.slice(0,previous.length),previous);
      const first=card.nth(previous.length);
      assert.ok(await focused(first.locator('h3')),'加载后焦点移至首个新增院校标题');
      await check('.rec-card h3:focus','新增院校标题');
      await page.keyboard.press('Tab');
      assert.ok(await first.evaluate(el=>el.contains(document.activeElement)),'从新增的首校继续浏览');
    }
  });
  await attempt('composition',async()=>{
    // Synthetic composition events exercise the browser handlers without a system IME.
    const before=await tally.innerText();
    await input.focus();
    await input.evaluate(el=>{
      el.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));
      el.value='wu han';
      el.dispatchEvent(new InputEvent('input',{bubbles:true,isComposing:true}));
      el.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,isComposing:true,cancelable:true}));
    });
    assert.ok(await focused(input),'输入法确认候选时不抢焦点');
    assert.equal(await tally.innerText(),before,'拼音组合中不改变搜索结果');
    await input.evaluate(el=>{
      el.value='武汉大学 213';
      el.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true,data:el.value}));
    });
    assert.ok(await focused(input),'中文输入完成后仍可继续输入');
    assert.equal(await card.count(),1);
    assert.match(await card.innerText(),/武汉大学.+213/);
    await input.fill('');
  });
  for(const method of ['button','enter','empty']){
    await attempt(method,async()=>{
      const empty=method==='empty';
      await input.fill(empty?'无此院校的检索样本':'武汉大学 213');
      assert.ok(await focused(input),'输入时不自动跳转');
      if(method==='button')await host.getByRole('button',{name:'搜索',exact:true}).click();
      else await input.press('Enter');
      assert.ok(await focused(tally),'明确搜索后移至结果');
      await check('.rec-total','搜索结果计数或空提示');
      if(empty){
        assert.match(await tally.innerText(),/未匹配/);
        assert.equal(await card.count(),0);
      }else{
        assert.equal(await card.count(),1);
        assert.match(await card.innerText(),/武汉大学.+213/);
        await check('.rec-card h3','首个搜索结果');
        await shot('result-'+method);
      }
    });
  }
  await input.fill('武汉大学 213');
  assert.equal(await card.count(),1);
  await card.locator('.rec-expand').click();
  const dialog=page.getByRole('dialog',{name:year==='2026'?'可填专业':'查看专业'});
  await dialog.waitFor();
  if(year!=='2026'){
    const save=dialog.getByRole('button',{name:'保存志愿'});
    assert.equal(await save.count(),1,'只读弹窗保留禁用的保存按钮');
    assert.ok(await save.isDisabled());
    assert.match(await dialog.innerText(),/历史演练仅供浏览/);
    assert.equal(await dialog.getByRole('button',{name:'加入志愿表'}).count(),0);
  }
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'detached'});
  assert.equal(await input.inputValue(),'武汉大学 213');
  if(year!=='2026'){
    await host.getByRole('button',{name:'返回高考信息年份'}).click();
    await host.getByRole('button',{name:'查看 2026 年历史演练'}).waitFor();
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('gaojiu:admissions-profile:1')).year),year);
  }
  assert.deepEqual(failures,[]);
  assert.deepEqual(errors,[]);
  console.log('PASS',width,height,year,base);
 } finally {await ctx.close()}
}
(async()=>{
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||(process.platform==='win32'?'chrome':undefined)});
 const failures=[];
 try{for(const [w,h,y] of [[1280,850],[1223,757],[1110,768],[1024,768],[768,1024],[495,860],[492,854],[390,844],[375,812],[344,768],[340,760],[320,640],[320,568],[320,640,'2027'],[375,812,'2028'],[375,812,'2029']])try{await run(browser,w,h,y)}catch(e){console.error('FAIL',w,h,y||'2026',e.message);failures.push([w,h,y])}}
 finally{await browser.close()}
 assert.deepEqual(failures,[]);
})();
