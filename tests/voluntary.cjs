'use strict';
// Actions documented in docs/testing/voluntary-flow-427.md. Fresh synthetic guest, no production APIs.
const {chromium}=require('playwright');
const withBrowser=require('./voluntary-browser.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const evidence=process.env.SHEET_EVIDENCE;
const site=process.env.SHEET_SITE;
const profile={province:'湖南',year:'2026',batch:'本科批',examType:'普通类',track:'新高考选科',subjects:['物理','化学','生物'],score:'600',rank:'18876',scoreMode:'estimate'};
const btn=(p,name)=>p.getByRole('button',{name,exact:typeof name==='string'});
const visible=async (locator,reason)=>{
  await locator.waitFor();
  const hit=await locator.evaluate(el=>{
    const b=el.getBoundingClientRect(),x=b.left+b.width/2,y=b.top+b.height/2;
    return {x,y,w:innerWidth,h:innerHeight,ok:x>=0&&y>=0&&x<innerWidth&&y<innerHeight&&el.contains(document.elementFromPoint(x,y))};
  });
  assert.ok(hit.ok,reason+' '+JSON.stringify(hit));
};
async function run(browser,width,height){
 const ctx=await browser.newContext({viewport:{width,height},hasTouch:width<760,serviceWorkers:'block',reducedMotion:'reduce'});
 const page=await ctx.newPage(),base=site||'http://sheet.test/',errors=[],attempts=[];
 page.setDefaultTimeout(site?45000:8000);
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>{
  const req=r.request(),url=new URL(req.url());
  if(!req.url().startsWith(base)||!['GET','HEAD'].includes(req.method())){attempts.push([req.method(),url.origin]);return r.abort()}
  if(site)return r.continue();
  const file=path.join(width===1280?'.':'dist',url.pathname.slice(1)||'index.html');
  return fs.existsSync(file)&&fs.statSync(file).isFile()?r.fulfill({path:file}):r.abort();
 });
 // Exercise both completion orders using local plan data only. Public requests stay untouched.
 const heldYear=!site&&!evidence?(width===375?2025:width===320?2024:0):0;
 let release,held=0;
 if(heldYear){
  const pending=new Promise(resolve=>{release=resolve});
  await page.route('**/province-43-admission-'+heldYear+'-01.json*',async route=>{
   held++;await pending;await route.fallback();
  });
 }
 await page.addInitScript(p=>{if(!localStorage.getItem('gaojiu:admissions-profile:1'))localStorage.setItem('gaojiu:admissions-profile:1',JSON.stringify(p))},profile);
 const shot=async label=>{
  if(evidence){fs.mkdirSync(evidence,{recursive:true});await page.screenshot({path:path.join(evidence,width+'-'+label+'.png')})}
 };
 const nav=page.locator('.vs-nav'),sheet=page.locator('.vs-sheet'),dialog=page.getByRole('dialog',{name:'可填专业'}),field=page.locator('[data-rec-search]');
 const row=(i,spare=false)=>sheet.locator((spare?'.vs-reserve':'.vs-main')+' .vs-row[data-index="'+i+'"]');
 const add=async name=>btn(dialog.locator('.md-card').filter({hasText:name}),'加入志愿表').click();
 const save=async()=>{await btn(dialog,'保存志愿').click();await dialog.waitFor({state:'detached'})};
 const stored=()=>page.evaluate(()=>{const s=JSON.parse(GaojiuChoices.getItem('gaojiu:admissions-plans:1')||'{}');return Object.values(s.plans?.[s.activeId]?.entries||{}).filter(Boolean).sort((a,b)=>a.order-b.order)});
 const enter=async code=>{
   await field.fill('武汉大学');await page.locator('[data-band="全部"]').click();
   const control=page.locator('.rec-expand[data-group="'+code+'"]');
   const card=page.locator('.rec-card').filter({has:control});
   if(code==='213'){
     await control.evaluate(b=>b.scrollIntoView({block:'center'}));
     await visible(control,'首次可填专业入口');
     await shot('00-trigger');
     assert.equal(await control.innerText(),'可填专业(1)');
     assert.match(await card.locator('h3').innerText(),/武汉大学中外合作\s*\[213\s*组\]/);
     assert.match(await card.innerText(),/26年招生\s*2人.*院校代码\s*4201.*选科要求\s*化/s);
     if(width===1280){
       const r=await control.boundingBox();
       assert.deepEqual([r.width,r.height],[130,40]);
     }
   }
   await control.click();await dialog.waitFor();
 };
 const checkWidth=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'页面不能水平溢出');
 const pickMode=async text=>{await sheet.getByRole('radio',{name:text}).check();assert.ok(await sheet.getByRole('radio',{name:text}).isChecked())};
 try{
  await page.goto(base+'#admissions/plans',{waitUntil:'domcontentloaded'});await field.waitFor();
  await enter('213');
  // For the two deliberate out-of-order cases the other year stays blocked
  // until the law row test below. All captures use the completed pharmacy result.
  if(!heldYear){
    const history=dialog.locator('.md-history > span[aria-live="polite"]');
    await history.filter({hasText:/^同省同科类.*无确切记录显示/}).waitFor();
    const drug=dialog.locator('.md-card').filter({hasText:'药学'});
    assert.deepEqual(await drug.locator('.md-await').allInnerTexts(),
      ['2025 年暂无可核资料','2024 年暂无可核资料']);
    const facts=drug.locator('.md-year[data-level="major"][data-year="2026"] span b');
    assert.deepEqual(await facts.allTextContents(),['2人','—','—','—','—','—']);
  }
  await shot('01-picker');
  assert.ok(await btn(dialog,'保存志愿').isDisabled());
  await add('药学');await btn(dialog,'专业1').waitFor();
  assert.deepEqual(await stored(),[],'加入尚未保存');await shot('02-pick');
  await save();await page.locator('.rec-saved').waitFor();
  assert.equal((await stored()).length,1);
  await shot('03-saved');
  assert.equal(await btn(nav,'模拟填报').getAttribute('aria-pressed'),'true');
  const chosen=page.locator('.rec-expand[data-group="213"]');
  assert.equal(await chosen.innerText(),'志愿1·已选1');
  await visible(chosen,'已选原位按钮');
  await chosen.click();await btn(dialog,'专业1').waitFor();
  const reset=btn(dialog,'重置志愿'),submit=btn(dialog,'保存志愿');
  assert.ok(await reset.isEnabled()&&await submit.isDisabled(),'重开后应允许重置且不可直接保存');
  {
   await reset.click();
   assert.equal(await btn(dialog,'加入志愿表').count(),1);
   assert.ok(await submit.isEnabled());assert.equal((await stored()).length,1);
   await add('药学');await btn(dialog,'专业1').waitFor();
   assert.ok(await submit.isEnabled(),'操作过并恢复原选择后仍允许保存');
   await save();
  }
  assert.equal(await btn(nav,'志愿表(1)').count(),1,'保存后需要按组计数的志愿表入口');
  await visible(btn(nav,'志愿表(1)'),'保存后的志愿表入口');
  await btn(nav,'志愿表(1)').click();await sheet.waitFor();
  await page.waitForURL('**/#admissions/plans?view=sheet');
  assert.ok(await sheet.getByRole('radio',{name:'精简模式'}).isChecked());
  assert.equal(await page.locator('.rec-card:visible').count(),0);
  for(const name of ['切换','新建','复制','导出'])assert.equal(await btn(sheet,name).count(),1);
  const stats=sheet.locator('.vs-summary');
  assert.match(await stats.innerText(),/1\s*\/\s*45.*已填\s*\/\s*可填.*填报提醒/s);
  assert.equal(await sheet.locator('.vs-main .vs-row').count(),45);
  assert.equal(await sheet.locator('.vs-reserve .vs-row').count(),10);
  await row(1).getByText(/武汉大学中外合作.*213/).first().waitFor();
  assert.match(await row(1).innerText(),/26年招生\s*2人.*院校代码\s*4201.*选科要求.*化/s);
  const expand=btn(row(1),'已填专业1');
  await visible(expand,'首个组的已填专业');
  assert.ok(await expand.evaluate(el=>{
    const r=el.getBoundingClientRect();
    return [r.top+2,r.bottom-2].every(y=>el.contains(document.elementFromPoint(r.x+r.width/2,y)));
  }),'首组按钮上下沿均须可点');
  await checkWidth();await shot('04-first');
  await btn(row(1),'已填专业1').click();
  assert.equal(await row(1).locator('.vs-major').count(),6);
  assert.equal(await btn(row(1),'添加专业').count(),5);
  const first=row(1).locator('.vs-major').first();
  assert.match(await first.innerText(),/药学.*中外合作办学.*色弱.*专业代码\s*078.*80000.*4年/s);
  await first.scrollIntoViewIfNeeded();await shot('05-expanded');
  await btn(row(1),'添加专业').first().click();await btn(dialog,'专业1').waitFor();
  await dialog.getByRole('tab',{name:/107/}).click();await add('法学');await add('大数据管理与应用');
  await save();await btn(row(2),'已填专业2').waitFor();
  const badge=row(2).locator('.vs-band');
  assert.equal(await badge.innerText(),'高风险');
  assert.ok(await badge.evaluate(b=>{
    const r=document.createRange();r.selectNodeContents(b);
    const text=r.getBoundingClientRect(),rect=b.getBoundingClientRect();
    return r.getClientRects().length===1&&text.left>=rect.left&&text.right<=rect.right&&text.bottom<=rect.bottom;
  }),'分档应完整显示在徽标内');
  assert.doesNotMatch(await row(2).innerText(),/未标注/);
  await visible(sheet.locator('.vs-feedback'),'表内切组后的反馈');
  await visible(btn(row(2),'已填专业2'),'表内切组后的目标');
  assert.equal(await btn(nav,'志愿表(2)').count(),1);
  assert.match(await stats.innerText(),/2\s*\/\s*45/);
  assert.equal(await row(2).getByTitle('首选物理，再选不限').count(),1);
  assert.equal(await row(1).getByTitle('首选物理，再选化学').count(),1);
  assert.deepEqual((await stored()).map(r=>r.groupCode),['213','107','107']);await shot('06-two-groups');
  await pickMode('详细模式');
  const detail=row(2);
  if(await btn(detail,'已填专业2').getAttribute('aria-expanded')!=='true')await btn(detail,'已填专业2').click();
  const law=detail.locator('.vs-major').filter({hasText:'法学'});
  const yearRow=year=>law.locator('.vs-year[data-level="major"][data-year="'+year+'"]');
  if(heldYear){
   const early=heldYear===2025?2024:2025;
   await yearRow(early).waitFor();
   assert.ok(held>0,'未拦截指定年份的专业录取请求');
   assert.match(await law.innerText(),new RegExp(heldYear+' 年查询中'));
   console.log('ORDER',width,early,'visible before',heldYear);
  }
  const waitForYear=year=>{
   const visible=yearRow(year).waitFor();
   // Keep the late response blocked unless the test actually starts waiting for it.
   if(year===heldYear)release();
   return visible;
  };
  await Promise.all([2025,2024].map(waitForYear));
  assert.equal(await yearRow(2024).getByText('1958名',{exact:true}).count(),1);
  assert.match(await law.innerText(),/25年招生\s*5人.*最低分\s*647分.*最低位次\s*2614名.*24年招生\s*5人.*最低分\s*653分.*1958名/s);
  const rows=await law.locator('.vs-year').evaluateAll(lines=>lines.map(r=>[...r.children].map(c=>c.innerText.replace(/\s/g,''))));
  assert.deepEqual(rows,[
    ['26年招生2人','最低分—','最低位次—','比我位次—','等效分—','等效分差—'],
    ['25年招生5人','最低分647分','最低位次2614名','比我位次靠前16262名','等效分653分','等效分差高53分'],
    ['24年招生5人','最低分653分','最低位次1958名','比我位次靠前16918名','等效分658分','等效分差高58分']
  ]);
  await law.scrollIntoViewIfNeeded();await checkWidth();await shot('07-detail');
  await pickMode('表格模式');
  const tbl=sheet.getByRole('table').first();
  await tbl.waitFor();
  assert.deepEqual((await tbl.getByRole('columnheader').allTextContents()).map(t=>t.replace(/\s/g,'')),['序号','招生代码','院校名称','院校录取概率','专业代码','专业名称','专业录取概率','招生人数','学制','学费','最低分/最低排名2026','最低分/最低排名2025','最低分/最低排名2024']);
  const prefix=tbl.locator('tbody').first();
  assert.equal(await prefix.locator('tr').count(),6);
  assert.equal(await prefix.locator('tr').first().locator('td[rowspan="6"]').count(),4);
  assert.match(await prefix.innerText(),/01.*4201.*213.*078.*药学.*2.*4.*80000/s);
  assert.match(await prefix.innerText(),/前3年.*第4年.*奥克兰/s);
  assert.doesNotMatch(await prefix.innerText(),/606|16047/,'组线不得出现在专业录取栏');
  await tbl.locator('tbody').nth(1).getByText(/647\s*\/\s*2614/).waitFor();
  await checkWidth();await shot('08-grid');
  const saved=await stored();
  await require('./voluntary-grid.cjs')(page,tbl,shot);
  assert.deepEqual(await stored(),saved,'查阅学费和各年专业位次不能改动志愿');
  await checkWidth();
  await pickMode('精简模式');
  await btn(row(2),'移动志愿2').click();
  const move=page.getByRole('dialog',{name:'移动志愿'});
  await move.getByRole('spinbutton',{name:'目标位置'}).fill('1');
  await btn(move,'确定').click();await btn(row(1),'已填专业2').waitFor();
  assert.deepEqual((await stored()).map(r=>r.groupCode),['107','107','213']);
  if(await btn(row(1),'已填专业2').getAttribute('aria-expanded')!=='true')await btn(row(1),'已填专业2').click();
  await btn(row(1),'移动专业2').click();
  const majorMove=page.getByRole('dialog',{name:'移动专业'});
  await majorMove.getByRole('spinbutton',{name:'目标位置'}).fill('1');await btn(majorMove,'确定').click();
  await row(1).locator('.vs-major').first().getByText(/大数据管理与应用/).first().waitFor();
  assert.deepEqual((await stored()).map(r=>r.planMajor),['大数据管理与应用','法学','药学(中外合作办学)']);
  await page.reload({waitUntil:'domcontentloaded'});await btn(row(1),'已填专业2').waitFor();
  await btn(row(1),'已填专业2').click();
  assert.match(await row(1).locator('.vs-major').first().innerText(),/大数据管理与应用/);
  await shot('09-ordered');
  await btn(row(1),'修改专业').click();await btn(dialog,'专业2').waitFor();
  assert.deepEqual(await dialog.locator('.md-add').allTextContents(),['专业1','专业2','加入志愿表','加入志愿表']);
  assert.ok(await reset.isEnabled()&&await submit.isDisabled());
  assert.match(await dialog.locator('.md-card').filter({has:btn(page,'专业2')}).innerText(),/法学/);
  await btn(dialog,'专业2').click();await save();
  await btn(row(1),'已填专业1').waitFor();
  assert.equal((await stored()).length,2);
  await visible(sheet.locator('.vs-feedback'),'原组修改反馈');
  await btn(row(2),'删除志愿2').click();const confirm=page.getByRole('dialog',{name:'删除志愿'});
  await btn(confirm,'取消').click();assert.equal((await stored()).length,2);
  await btn(row(2),'删除志愿2').click();await btn(confirm,'确定').click();
  await btn(row(2),'添加').waitFor();assert.equal((await stored()).length,1);
  await btn(nav,'模拟填报').click();await field.waitFor();
  assert.equal(await field.inputValue(),'武汉大学','返回保留筛选');
  assert.equal(await btn(nav,'志愿表(1)').count(),1);
  await checkWidth();await shot('10-return');
  assert.deepEqual(errors,[]);assert.deepEqual(attempts.filter(([m])=>m!=='GET'&&m!=='HEAD'),[]);
 }catch(e){
  // A stalled browser can also reject the screenshot or context close.
  // Record the action first and stop before starting another scenario.
  console.error('FAIL',width,errors,e);
  await shot('failed').catch(extra=>console.error('Failure screenshot:',extra));
  throw e;
 }
 finally{
  release?.();
  await ctx.close();
 }
 // Page listeners remain active throughout close. Reject late events before PASS.
 assert.deepEqual(errors,[]);
 assert.deepEqual(attempts.filter(([m])=>m!=='GET'&&m!=='HEAD'),[]);
 console.log('PASS',base,width,height,'加入→保存→志愿表，45+10/6，3 视图，历史，组及组内移动，刷新编辑删除返回');
}
module.exports=run;
if(require.main===module)(async()=>{
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||(process.platform==='win32'?'chrome':undefined)});
 await withBrowser(browser,async()=>{
  for(const [w,h] of [[1280,820],[375,812],[320,640]])await run(browser,w,h);
  await require('./voluntary-keyboard.cjs')(browser);
  await require('./voluntary-touch.cjs')(browser);
  if(!site&&!evidence){
    await require('./voluntary-late-request.cjs')(browser);
    await require('./voluntary-resize.cjs')(browser);
  }
 });
 if(!site&&!evidence)await require('./voluntary-touch.cjs').hostScales();
})().catch(e=>{console.error(e);process.exitCode=1});
