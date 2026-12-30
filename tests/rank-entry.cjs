'use strict';
// Hold only the real 2026 rank shard. No account, fixture-specific score formula or live writes.
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const reportFailure=require('./report-admissions-failure.cjs');
const site=process.env.ENTRY_SITE,base=site||'http://entry.test/',dest=process.env.ENTRY_EVIDENCE;
if(site)assert.ok(['https://139.199.78.12/zhaopin/','https://tanghongliang1024-boop.github.io/zhaopin/'].includes(site));
const shard='admissions-db/province-43-rank-2026-01.json';
async function scenario(browser,width,height,mode,year,subject='物理'){
 const extra=mode==='finger600',lateTouch=mode==='finger'||extra,after=mode.startsWith('filled-');
 const scoreValue=extra?'600':'580';
 const paste=extra&&year==='2029';
 const series=extra?(subject==='物理'?['18876','18384–18876']:['2139','2065–2139']):
  (subject==='物理'?['30013','29372–30013']:['4360','4221–4360']);
 const [estimate,interval]=series;
 const key=[width,year,mode].join('-'),root=width===1280?'.':'dist';
 const ctx=await browser.newContext({viewport:{width,height},serviceWorkers:'block',hasTouch:width<1280,isMobile:width===393,reducedMotion:'reduce'});
 const page=await ctx.newPage(),events=[],errors=[];
 page.setDefaultTimeout(site?45000:8000);
 const shot=async label=>{if(dest)await page.screenshot({path:path.join(dest,key+'-'+label+'.png')})};
 let release,held=0,waiting=true;
 const paused=new Promise(resolve=>{release=resolve});
 page.on('pageerror',e=>errors.push(e.message));
 page.on('response',r=>{if(r.status()>=400)errors.push([new URL(r.url()).pathname,r.status()])});
 await page.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url()),rel=url.pathname.slice(new URL(base).pathname.length)||'index.html';
   if(req.method()!=='GET'||!req.url().startsWith(base)){
     errors.push([req.method(),url.pathname]);return route.abort();
   }
   if(rel===shard&&waiting){held++;await paused}
   if(site)return route.continue();
   return route.fulfill({path:path.join(root,rel)});
 });
 try{
   await page.clock.setFixedTime(new Date('2026-12-29T02:00:00Z'));
   await page.goto(base+'#admissions/profile',{waitUntil:'domcontentloaded'});
   const form=page.locator('#ad-profile-form');
   const rank=form.locator('[name=rank]'),score=form.locator('[name=score]'),hint=form.locator('#ei-rank-source');
   const save=form.getByRole('button',{name:'保存高考信息',exact:true});
   const snapshot=async label=>{
     const row=await rank.evaluate((el,label)=>({label,value:el.value,active:el===document.activeElement,
       auto:el.dataset.autoYear,manual:el.dataset.manual,valid:el.validity.valid,range:el.validity.rangeOverflow,
       hint:el.form.querySelector('#ei-rank-source').innerText,inputs:window.rankEntries}),label);
     events.push(row);return row;
   };
   await form.locator('[name=province]').selectOption('湖南');
   await form.locator('[name=year]').selectOption(year);
   for(const name of [subject,'化学','生物'])await form.getByRole('checkbox',{name,exact:true}).check();
   if(mode==='official'){
     await form.locator('summary').click();await form.locator('[name=scoreMode]').selectOption('official');
     await form.locator('summary').click();
   }
   await rank.evaluate(el=>{
     window.rankEntries=[];el.addEventListener('input',e=>window.rankEntries.push([e.isTrusted,el.value]));
   });
   const started=page.waitForRequest(r=>r.url().startsWith(base+shard));
   await score.fill(scoreValue);await started;
   await hint.filter({hasText:'正在查询位次'}).waitFor();
   let finger;
   if(lateTouch){
     await rank.scrollIntoViewIfNeeded();
     const box=await rank.boundingBox();
     finger=await ctx.newCDPSession(page);
     await finger.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width*.58,y:box.y+box.height/2}]});
   }else if(mode==='held'){
     await rank.scrollIntoViewIfNeeded();
     const r=await rank.boundingBox();
     await page.mouse.move(r.x+r.width/2,r.y+r.height/2);await page.mouse.down();
   }else if(mode==='tap'){await rank.tap()}
   else if(mode==='mouse'){await rank.click()}
   else if(!after)await page.keyboard.press('Tab');
   if(mode==='insert')await page.keyboard.press('Control+a');
   const initial=await snapshot('waiting');
   assert.equal(initial.active,!lateTouch&&!after);assert.ok(initial.value===''&&!initial.auto&&!initial.manual);
   if(mode==='partial')await page.keyboard.type('20');
   if(mode==='clear'){
     await page.keyboard.type('2');await page.keyboard.press('Backspace');
   }
   waiting=false;release();
   await hint.filter({hasText:'2026 年'+subject+'类同分位次 '+interval+' 名'}).waitFor();
   assert.equal(held,1);
   const shown=await snapshot('received');
   assert.equal(shown.active,initial.active,'a late rank must not steal focus');
   const untouched=mode!=='partial'&&mode!=='clear';
   if(untouched){
     assert.equal(shown.value,estimate);assert.equal(String(shown.auto),'2026');
     assert.deepEqual(shown.inputs,[]);assert.ok(!shown.manual);
   }else assert.equal(shown.value,mode==='clear'?'':'20');
   await shot('received');
   if(mode==='held')await page.mouse.up();
   if(finger){
     await finger.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
     await page.waitForFunction(()=>document.activeElement===document.querySelector('#ad-profile-form [name=rank]'));
   }
   if(after){
     if(mode==='filled-tab')await page.keyboard.press('Tab');
     else if(width===1280)await rank.click();
     else await rank.tap();
   }
   if(lateTouch||after){
     const entered=await snapshot('engaged');
     assert.ok(entered.active);assert.equal(entered.value,estimate);assert.deepEqual(entered.inputs,[]);
   }
   const keep=mode==='auto'||mode==='filled-keep',edit=mode==='filled-edit';
   if(edit){
     await page.keyboard.press('End');await page.keyboard.press('Shift+ArrowLeft');
     await page.keyboard.type('9');
   }else if(mode==='short')await page.keyboard.type('20');
   else if(paste)await page.keyboard.insertText('19000');
   else if((after||lateTouch)&&!keep)await page.keyboard.type(extra?'45':'91');
   else if(mode==='insert')await page.keyboard.insertText('20000');
   else if(mode==='partial')await page.keyboard.type('000');
   else if(mode==='invalid'){
     await page.keyboard.type('10000000');
     const bad=await snapshot('invalid');
     assert.ok(bad.range&&!bad.valid&&bad.value==='10000000');
     await save.click();assert.ok(await form.isVisible());
     assert.ok(!(await page.evaluate(()=>GaojiuAdmissions.getProfile().province)));
     await page.keyboard.press('Control+a');await page.keyboard.type('20000');
   }else if(!keep&&mode!=='clear')await page.keyboard.type('20000');
   const before=await snapshot('before-save');
   const typed=!keep&&mode!=='clear';
   const replacement=paste?'19000':extra?'45':edit?'30019':mode==='short'?'20':after||lateTouch?'91':'20000';
   const expected=keep?estimate:typed?replacement:'';
   if(!paste&&(mode==='short'||(typed&&(after||lateTouch)))){
     // This wrong concatenation passes max=9999999. Check what actually survived a save.
     assert.ok(before.valid);
     await save.click();await form.waitFor({state:'hidden'});await page.locator('#ad-create-plan').waitFor();
     await page.reload({waitUntil:'domcontentloaded'});await page.locator('#ad-create-plan').waitFor();
     const stored=await page.evaluate(()=>GaojiuAdmissions.getProfile().rank);
     events.push({label:'stored',value:stored});
     assert.equal(stored,expected,'the persisted rank must match the user input');
     await page.getByRole('link',{name:'修改高考信息',exact:true}).click();
     await hint.filter({hasText:interval}).waitFor();
   }
   assert.equal(before.value,expected,'automatic rank must not be prepended to the first user input');
   assert.ok(before.valid);
   if(typed){
     assert.ok(before.manual&&!before.auto&&before.inputs.every(([trusted])=>trusted));
     const first=mode==='insert'||paste||edit?expected:mode==='invalid'?'1':expected[0];
     assert.equal(before.inputs[0][1],first);
     assert.match(before.hint,/已手动填写位次/);
   }else if(mode==='clear')assert.match(before.hint,/已清空/);
   await shot('before-save');
   await save.click();await form.waitFor({state:'hidden'});await page.locator('#ad-create-plan').waitFor();
   await page.reload({waitUntil:'domcontentloaded'});await page.locator('#ad-create-plan').waitFor();
   const p=await page.evaluate(()=>GaojiuAdmissions.getProfile());
   assert.equal(p.province,'湖南');assert.equal(String(p.year),year);assert.equal(String(p.score),scoreValue);
   assert.equal(p.scoreMode,mode==='official'?'official':'estimate');
   assert.equal(p.rank,keep&&year!=='2026'?'':expected);
   assert.equal(p.manualRank,typed?true:undefined);
   if(keep&&year==='2026')assert.equal(String(p.autoRankYear),'2026');
   if(typed||keep){
     await page.getByRole('link',{name:'修改高考信息',exact:true}).click();
     await hint.filter({hasText:interval}).waitFor();
     const reopened=await snapshot('reloaded');
     assert.equal(reopened.value,expected);
     assert.match(reopened.hint,typed?/手动填写/:/按同分末位估算/);
     if(mode==='filled-revisit'){
       // A saved manual value must still allow appending a digit on a new focus.
       if(width===1280)await rank.click();else await rank.tap();
       await page.keyboard.type('8');
       assert.equal((await snapshot('append-to-manual')).value,'918');
     }
   }
   await shot('reloaded');
   assert.deepEqual(errors,[]);
   console.log('PASS',key,held,'same profile after reload');
 }catch(e){await reportFailure(key,e,errors,()=>shot('failed'))}
 finally{
   release();if(dest)fs.writeFileSync(path.join(dest,key+'.json'),JSON.stringify({base,key,events,errors,held}));
   await ctx.close();
 }
}
(async()=>{
 if(dest)fs.mkdirSync(dest,{recursive:true});
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||(process.platform==='win32'?'chrome':undefined)});
 try{
   for(const [year,subject]of [['2027','物理'],['2029','物理'],['2026','历史']]){
     await scenario(browser,393,852,'finger',year,subject);
     await scenario(browser,393,852,'finger600',year,subject);
   }
   for(const [w,h]of [[1280,900],[393,852]]){
     for(const action of ['filled-revisit','filled-tab','filled-edit','filled-keep']){
       await scenario(browser,w,h,action,'2027');
     }
   }
   for(const [w,h]of [[1280,900],[375,812],[320,640]]){
     for(const [mode,year]of [['insert','2027'],['type','2029'],['short','2027'],['held','2026'],[w===1280?'mouse':'tap','2028'],['partial','2027'],['clear','2026'],['invalid','2027'],['auto','2029'],['auto','2026'],['official','2026']]){
       await scenario(browser,w,h,mode,year);
     }
   }
 }finally{await browser.close()}
})();
