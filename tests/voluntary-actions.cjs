'use strict';
const ui431=require('./recommendation-controls.cjs');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const base='http://vs-actions.test/',proof=process.env.SHEET_EVIDENCE;
const key='gaojiu:admissions-plans:1',profileKey='gaojiu:admissions-profile:1';
const profile={province:'湖南',year:'2026',batch:'本科批',examType:'普通类',track:'新高考选科',subjects:['物理','化学','生物'],score:'600',rank:'18876',scoreMode:'estimate'};
const law={id:'e1',order:0,schoolId:'whu',majorId:'',groupCode:'107',planId:'whu-whu-plan-18-2026-da39a3-15',planMajor:'法学',note:'=合成备注',adjustment:'不服从'};
const pharmacy={...law,id:'e2',order:1,groupCode:'213',planId:'whu-whu-plan-18-2026-da39a3-74',planMajor:'药学(中外合作办学)'};
const plan={id:'a',name:'测试志愿',year:'2026',province:'湖南',entries:{e1:law,e2:pharmacy},createdAt:'fixed',updatedAt:'fixed'};
const btn=(p,name)=>p.getByRole('button',{name,exact:true});
async function check(browser,title,entries,run,width=1280,overrides={},height=width===1280?820:700,planName=plan.name){
 const ctx=await browser.newContext({viewport:{width,height},serviceWorkers:'block',reducedMotion:'reduce'});
 const page=await ctx.newPage(),errors=[];
 page.setDefaultTimeout(7000);page.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',r=>{
   const req=r.request(),url=new URL(req.url());
   const file=path.join('dist',url.pathname.slice(1)||'index.html');
   if(!req.url().startsWith(base)||req.method()!=='GET'||!fs.existsSync(file)||!fs.statSync(file).isFile())return r.abort();
   return r.fulfill({path:file});
 });
 await page.addInitScript(({key,profileKey,profile,plan})=>{
   if(!localStorage.getItem(profileKey))localStorage.setItem(profileKey,JSON.stringify(profile));
   if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({activeId:'a',plans:{a:{...plan,province:profile.province}}}));
 },{key,profileKey,profile:{...profile,...overrides},plan:{...plan,name:planName,entries}});
 const sheet=page.locator('.vs-sheet'),nav=page.locator('.vs-nav');
 const row=(i,spare=false)=>sheet.locator((spare?'.vs-reserve':'.vs-main')+' .vs-row[data-index="'+i+'"]');
 const book=()=>page.evaluate(k=>JSON.parse(GaojiuChoices.getItem(k)),key);
 const shot=async stage=>{if(proof){fs.mkdirSync(proof,{recursive:true});await page.screenshot({path:path.join(proof,title+'-'+stage+'.png')})}};
 const dialog=name=>page.getByRole('dialog',{name,exact:true});
 const ok=async name=>{const box=dialog(name);await btn(box,'确定').click();await box.waitFor({state:'detached'})};
 const home=async()=>{await btn(nav,'模拟填报').click();await page.locator('[data-rec-search]').waitFor()};
 try{
   await page.goto(base+'#admissions/plans?view=sheet',{waitUntil:'domcontentloaded'});
   await sheet.locator('.vs-summary').waitFor();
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
   const mixed={e1:{...pharmacy,id:'e1',order:0,adjustment:'服从'},e2:{...law,id:'e2',order:1}};
   for(const [width,height] of [[320,621],[320,581],[375,551],[375,511],[1280,360]]){
     await check(browser,'edge-'+width+'-'+height,mixed,async({page,sheet,nav,row,shot})=>{
       const controls=sheet.locator('.vs-switcher label,.vs-actions button,.vs-heading');
       const boxes=await controls.evaluateAll(list=>list.map(e=>{
         const r=e.getBoundingClientRect();
         return [e.innerText,r.top,r.bottom];
       }));
       const bar=await nav.boundingBox(),edge=bar.y+bar.height;
       assert.equal(boxes.length,8);
       assert.match(await row(1).innerText(),/213组/);
       assert.match(await row(2).innerText(),/107组/);
       assert.equal(await sheet.locator('.vs-heading h1').innerText(),'综合测试模拟填报志愿总表');
       await shot('first');
       for(const [name,top,bottom] of boxes){
         assert.ok(top>=edge-0.5||bottom<=edge+0.5,'滚动取整后仍需整行显示 '+JSON.stringify({width,height,name,top,bottom,edge}));
       }
       const count=btn(row(1),'已填专业1');
       assert.ok(await count.evaluate(e=>{
         const r=e.getBoundingClientRect();
         return [r.top+2,r.top+r.height/2,r.bottom-2].every(y=>e.contains(document.elementFromPoint(r.left+r.width/2,y)));
       }));
       const r=await count.boundingBox();
       await page.mouse.click(r.x+r.width/2,r.y+r.height/2);
       assert.equal(await count.getAttribute('aria-expanded'),'true');
     },width,{},height,'综合测试模拟填报志愿总表');
   }
   // A later choice or a reserve is not row 1. Opening the sheet must not jump over empty positions.
   for(const [slot,reserve] of [[45,false],[10,true]]){
     await check(browser,'empty-first-'+slot,{e1:{...law,sheetPosition:slot,reserve}},async({page,sheet,row,nav,shot})=>{
       for(const stage of ['initial','reload']){
         if(stage==='reload')await page.reload({waitUntil:'domcontentloaded'});
         await btn(row(slot,reserve),'已填专业1').waitFor();
         assert.equal(await btn(row(1),'添加').count(),1);
         const rect=await sheet.boundingBox(),bar=await nav.boundingBox();
         assert.ok(Math.abs(rect.y-bar.y-bar.height)<=1,'首位空缺时保留表首 '+JSON.stringify({rect,bar}));
         await shot(stage);
         await btn(row(slot,reserve),'已填专业1').click();
         assert.match(await row(slot,reserve).locator('.vs-major').first().innerText(),/法学/);
       }
     },640,{},360);
   }
   await check(browser,'200-adjust',{manual:{id:'manual',order:0,schoolId:'whu',majorId:'major-120108T',groupCode:'107',note:'手填资料'},e1:{...law,order:1}},async({page,sheet,row,dialog,book,shot})=>{
     await sheet.getByRole('radio',{name:'详细模式'}).check();
     const saved=row(1).locator('.vs-adjust'),dlg=dialog('可填专业'),sel=dlg.locator('.md-adjust select');
     const before=await saved.innerText();await shot('before');
     await btn(row(1),'修改专业').click();assert.equal(await sel.inputValue(),'不服从');
     await sel.selectOption({label:'服从'});await btn(dlg,'保存志愿').click();await dlg.waitFor({state:'detached'});
     await saved.waitFor();const after=await saved.innerText();await shot('after');
     await btn(row(1),'修改专业').click();assert.equal(await sel.inputValue(),'服从');await btn(dlg,'关闭').click();
     const list=(await book()).plans.a.entries;
     assert.equal(list.manual.note,'手填资料');assert.equal(list.manual.adjustment,undefined);assert.equal(list.e1.adjustment,'服从');
     assert.deepEqual([before,after],['专业服从：不服从','专业服从：服从']);
     await page.reload();assert.equal(await saved.innerText(),'专业服从：服从');
   });
   const sparePharm={...pharmacy,reserve:true,sheetPosition:10};
   const manual107={id:'m',order:0,schoolId:'whu',majorId:'major-030101K',groupCode:'107',note:'原笔记',sheetPosition:1};
   const slot=e=>[e.groupCode,!!e.reserve,e.sheetPosition];
   await check(browser,'199-merge',{m:manual107,e2:sparePharm},async({page,nav,book,home,row,shot})=>{
     await home();const entry=page.locator('.ad-entry[data-entry=m]'),editor=entry.locator('form[data-entry-form]');
     if(!await editor.isVisible())await entry.locator('summary').first().click();
     await editor.locator('[name=groupCode]').fill('213');await editor.locator('[name=note]').fill('转入备选 · 保留记录');
     await btn(editor,'保存备注').click();await nav.locator('button').nth(2).click();await row(10,true).waitFor();
     await row(10,true).scrollIntoViewIfNeeded();await shot('merged');
     const list=(await book()).plans.a.entries;
     assert.deepEqual(slot(list.m),['213',true,10]);assert.equal(list.m.note,'转入备选 · 保留记录');
     assert.deepEqual(slot(list.e2),['213',true,10]);assert.equal(list.e2.adjustment,'不服从');
     assert.match(await row(1).innerText(),/添加/);
     await btn(row(10,true),'已填专业2').click();assert.match(await row(10,true).innerText(),/转入备选 · 保留记录/);
     await page.reload();await btn(row(10,true),'已填专业2').waitFor();await btn(nav,'志愿表').waitFor();
   });
   await check(browser,'199-remove',plan.entries,async({page,nav,book,home,row,shot,sheet})=>{
     await home();await page.locator('[data-ad-remove=e1]').click();
     await btn(nav,'志愿表(1)').click();await row(2).waitFor();await shot('after-delete');
     assert.match(await row(1).innerText(),/添加/);assert.match(await row(2).innerText(),/213/);
     const saved=(await book()).plans.a.entries;assert.equal(saved.e1,null);assert.deepEqual(slot(saved.e2),['213',false,2]);
     await page.reload();await btn(row(2),'已填专业1').waitFor();
     const download=page.waitForEvent('download');await btn(sheet,'导出').click();const csv=fs.readFileSync(await (await download).path(),'utf8');
     assert.match(csv,/药学\(中外合作办学\).*志愿2/);assert.doesNotMatch(csv,/法学/);
   });
   await check(browser,'199-append',{e1:{...law,reserve:true,sheetPosition:10},e2:{...pharmacy,sheetPosition:1}},async({page,nav,book,home,row,shot})=>{
     await home();const form=page.locator('#ad-add-entry');
     await form.locator('[name=schoolId]').selectOption('whu');await form.locator('[name=majorId]').selectOption('major-120108T');
     await form.locator('[name=groupCode]').fill('107');await form.locator('[name=note]').fill('模拟备选续加');
     await btn(form,'加入当前方案').click();await page.locator('.ad-entry').nth(2).waitFor();
     const before=Object.values((await book()).plans.a.entries).find(e=>e?.majorId==='major-120108T');
     await page.locator('[data-ad-remove=e1]').click();await page.locator('[data-ad-remove=e1]').waitFor({state:'detached'});
     await nav.locator('button').nth(2).click();await row(10,true).waitFor();await row(10,true).scrollIntoViewIfNeeded();await shot('appended');
     const list=(await book()).plans.a.entries;
     assert.deepEqual(slot(before),['107',true,10]);assert.deepEqual(slot(list[before.id]),['107',true,10]);assert.equal(list.e1,null);
     assert.deepEqual(slot(list.e2),['213',false,1]);await btn(row(10,true),'已填专业1').click();
     assert.match(await row(10,true).innerText(),/大数据管理与应用/);
     await page.reload();await btn(nav,'志愿表(1)').waitFor();await btn(row(10,true),'已填专业1').waitFor();
   });
   await check(browser,'185-shifted',{e2:{...pharmacy,planId:'whu-whu-plan-18-2026-da39a3-75'}},async({page,home,dialog,book,shot})=>{
     const before=await book();await home();const field=page.locator('[data-rec-search]');
     await field.fill('武汉大学');await page.locator('.rec-expand[data-group="213"]').click();
     const picker=dialog('查看专业');await picker.waitFor();await shot('locked');
     assert.match(await picker.innerText(),/计划.*变更/);
     assert.equal(await btn(picker,'加入志愿表').count(),0);assert.ok(await btn(picker,'保存志愿').isDisabled());
     await btn(picker,'关闭').click();await ui431.priority(page,'专业');await field.fill('药学(中外合作办学)');
     const card=page.locator('.rec-card').filter({hasText:'武汉大学'}).filter({hasText:'213 组'});
     assert.ok(await btn(card,'计划已变更').isDisabled());assert.deepEqual(await book(),before);
   });
   for(const result of ['cancel','success','error']){
     await check(browser,'198-'+result,plan.entries,async({page,sheet,shot,book})=>{
       const before=await book();
       const module=fs.readFileSync('mobile/web/documents.js').toString('base64');
       await page.evaluate(async code=>{
         const {mountDownloads}=await import('data:text/javascript;base64,'+code);
         window.fileRequest=new Promise(resolve=>window.startFile=resolve);
         window.fileCompletion=new Promise((resolve,reject)=>{window.confirmSave=resolve;window.rejectSave=reject});
         window.warning=new Promise(resolve=>window.alert=resolve);
         mountDownloads(document,{save:req=>{window.startFile({mime:req.mime,filename:req.filename,body:new TextDecoder().decode(Uint8Array.from(atob(req.data),c=>c.charCodeAt(0)))});
           return window.fileCompletion}});
       },module);
       await btn(sheet,'导出').click();
       const raw=await page.evaluate(()=>window.fileRequest);assert.equal(raw.mime,'text/csv');assert.match(raw.body,/法学.*107.*药学.*213/s);
       const notice=sheet.locator('.vs-feedback');
       assert.match(await notice.innerText(),/已发起导出/);assert.doesNotMatch(await notice.innerText(),/已导出|已保存/);
       await page.evaluate(result=>{
         if(result==='error')window.rejectSave(new Error('模拟文件写入失败'));
         else window.confirmSave({saved:result==='success'});
       },result);
       if(result==='error')assert.equal(await page.evaluate(()=>window.warning),'模拟文件写入失败');
       await notice.filter({hasText:result==='error'?'保存失败':result==='cancel'?'已取消':'已保存'}).waitFor();
       await shot('result');assert.deepEqual(await book(),before);
     },375);
   }
   for(const [width,height] of [[480,320],[568,320],[640,360],[740,360]]){
     await check(browser,'197-'+width,{e1:law,e2:{...law,id:'e2',order:1,planId:'whu-whu-plan-18-2026-da39a3-16',planMajor:'大数据管理与应用'}},async({row,sheet,dialog,shot})=>{
       async function reachable(control){
         return control.evaluate(el=>{
           const r=el.getBoundingClientRect(),x=r.left+r.width/2;
           return r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth&&[r.top+1,r.bottom-1].every(y=>el.contains(document.elementFromPoint(x,y)));
         });
       }
       await btn(row(1),'已填专业2').click();await btn(row(1),'添加专业').first().click();
       const picker=dialog('可填专业');
       await btn(picker,'专业1').click();await btn(picker.locator('.md-card').filter({hasText:'法学'}),'加入志愿表').click();
       await btn(picker,'保存志愿').click();
       const status=sheet.locator('.vs-feedback');await status.waitFor();await shot('save');
       const states=[await reachable(status),await reachable(btn(row(1),'已填专业2'))];
       await btn(row(1),'移动志愿1').click();const move=dialog('移动志愿');await move.waitFor();await shot('move');
       states.push(await reachable(btn(move,'取消')),await reachable(btn(move,'确定')));
       assert.deepEqual(states,[true,true,true,true],'整块反馈、展开、取消和确定均可见');
     },width,{},height);
   }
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
     await trigger.click();const picker=dialog('查看专业');
     assert.match(await picker.innerText(),/计划.*变更/);
     assert.ok(await btn(picker,'保存志愿').isDisabled());
     assert.equal(await picker.locator('.md-add[aria-pressed=true]').count(),0);
     await shot('picker');assert.deepEqual(await book(),before);
   });
   await check(browser,'185-reuse-major',{e1:{...law,planId:'whu-whu-plan-18-2026-da39a3-17',planMajor:'经济学类'}},async({page,home,book,shot})=>{
     const before=await book();
     await home();await ui431.priority(page,'专业');await page.locator('[data-rec-search]').fill('经济学类');
     const card=page.locator('.rec-card').filter({hasText:'武汉大学'}).filter({hasText:'107 组'});
     await card.waitFor();await shot('protected');
     assert.equal(await btn(card,'加入志愿表').count(),0);
     assert.ok(await btn(card,'计划已变更').isDisabled());
     assert.deepEqual(await book(),before);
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
   await check(browser,'mixed-bands',{e1:law,e2:{...law,id:'e2',order:1,planId:'unavailable',planMajor:'待核方向'}},async({sheet,row,nav,dialog,shot})=>{
     assert.match(await sheet.locator('.vs-summary').innerText(),/待核\s*1\s*组/);
     assert.equal(await row(1).locator('.vs-band').innerText(),'待核');
     await btn(nav,'防掉档诊断').click();await shot('mixed');
     const status=await dialog('防掉档诊断').innerText();
     assert.match(status,/法学.*待核/s);assert.doesNotMatch(status,/高风险/);
   });
   for(const mixed of [false,true]){
     const e2={...pharmacy,reserve:true,sheetPosition:3};
     await check(browser,'190-risk-'+mixed,mixed?{e1:law,e2}:{e2},async({sheet,nav,row,dialog,ok,shot})=>{
       const diagnose=async()=>{
         await btn(nav,'防掉档诊断').click();const box=dialog('防掉档诊断');
         const text=await box.innerText();await btn(box,'关闭').click();return text;
       };
       const before=await diagnose();
       assert.doesNotMatch(before,/药学/);
       assert.match(before,mixed?/暂无保底.*法学.*高风险/s:/志愿表为空/);
       assert.match(await sheet.locator('.vs-summary').innerText(),/保\s*0\s*组/);
       await btn(row(3,true),'移动备选3').click();
       const box=dialog('移动志愿');await box.getByRole('combobox').selectOption({label:'志愿表'});
       await box.getByRole('spinbutton').fill('2');await ok('移动志愿');await btn(row(2),'已填专业1').waitFor();
       await shot('moved');
       const after=await diagnose();assert.match(after,/药学.*保/s);assert.doesNotMatch(after,/暂无保底/);
       assert.match(await sheet.locator('.vs-summary').innerText(),/保\s*1\s*组/);
     },1280,{score:'620',rank:''});
   }
   await check(browser,'191-major',{e1:law},async({page,row,book,nav,shot})=>{
     await btn(row(10,true),'添加').click();
     await ui431.priority(page,'专业');const field=page.locator('[data-rec-search]');
     async function add(query,school,code){
       await field.fill(query);
       const card=page.locator('.rec-card').filter({hasText:school}).filter({hasText:code+' 组'});
       const before=await book();await btn(card,'加入志愿表').click();assert.deepEqual(await book(),before);
     await ui431.savePick(page,1);await btn(card,'已加入').waitFor();
     }
     await add('药学(中外合作办学)','武汉大学','213');await shot('after-first');
     assert.equal(await page.locator('.vs-place').count(),0);
     await add('工业设计','华南理工大学','216');
     const list=Object.values((await book()).plans.a.entries).filter(Boolean);
     assert.deepEqual(list.sort((a,b)=>a.order-b.order).map(e=>[e.groupCode,!!e.reserve,e.sheetPosition]),[['107',false,1],['216',false,2],['213',true,10]]);
     await btn(nav,'志愿表(2)').click();await btn(row(10,true),'已填专业1').waitFor();
     assert.match(await row(2).innerText(),/216/);
   });
   await check(browser,'191-existing',{e1:{...law,reserve:true,sheetPosition:7}},async({page,book,home,nav,row})=>{
     await home();await ui431.priority(page,'专业');
     await page.locator('[data-rec-search]').fill('大数据管理与应用');
     const card=page.locator('.rec-card').filter({hasText:'武汉大学'}).filter({hasText:'107 组'});
     const before=await book();await btn(card,'加入志愿表').click();assert.deepEqual(await book(),before);
     await ui431.savePick(page,2);await btn(card,'已加入').waitFor();
     const list=Object.values((await book()).plans.a.entries).filter(Boolean);
     assert.deepEqual(list.map(e=>[e.groupCode,e.reserve,e.sheetPosition]),[['107',true,7],['107',true,7]]);
     await btn(nav,'志愿表').click();await btn(row(7,true),'已填专业2').waitFor();
   });
   await check(browser,'192-feedback',plan.entries,async({page,row,sheet,ok,dialog,shot})=>{
     await btn(row(1),'移动志愿1').click();
     await dialog('移动志愿').getByRole('spinbutton').fill('3');await ok('移动志愿');
     await btn(row(3),'已填专业1').waitFor();
     await sheet.getByRole('radio',{name:'表格模式'}).check();
     const status=sheet.locator('.vs-feedback');
     assert.equal(await status.count(),1);
     const file=page.waitForEvent('download');await btn(sheet,'导出').click();await file;
     assert.match(await status.innerText(),/导出/);
     await page.evaluate(k=>{
       const state=JSON.parse(GaojiuChoices.getItem(k));state.plans.a.name='外部修改';GaojiuChoices.setItem(k,JSON.stringify(state));
     },key);
     await btn(sheet,'导出').click();
     assert.match(await status.innerText(),/更新/);await shot('error');
     assert.ok(await status.evaluate(e=>{const b=e.getBoundingClientRect();return e.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))}));
   });
   await check(browser,'178-note',{e1:{...law,note:'已核对 · 个人备注'}},async({row,shot})=>{
     await btn(row(1),'已填专业1').click();
     assert.match(await row(1).innerText(),/已核对 · 个人备注/);await shot('note');
   });
   await check(browser,'193-switch',plan.entries,async({page,sheet,book,shot})=>{
     const peer=await page.context().newPage();peer.setDefaultTimeout(7000);
     await peer.goto(base+'#admissions/plans?view=sheet');
     const peerSheet=peer.locator('.vs-sheet');
     await btn(peerSheet,'新建').waitFor();
     await page.evaluate(k=>{
       window.changed=new Promise(resolve=>window.addEventListener('storage',e=>{if(e.key===k)resolve(true)}));
     },key);
     await btn(peerSheet,'新建').click();await btn(peer.getByRole('dialog',{name:'新建志愿表'}),'确定').click();
     await page.evaluate(()=>window.changed);
     const state=await book();assert.notEqual(state.activeId,'a');
     await sheet.getByRole('heading',{name:state.plans[state.activeId].name,exact:true}).waitFor();await shot('current');
     assert.equal(await sheet.locator('.vs-expand').count(),0);await peer.close();
   });
   await check(browser,'195-unnumbered',{},async({page,nav,row,dialog,home,book,shot})=>{
     await home();
     await page.locator('[data-rec-search]').fill('长沙理工大学');
     await page.locator('.rec-expand[data-group=""]').first().click();
     const picker=dialog('可填专业');
     for(const name of ['交通工程','交通运输'])await btn(picker.locator('.md-card').filter({has:page.getByRole('button',{name,exact:true})}),'加入志愿表').click();
     await btn(picker,'保存志愿').click();await btn(nav,'志愿表(2)').click();
     assert.match(await row(1).innerText(),/长沙理工大学/);
     const before=Object.values((await book()).plans.a.entries);
     assert.deepEqual(before.map(e=>e.planMajor),['交通工程','交通运输']);
     await btn(row(2),'修改专业').click();await picker.waitFor();await shot('second');
     assert.equal(await picker.locator('.md-add[aria-pressed=true]').count(),1);
     assert.equal(await picker.locator('.md-card').count(),1);assert.match(await picker.innerText(),/交通运输/);
     await btn(picker,'重置志愿').click();await btn(picker,'保存志愿').click();
     await btn(nav,'志愿表(1)').waitFor();await page.reload();await btn(row(1),'已填专业1').click();
     assert.match(await row(1).innerText(),/交通工程/);
     const entries=(await book()).plans.a.entries;
     assert.equal(entries[before[1].id],null);
     assert.equal(entries[before[0].id].planId,before[0].planId);
   },1280,{province:'江西',rank:''});
   const full=Object.fromEntries(Array.from({length:44},(_,i)=>['g'+i,{...law,id:'g'+i,order:i,groupCode:String(400+i),planId:'p'+i}]));
   full.manual={id:'manual',order:44,schoolId:'whu',majorId:'',groupCode:'',note:'手填占位'};
   await check(browser,'196-primary',full,async({page,nav,home,dialog,book,shot})=>{
     const before=await book();assert.equal(await btn(nav,'志愿表(45)').count(),1);
     await home();await page.locator('[data-rec-search]').fill('武汉大学');
     await page.locator('.rec-expand[data-group="213"]').click();
     const picker=dialog('可填专业');await btn(picker,'加入志愿表').click();await btn(picker,'保存志愿').click();
     assert.equal(await picker.count(),1);assert.match(await picker.getByRole('alert').innerText(),/45/);await shot('blocked');
     assert.deepEqual(await book(),before);
   });
   await check(browser,'196-manual',full,async({page,home,book})=>{
     const before=await book();await home();
     const form=page.locator('#ad-add-entry');await form.locator('[name=schoolId]').selectOption({index:1});
     await form.locator('[name=groupCode]').fill('777');await btn(form,'加入当前方案').click();
     assert.equal(Object.values((await book()).plans.a.entries).length,45);
     assert.match(await page.locator('.ad-status').innerText(),/45/);assert.deepEqual(await book(),before);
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
