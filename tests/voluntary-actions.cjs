'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const base='http://vs-actions.test/',proof=process.env.SHEET_EVIDENCE;
const key='gaojiu:admissions-plans:1',profileKey='gaojiu:admissions-profile:1';
const profile={province:'湖南',year:'2026',batch:'本科批',examType:'普通类',track:'新高考选科',subjects:['物理','化学','生物'],score:'600',rank:'18876',scoreMode:'estimate'};
const law={id:'e1',order:0,schoolId:'whu',majorId:'',groupCode:'107',planId:'whu-whu-plan-18-2026-da39a3-15',planMajor:'法学',note:'=合成备注',adjustment:'不服从'};
const pharmacy={...law,id:'e2',order:1,groupCode:'213',planId:'whu-whu-plan-18-2026-da39a3-74',planMajor:'药学(中外合作办学)'};
const plan={id:'a',name:'测试志愿',year:'2026',province:'湖南',entries:{e1:law,e2:pharmacy},createdAt:'fixed',updatedAt:'fixed'};
const btn=(p,name)=>p.getByRole('button',{name,exact:true});
async function check(browser,title,entries,run,width=1280){
 const ctx=await browser.newContext({viewport:{width,height:width===1280?820:700},serviceWorkers:'block',reducedMotion:'reduce'});
 const page=await ctx.newPage(),errors=[];
 page.setDefaultTimeout(7000);page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>{
   const req=r.request(),url=new URL(req.url());
   const file=path.join('dist',url.pathname.slice(1)||'index.html');
   if(!req.url().startsWith(base)||req.method()!=='GET'||!fs.existsSync(file)||!fs.statSync(file).isFile())return r.abort();
   return r.fulfill({path:file});
 });
 await page.addInitScript(({key,profileKey,profile,plan})=>{
   if(!localStorage.getItem(profileKey))localStorage.setItem(profileKey,JSON.stringify(profile));
   if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({activeId:'a',plans:{a:plan}}));
 },{key,profileKey,profile,plan:{...plan,entries}});
 const sheet=page.locator('.vs-sheet'),nav=page.locator('.vs-nav');
 const row=(i,spare=false)=>sheet.locator((spare?'.vs-reserve':'.vs-main')+' .vs-row[data-index="'+i+'"]');
 const book=()=>page.evaluate(k=>JSON.parse(GaojiuChoices.getItem(k)),key);
 const shot=async stage=>{if(proof){fs.mkdirSync(proof,{recursive:true});await page.screenshot({path:path.join(proof,title+'-'+stage+'.png')})}};
 const dialog=name=>page.getByRole('dialog',{name,exact:true});
 const ok=async name=>{const box=dialog(name);await btn(box,'确定').click();await box.waitFor({state:'detached'})};
 const home=async()=>{await btn(nav,'模拟填报').click();await page.locator('[data-rec-search]').waitFor()};
 try{
   await page.goto(base+'#admissions/plans?view=sheet',{waitUntil:'domcontentloaded'});
   await row(1).waitFor();
   await run({page,row,sheet,nav,dialog,book,ok,home,shot});
   assert.deepEqual(errors,[]);console.log('PASS',title);
 }catch(e){
   console.error('FAIL',title,errors,e.stack);process.exitCode=1;
   await shot('failed').catch(extra=>console.error('Failure screenshot:',extra.message));
 }finally{await ctx.close()}
}
(async()=>{
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||(process.platform==='win32'?'chrome':undefined)});
 try{
   await check(browser,'185-identity',{e1:{...law,planMajor:'经济学类'}},async({page,row,sheet,book,home,dialog,shot})=>{
     const before=await book();
     await btn(row(1),'已填专业1').click();
     const major=row(1).locator('.vs-major').first();
     assert.match(await major.innerText(),/经济学类.*待核/s);
     assert.doesNotMatch(await major.innerText(),/034|5850/);
     assert.ok(await btn(row(1),'修改专业').isDisabled());
     await btn(sheet,'导出').waitFor();await shot('sheet');
     await home();await page.locator('[data-rec-search]').fill('武汉大学');
     const trigger=page.locator('.rec-expand[data-group="107"]');
     assert.doesNotMatch(await trigger.innerText(),/已选/);
     await trigger.click();const picker=dialog('可填专业');
     assert.match(await picker.innerText(),/计划.*变更/);
     assert.ok(await btn(picker,'保存志愿').isDisabled());
     assert.equal(await picker.locator('.md-add[aria-pressed=true]').count(),0);
     await shot('picker');assert.deepEqual(await book(),before);
   });
   await check(browser,'management',plan.entries,async({sheet,nav,book,dialog,ok,shot,page,row})=>{
     await btn(sheet,'修改表名称').click();
     const box=dialog('修改表名称'),name=box.getByRole('textbox');
     await name.fill('一二三四五六七八九十十一二');await btn(box,'确定').click();
     assert.match(await box.getByRole('alert').innerText(),/12/);
     await name.fill('=原表');await ok('修改表名称');await sheet.getByRole('heading',{name:'=原表',exact:true}).waitFor();
     const old=await book();assert.equal(old.plans.a.name,'=原表');
     await btn(sheet,'复制').click();await btn(dialog('复制志愿表'),'取消').click();assert.deepEqual(await book(),old);
     await btn(sheet,'复制').click();await ok('复制志愿表');
     await row(1).waitFor();const copy=await book(),id=copy.activeId;
     assert.notEqual(id,'a');assert.deepEqual(copy.plans.a,old.plans.a);
     const items=Object.values(copy.plans[id].entries);
     assert.equal(items.length,2);assert.ok(items.every(e=>!['e1','e2'].includes(e.id)));
     await btn(row(1),'删除志愿1').click();await ok('删除志愿');await btn(row(1),'添加').waitFor();
     assert.deepEqual((await book()).plans.a,old.plans.a);
     await btn(sheet,'新建').click();await shot('new');await ok('新建志愿表');
     await btn(nav,'志愿表').waitFor();assert.equal(await sheet.locator('.vs-expand').count(),0);
     const created=await book();assert.deepEqual(created.plans[created.activeId].entries,{});
     await btn(sheet,'切换').click();await dialog('切换志愿表').getByRole('combobox').selectOption('a');await ok('切换志愿表');
     await btn(nav,'志愿表(2)').waitFor();assert.deepEqual((await book()).plans.a,old.plans.a);
     const download=page.waitForEvent('download');await btn(sheet,'导出').click();
     const csv=fs.readFileSync(await (await download).path(),'utf8');
     assert.match(csv,/'=原表.*法学.*'=合成备注.*不服从.*志愿1.*药学.*志愿2/s);
     await btn(nav,'防掉档诊断').click();assert.match(await dialog('防掉档诊断').innerText(),/法学.*药学/s);
     await shot('risk');
   },375);
   await check(browser,'reserve',{e1:law},async({page,sheet,row,book,nav,dialog,ok,shot})=>{
     await btn(row(10,true),'添加').click();
     const field=page.locator('[data-rec-search]');await field.fill('武汉大学');
     await page.locator('.rec-expand[data-group="213"]').click();const picker=dialog('可填专业');
     await btn(picker,'加入志愿表').click();await btn(picker,'保存志愿').click();
     await btn(page,'备选10·已选1').waitFor();
     await btn(nav,'志愿表(1)').click();await btn(row(10,true),'已填专业1').waitFor();
     assert.match(await sheet.locator('.vs-summary').innerText(),/1\s*\/\s*45/);
     await btn(row(10,true),'互换备选10').click();
     const box=dialog('互换志愿');await box.getByRole('combobox').selectOption({label:'志愿表'});
     await box.getByRole('spinbutton').fill('1');await ok('互换志愿');
     await btn(row(1),'已填专业1').waitFor();
     assert.match(await row(1).innerText(),/213/);assert.match(await row(10,true).innerText(),/107/);
     await btn(row(10,true),'移动备选10').click();
     const move=dialog('移动志愿');await move.getByRole('combobox').selectOption({label:'志愿表'});
     await move.getByRole('spinbutton').fill('45');await ok('移动志愿');await btn(nav,'志愿表(2)').waitFor();
     await page.reload();await btn(row(45),'已填专业1').waitFor();
     await btn(row(45),'已填专业1').click();await shot('last');
     assert.match(await row(45).innerText(),/法学/);
     assert.equal((await book()).plans.a.entries.e1.sheetPosition,45);
     await btn(row(45),'删除专业1').click();await ok('删除专业');
     await btn(row(45),'添加').waitFor();assert.equal((await book()).plans.a.entries.e1,null);
   },320);
   await check(browser,'prompt-reserve',{e1:law},async({page,row,book,dialog,shot})=>{
     const original=await book();
     await btn(row(10,true),'添加').click();
     await page.locator('[data-rec-search]').fill('武汉大学');
     await page.locator('.rec-expand[data-group="213"]').click();
     const picker=dialog('可填专业');
     await btn(picker,'加入志愿表').click();await btn(picker,'关闭').click();
     const prompt=dialog('提示');await prompt.waitFor();await shot('reserve');
     assert.match(await prompt.innerText(),/备选10已经修改/);
     await btn(prompt,'取消').click();assert.deepEqual(await book(),original);
   });
   await check(browser,'reset-hole',plan.entries,async({page,row,book,dialog,shot,nav})=>{
     await btn(row(1),'修改专业').click();
     await btn(dialog('可填专业'),'重置志愿').click();await btn(dialog('可填专业'),'保存志愿').click();
     await btn(nav,'志愿表(1)').waitFor();await row(1).waitFor();await shot('after');
     assert.match(await row(1).innerText(),/添加/);assert.match(await row(2).innerText(),/213/);
     assert.equal((await book()).plans.a.entries.e1,null);
     await page.reload();await row(2).waitFor();assert.match(await row(2).innerText(),/213/);
   });
   await check(browser,'stale',plan.entries,async({page,row,dialog,book,shot})=>{
     await btn(row(1),'删除志愿1').click();const box=dialog('删除志愿');
     await page.evaluate(k=>{
       const s=JSON.parse(GaojiuChoices.getItem(k));
       s.plans.a.entries.e1.note='外部修改';GaojiuChoices.setItem(k,JSON.stringify(s));
     },key);
     const changed=await book();await btn(box,'确定').click();
     assert.match(await box.getByRole('alert').innerText(),/更新/);assert.deepEqual(await book(),changed);
     await shot('rejected');await btn(box,'取消').click();
   });
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
