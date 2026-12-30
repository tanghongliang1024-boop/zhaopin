'use strict';
// Control only transport timing. Success always uses the same real yearly asset as the application.
const assert=require('node:assert/strict');
const {visible,tabTo}=require('./simulation-activation.cjs');
const btn=(p,name)=>p.getByRole('button',{name,exact:true});
const row=(p,year)=>p.locator('.score-year[data-year="'+year+'"]');
const yearRank=year=>year===2025?'20982名':'16589名';
const isFocused=target=>target.evaluate(e=>e===document.activeElement);
async function intercept(page,province,years){
 const steps=new Map();
 for(const year of years){
   const pattern='**/province-'+province+'-admission-'+year+'-01.json*';
   const holds=Array.from({length:3},()=>{
     let deliver;
     const waiting=new Promise(ok=>{deliver=ok});
     return {waiting,deliver};
   });
   const entry={pattern,holds,hits:0,routed:0};steps.set(year,entry);
   page.on('request',request=>{
     if(new URL(request.url()).pathname.endsWith('/province-'+province+'-admission-'+year+'-01.json'))entry.hits++;
   });
   await page.route(pattern,async route=>{
     const hold=holds[entry.routed++];
     if(!hold||!await hold.waiting)return route.abort('failed');
     await route.fallback();
   });
 }
 return {
   attempts:year=>steps.get(year).hits,
   settle:(year,ok,n=1)=>steps.get(year).holds[n-1].deliver(ok),
   async activate(year,n,key='Enter'){
     const {pattern}=steps.get(year);
     await Promise.all([page.waitForRequest(pattern),page.keyboard.press(key)]);
     assert.equal(steps.get(year).hits,n,year+' 请求次数');
   },
   finish(){for(const {holds} of steps.values())for(const hold of holds)hold.deliver(false)}
 };
}
async function prepare(env,exercise){
 const {page,host,mode,cards,visit,shot}=env;
 await visit();
 const network=await intercept(page,'43',[2024,2025]);
 try{
   await mode('专业');
   await host.getByRole('combobox',{name:'排序',exact:true}).selectOption('优先去年同位次可录取');
   await host.locator('.rf-rank-status[data-state="loading"]').waitFor();
   await btn(host,'显示更多').focus();await page.keyboard.press('Enter');
   assert.equal(await cards.nth(6).getAttribute('data-plan'),'univ-4153010673-2026-18-36');
   const card=host.locator('article.rec-card[data-plan="univ-4153010673-2026-18-36"]');
   const open=btn(card,'历年录取'),history=page.getByRole('dialog',{name:'历年录取',exact:true});
   await tabTo(page,open);await visible(open,'展开后进入历年录取');
   await page.keyboard.press('Enter');await history.waitFor();
   for(const y of [2024,2025])assert.equal(network.attempts(y),1,y+' 已拦截');
   await page.keyboard.press('Escape');await history.waitFor({state:'detached'});
   await visible(open,'返回同一专业');
   await exercise({...env,...network,card,history,press:key=>page.keyboard.press(key)});
   await shot('recovered');
 }finally{network.finish()}
}
async function leavePicker(page,picker){
 await page.keyboard.press('Escape');
 await btn(page.getByRole('dialog',{name:'提示',exact:true}),'取消').click();
 await picker.waitFor({state:'detached'});
 assert.equal(await page.locator('.rec-saved').count(),0);
}
async function ready(host,card){
 assert.equal(await host.locator('article.rec-card .rec-fetch').count(),0,'同一资料恢复后所有可见计划都已更新');
 assert.equal(await host.locator('.rf-rank-status').getAttribute('data-state'),'done','排序也须恢复');
 assert.match(await card.innerText(),/上年位次\s*20982\s*名/);
 for(const y of [2024,2025])assert.ok((await row(card,y).innerText()).replace(/\s/g,'').includes(yearRank(y)));
}
async function pickerRetry(env,year,action){
 return prepare(env,async({page,host,picker,card,press,settle,attempts,activate,shot})=>{
   const other=4049-year,both=action==='both',early=action==='early';
   await press('Tab');await visible(btn(card,'加入志愿表'),'加入志愿表');
   await press('Enter');await picker.waitFor();
   const major=picker.locator('.md-card').filter({has:btn(page,'生物育种科学')});
   const selected=btn(major,'专业1'),status=picker.locator('.md-history'),retry=btn(status,'重试');
   const footer=picker.getByRole('combobox',{name:'专业服从',exact:true});
   await selected.waitFor();settle(year,false);await retry.waitFor();
   assert.ok((await status.innerText()).includes(String(year)));
   await tabTo(page,retry);await visible(retry,'首次重试');await shot('picker-retry');
   if(action==='leave')await press('Tab');
   if(action==='scroll'){
     await press('Home');await page.waitForFunction(()=>document.querySelector('.md-body').scrollTop===0);
   }
   if(!early){
     settle(other,!both);
     if(both)await status.filter({hasText:String(other)}).waitFor();
     else await major.getByText(yearRank(other),{exact:true}).waitFor();
     if(action==='leave')await visible(footer,'已前往页脚');
     else if(action==='scroll'){
       assert.equal(await picker.locator('.md-body').evaluate(e=>e.scrollTop),0,'保留阅读位置');
       assert.ok(await isFocused(retry),'可继续激活重试');
     }else if(action==='sync')await retry.focus();
     else await visible(retry,'另一年份返回后');
   }
   if(action==='leave')await press('Shift+Tab');
   if(both){
     await Promise.all([page.waitForRequest('**/province-43-admission-2024-01.json*'),activate(year,2)]);
     settle(other,true,2);await major.getByText(yearRank(other),{exact:true}).waitFor();
     settle(year,false,2);await retry.waitFor();
     assert.doesNotMatch(await status.innerText(),new RegExp(String(other)));
     await visible(retry,'再次失败仅重试剩余年份');await activate(year,3,'Space');
   }else await activate(year,2);
   if(action!=='sync')await visible(status,'重试中');
   if(action==='waiting-home'){
     await press('Home');await page.waitForFunction(()=>document.querySelector('.md-body').scrollTop===0);
     settle(year,false,2);await retry.waitFor();
     assert.equal(await picker.locator('.md-body').evaluate(e=>e.scrollTop),0,'重试中主动阅读其他专业不应被失败提示拉回');
     assert.ok(await isFocused(retry));await activate(year,3);
   }
   if(action==='leave'){await press('Tab');await visible(footer,'等待时移到页脚')}
   if(action==='close')await leavePicker(page,picker);
   settle(year,true,both||action==='waiting-home'?3:2);
   if(action!=='close'){
     await major.getByText(yearRank(year),{exact:true}).waitFor();
     if(early){
       assert.equal(attempts(other),1);await visible(status,'另一年尚未返回');
       settle(other,true);await major.getByText(yearRank(other),{exact:true}).waitFor();
     }
     await status.filter({hasText:'经核实的更名'}).waitFor();
     assert.equal(await selected.getAttribute('aria-pressed'),'true','原选择未丢失');
     assert.equal(await retry.count(),0);
     if(action!=='sync'){
       if(action!=='leave'){await visible(status,'恢复成功');await press('Tab')}
       await visible(footer,'可继续选择专业服从');
     }
     await leavePicker(page,picker);
   }else await row(card,year).waitFor();
   await visible(btn(card,'加入志愿表'),'关闭后回到已排序的原计划');
   assert.equal(attempts(year),both||action==='waiting-home'?3:2);assert.equal(attempts(other),both?2:1);
   await ready(host,card);
 });
}
async function inlineRetry(env,year,action){
 return prepare(env,async({host,field,card,press,settle,attempts,activate,shot})=>{
   const other=4049-year,retry=btn(card,year+' 年重试');
   settle(year,false);await retry.waitFor();settle(other,true);await row(card,other).waitFor();
   assert.equal(attempts(year),1,'排序后新插入的卡片不能擅自重发失败请求');
   await press('Shift+Tab');await visible(card.locator('summary'),'资料入口');
   await press('Shift+Tab');await visible(retry,'年度重试入口');
   await shot('inline-retry');
   const again=action==='again',key=year===2025?'Enter':'Space';
   await activate(year,2,key);
   if(again){
     const busy=card.locator('.rec-fetch button');
     await visible(busy,'查询中位置');
     assert.equal(await busy.getAttribute('aria-disabled'),'true');
     assert.match(await busy.innerText(),/查询中/);
     await press(key);settle(year,false,2);await retry.waitFor();
     await visible(retry,'连续失败后');assert.equal(attempts(year),2);
     await activate(year,3,key);
   }
   if(action==='away')await field.focus();
   settle(year,true,again?3:2);await row(card,year).waitFor();
   assert.equal(attempts(other),1);assert.equal(attempts(year),again?3:2);
   if(action==='away')assert.ok(await isFocused(field),'保留搜索焦点');
   else if(action!=='sync'){
     await visible(row(card,year),'回到同一年、同一专业的成绩');
     await press('Tab');await visible(card.locator('summary'),'继续键盘操作');
   }
   await ready(host,card);
 });
}
async function schoolRetry({page,cards,visit,all,q,shot}){
 await visit({province:'湖北',rank:''});
 const network=await intercept(page,'42',[2025]);
 try{
   await all();await q('长沙理工大学');
   const line=cards.filter({hasText:/长沙理工大学\s*· 未列组号/}).locator('.rec-school-line').filter({hasText:'物理+化学'});
   const retry=btn(line,'2025 年重试');
   network.settle(2025,false);await retry.waitFor();
   await retry.focus();await visible(retry,'校方投档线查询失败');
   await network.activate(2025,2);network.settle(2025,false,2);
   await retry.waitFor();await visible(retry,'连续失败后仍在同一条校方投档线');
   await network.activate(2025,3,'Space');network.settle(2025,true,3);
   const recovered=row(line,2025);
   await recovered.waitFor();await visible(recovered,'校方投档线重试成功');
   const text=(await recovered.innerText()).replace(/\s/g,'');
   assert.match(text,/564分.*34198名.*靠后10590名.*583分.*低17分/);
   assert.equal(await cards.getByRole('button',{name:'2025 年重试'}).count(),0);
   assert.equal(network.attempts(2025),3);await shot('school-retry');
 }finally{network.finish()}
}
async function nested(env){
 return prepare(env,async({page,host,picker,card,history,press,settle,attempts,activate,shot})=>{
   await press('Tab');await press('Enter');await picker.waitFor();
   const major=picker.locator('.md-card').filter({has:btn(page,'生物育种科学')});
   await btn(major,'专业1').waitFor();
   const launch=btn(major,'历年录取');
   await tabTo(page,launch);await press('Enter');await history.waitFor();
   settle(2025,false);settle(2024,true);await row(history,2024).waitFor();
   const retry=btn(history,'2025 年重试');
   assert.equal(await retry.count(),1,'查询失败后可以直接重试');
   await tabTo(page,retry);await visible(retry,'历年录取的失败年份');
   await activate(2025,2);settle(2025,false,2);await retry.waitFor();
   await visible(retry,'只重试历年录取的失败年份');await shot('nested');
   await activate(2025,3,'Space');settle(2025,true,3);
   const line=row(history,2025);await line.waitFor();await visible(line,'重试的专业年份');
   assert.match((await line.innerText()).replace(/\s/g,''),/588分.*20982名.*靠后2106名.*595分.*低5分/);
   await press('Escape');await history.waitFor({state:'detached'});
   await visible(launch,'回到专业');assert.equal(await btn(picker,'重试').count(),0);
   await major.getByText('20982名',{exact:true}).waitFor();
   assert.equal(await btn(major,'专业1').getAttribute('aria-pressed'),'true');
   await leavePicker(page,picker);
   assert.equal(attempts(2024),1);assert.equal(attempts(2025),3);await ready(host,card);
 });
}
async function sheetRetry({page,host,visit,mode,picker,shot},table,action,reserve=false){
 await visit();await mode('专业');await btn(host,'显示更多').click();
 const card=host.locator('article.rec-card[data-plan="univ-4153010673-2026-18-36"]');
 await btn(card,'加入志愿表').click();await btn(picker,'专业1').waitFor();
 await btn(picker,'保存志愿').click();await btn(page.locator('.rec-saved'),'查看志愿表').click();
 const sheet=page.locator('.vs-sheet'),simple=sheet.getByRole('radio',{name:'精简模式'});
 await simple.waitFor();
 if(reserve){
   await btn(sheet,'移动志愿1').click();
   const move=page.getByRole('dialog',{name:'移动志愿',exact:true});
   await move.getByRole('combobox').selectOption({label:'备选区'});
   await move.getByRole('spinbutton').fill('10');
   await btn(move,'确定').click();await move.waitFor({state:'detached'});
   await btn(sheet,'移动备选10').waitFor();
 }
 const network=await intercept(page,'43',action?[2024,2025]:[2025]);
 try{
   await page.reload({waitUntil:'domcontentloaded'});await simple.waitFor();
   await sheet.getByRole('radio',{name:table?'表格模式':'详细模式'}).check();
   if(!table){
     const expand=btn(sheet,'已填专业1');await expand.waitFor();
     if(await expand.getAttribute('aria-expanded')!=='true')await expand.click();
   }
   const area=sheet.locator(reserve?'.vs-reserve':'.vs-main');
   const major=area.locator(table?'tbody tr':'.vs-major').filter({hasText:'生物育种科学'});
   await major.waitFor();
   const checkedCell=async (cell,year)=>{
     const caption=cell.getByText(year+' · 生物育种科学',{exact:true});
     assert.equal(await caption.count(),1,'重试不能丢失年度和专业');
     assert.equal(await caption.isVisible(),page.viewportSize().width<1280);
     assert.ok(await cell.evaluate(td=>td.tagName==='TD'&&td===document.activeElement),'重试回到整格，包含年份与专业');
   };
   if(action){
     const byYear=y=>table?major.locator('td').filter({hasText:yearRank(y).slice(0,-1)}):row(major,y);
     network.settle(2024,false);const retry=btn(major,'2024 年重试');
     await retry.waitFor();await tabTo(page,retry);await visible(retry,'另一个年份仍在等待');
     const {width}=page.viewportSize();
     await network.activate(2024,2);
     const pending=btn(major,'2024 年查询中…');await visible(pending,'等待区域');
     if(action!=='stay'){
       if(width!==1280)assert.ok(await page.evaluate(()=>scrollY>0),'从下方专业行主动回顶');
       if(action==='wheel'){
         const x=Math.floor(width/2);
         assert.ok(await page.evaluate(px=>!document.elementFromPoint(px,10)?.closest('.vs-content'),x),'滚轮在表格区域以外');
         await page.mouse.move(x,10);await page.mouse.wheel(0,-5000);
       }else await page.keyboard.press('Home');
       await page.waitForFunction(()=>scrollY===0);
     }
     await shot('intent');
     network.settle(2025,true);await byYear(2025).waitFor();
     if(action==='stay')await visible(pending,'另一年份到达后');
     else assert.equal(await page.evaluate(()=>scrollY),0,'另一年份到达时不得滚回专业行');
     network.settle(2024,true,2);await byYear(2024).waitFor();
     if(action==='stay')await visible(byYear(2024),'回到重试年度');
     else{
       assert.equal(await page.evaluate(()=>scrollY),0,'本年度恢复时不得滚回专业行');
       assert.ok(await isFocused(byYear(2024)),'专业行仍可继续键盘操作');
     }
     if(table)await checkedCell(byYear(2024),2024);
     assert.match((await byYear(2024).innerText()).replace(/\s/g,''),/593.*16589.*靠前2287名.*604分.*高4分/);
     assert.match((await byYear(2025).innerText()).replace(/\s/g,''),/588.*20982.*靠后2106名.*595分.*低5分/);
     assert.equal(network.attempts(2025),1);assert.equal(network.attempts(2024),2);
     await shot('two-years');return;
   }
   network.settle(2025,false);
   const retry=btn(major,'2025 年重试');
   await retry.waitFor();await retry.focus();await visible(retry,'志愿表年份重试');
   await network.activate(2025,2);network.settle(2025,false,2);await retry.waitFor();
   await visible(retry,'保存后在志愿表连续重试');await shot('saved-retry');
   await network.activate(2025,3,'Space');network.settle(2025,true,3);
   const result=table?major.locator('td').filter({hasText:'20982'}):row(major,2025);
   await result.waitFor();await visible(result,'回到已保存专业的同一年');
   if(table)await checkedCell(result,2025);
   assert.match((await result.innerText()).replace(/\s/g,''),table?
     /588\/20982.*靠后2106名.*595分.*低5分/:/588分.*20982名.*靠后2106名.*595分.*低5分/);
   assert.equal(network.attempts(2025),3);await shot('saved-recovered');
 }finally{network.finish()}
}
async function delayedDetail(env){
 return prepare(env,async({page,host,card,history,press,settle,activate,shot})=>{
   await press('Enter');await history.waitFor();
   settle(2024,false);
   const retry=btn(history,'2024 年重试');
   await retry.waitFor();await tabTo(page,retry);await visible(retry,'另一年尚在读取');
   settle(2025,true);await row(history,2025).waitFor();
   await visible(retry,'上方历年录取结果到达后');await shot('detail-late');
   await activate(2024,2,'Space');settle(2024,true,2);
   await row(history,2024).waitFor();await visible(row(history,2024),'回到 2024 年');
   await press('Escape');await history.waitFor({state:'detached'});
   await visible(btn(card,'历年录取'),'返回生物育种科学');await ready(host,card);
 });
}
async function retryRemoved(env,which){
 return prepare(env,async({page,host,card,press,settle,attempts,activate,total,shot})=>{
   const order=host.getByRole('combobox',{name:'排序',exact:true});
   const displaced=which==='displaced';
   const owner=displaced?host.locator('article.rec-card[data-plan="univ-4153010673-2026-18-37"]'):card;
   const retry=btn(owner,'2025 年重试');
   settle(2025,false);await retry.waitFor();settle(2024,true);await row(card,2024).waitFor();
   await retry.focus();await visible(retry,'原计划重试');
   await activate(2025,2);
   if(which==='home'){
     await press('Home');await page.waitForFunction(()=>scrollY===0);
   }
   if(which==='sort'){
     await order.selectOption('招生人数从高到低');await order.focus();
   }
   settle(2025,true,2);
   if(which==='sort'){
     await page.waitForFunction(()=>!document.querySelector('.rec-results .rec-fetch'));
     assert.equal(await host.locator('article.rec-card').count(),6,'切换排序会回到第一页');
     assert.ok(await isFocused(order));
     assert.equal(await order.inputValue(),'招生人数从高到低');
     assert.match(await host.locator('.rf-rank-status').innerText(),/招生人数从高到低/);
     await order.selectOption('优先去年同位次可录取');
     await btn(host,'显示更多').click();await row(card,2025).waitFor();
   }
   await host.locator('.rf-rank-status[data-state="done"]').waitFor();
   if(displaced){
     assert.equal(await owner.count(),0);await visible(total,'原计划移出首屏时回到结果统计');
   }else if(which==='home'){
     assert.equal(await page.evaluate(()=>scrollY),0,'读取时主动回到页首');
     assert.ok(await isFocused(row(card,2025)));
   }
   await ready(host,card);
   assert.equal(attempts(2025),2);assert.equal(attempts(2024),1);await shot('changed-'+which);
 });
}
async function missing({page,host,mode,visit,q,shot}){
 await visit();
 const network=await intercept(page,'43',[2025]);
 try{
   await mode('专业');await host.getByRole('combobox',{name:'搜索范围'}).selectOption('院校');await q('武汉大学');
   const card=host.locator('article.rec-card[data-plan="whu-whu-plan-18-2026-da39a3-74"]');
   const more=btn(host,'显示更多');
   for(let n=0;n<10&&!await card.count()&&await more.count();n++)await more.click();
   assert.equal(await card.count(),1,'武汉大学药学中外合作具体计划');
   assert.match(await card.innerText(),/药学.*中外合作办学/);
   network.settle(2025,false);
   const retry=btn(card,'2025 年重试');await retry.waitFor();
   await retry.focus();await visible(retry,'未找到对应成绩的专业');
   await network.activate(2025,2);network.settle(2025,true,2);
   const message=card.getByText('2025 年暂无对应专业记录',{exact:true});
   await message.waitFor();await visible(message,'未找到对应成绩时保留同卡定位');
   assert.equal(await row(card,2025).count(),0,'不编造读数');
   assert.equal(network.attempts(2025),2);await shot('missing');
 }finally{network.finish()}
}
async function priorityIntent({page,host,cards,visit,mode,shot},action,pass){
 await visit();
 const network=await intercept(page,'43',[2025]);
 const order=host.getByRole('combobox',{name:'排序',exact:true});
 const status=host.locator('.rf-rank-status'),retry=btn(status,'重新读取');
 try{
   await mode('专业');await order.focus();await order.selectOption('优先去年同位次可录取');
   const initial=await cards.evaluateAll(es=>es.map(e=>e.dataset.plan));
   assert.equal(initial.length,6);
   network.settle(2025,false);await retry.waitFor();
   await tabTo(page,retry);await visible(retry,'键盘到达排序重试入口');
   await network.activate(2025,2);
   await host.locator('.rf-rank-status[data-state="loading"]').waitFor();
   await visible(status,'读取上年专业位次');
   if(action==='wheel'){
     const {width,height}=page.viewportSize();
     await page.mouse.move(width/2,height/2);await page.mouse.wheel(0,-5000);
   }else if(action!=='stay')await page.keyboard.press(action);
   if(action!=='stay')await page.waitForFunction(()=>scrollY===0);
   await shot('waiting');
   network.settle(2025,pass,2);
   await host.locator('.rf-rank-status[data-state="'+(pass?'done':'error')+'"]').waitFor();
   if(pass){
     await page.waitForFunction(()=>!document.querySelector('article.rec-card .rec-fetch'));
     assert.match(await cards.first().innerText(),/上年位次/);assert.equal(await retry.count(),0);
   }else{
     assert.deepEqual(await cards.evaluateAll(es=>es.map(e=>e.dataset.plan)),initial);
     assert.equal(await retry.count(),1);
   }
   assert.equal(network.attempts(2025),2);assert.ok(await isFocused(status),'未移到其他控件');
   if(action==='stay')await visible(status,'继续阅读排序提示');
   else assert.equal(await page.evaluate(()=>scrollY),0,'主动滚回页首后排序提示不能把页面拉回');
   await shot('settled');
   if(!pass){
     await page.keyboard.press('Tab');await visible(retry,'连续失败仍能用键盘重试');
     await network.activate(2025,3,'Space');network.settle(2025,true,3);
     await host.locator('.rf-rank-status[data-state="done"]').waitFor();
     await visible(status,'用户再次激活后跟随最新操作');
     assert.equal(network.attempts(2025),3);
   }
 }finally{network.finish()}
}
module.exports={
 rankHomeSuccess:env=>priorityIntent(env,'Home',true),
 rankHomeFailure:env=>priorityIntent(env,'Home',false),
 rankWheelSuccess:env=>priorityIntent(env,'wheel',true),
 rankCtrlFailure:env=>priorityIntent(env,'Control+Home',false),
 rankStillFailure:env=>priorityIntent(env,'stay',false),
 retryHistoryPendingHome:env=>pickerRetry(env,2025,'waiting-home'),
 retryHistoryDelayedDetail:delayedDetail,
 retryHistoryDisplaced:env=>retryRemoved(env,'displaced'),
 retryHistoryCardHome:env=>retryRemoved(env,'home'),
 retryHistoryCardMissing:missing,
 retryHistoryCardSort:env=>retryRemoved(env,'sort'),
 retryHistoryDetail:nested,
 retryHistorySheetWheel:env=>sheetRetry(env,false,'wheel'),
 retryHistoryTableWheel:env=>sheetRetry(env,true,'wheel'),
 retryHistorySheetHome:env=>sheetRetry(env,false,'home'),
 retryHistoryTableHome:env=>sheetRetry(env,true,'home'),
 retryHistorySheetStay:env=>sheetRetry(env,false,'stay'),
 retryHistoryTableStay:env=>sheetRetry(env,true,'stay'),
 retryHistorySheet:env=>sheetRetry(env,false),
 retryHistoryTable:env=>sheetRetry(env,true),
 retryHistoryTableReserve:env=>sheetRetry(env,true,undefined,true),
 retryHistoryPicker:env=>pickerRetry(env,2025,'stay'),
 retryHistoryReverse:env=>pickerRetry(env,2024,'stay'),
 retryHistoryBoth:env=>pickerRetry(env,2025,'both'),
 retryHistoryEarly:env=>pickerRetry(env,2024,'early'),
 retryHistoryLeave:env=>pickerRetry(env,2024,'leave'),
 retryHistoryHome:env=>pickerRetry(env,2025,'scroll'),
 retryHistoryClose:env=>pickerRetry(env,2025,'close'),
 retryHistorySync:env=>pickerRetry(env,2025,'sync'),
 retryHistoryCard:env=>inlineRetry(env,2025,'again'),
 retryHistorySpace:env=>inlineRetry(env,2024,'again'),
 retryHistoryAway:env=>inlineRetry(env,2024,'away'),
 retryHistoryRank:env=>inlineRetry(env,2025,'sync'),
 retryHistorySchool:schoolRetry
};
