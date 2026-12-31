'use strict';
// Run through the simulation-filters.cjs harness with both real yearly packets held.
const assert=require('node:assert/strict');
const scenarios=[
 'HistorySourceSpace','HistorySourceMouse','HistorySourceTouch','HistorySourceHome',
 'HistorySourceReturn','HistorySourceReverse','HistoryPickerBoth','HistoryPickerShort',
 'HistoryPickerProof','HistoryPickerLeave','HistoryPickerSave','HistorySourceDisplaced',
 'HistoryPickerUnpick','HistoryPickerReactivate','HistoryGroupChoose','HistoryGroupTap',
 'HistoryGroupHistory','HistoryGroupReturn'
];
const btn=(p,name)=>p.getByRole('button',{name,exact:true});
const isFocused=target=>target.evaluate(e=>e===document.activeElement);
async function visible(target,phase){
 assert.equal(await target.count(),1,phase);
 const point=await target.evaluate(e=>{
   const b=e.getBoundingClientRect(),x=b.left+b.width/2;
   const hit=[b.top+3,b.top+b.height/2,b.bottom-3].map(y=>e.contains(document.elementFromPoint(x,y)));
   return {active:e===document.activeElement,hit,x,y:b.top+b.height/2};
 });
 assert.ok(point.active,phase+' 焦点');
 assert.deepEqual(point.hit,[true,true,true],phase+' 控件上中下均应可操作 '+JSON.stringify(point));
 return point;
}
async function tabTo(page,target){
 for(let i=0;i<180;i++){
   if(await isFocused(target))return;
   await page.keyboard.press('Tab');
 }
 assert.fail('按 Tab 未到达 '+target);
}
// Keep the original ranking assertions after the reader closes the displaced plan.
async function pendingSource({page,host,cards,shot,activate}){
 const id='univ-4153010673-2026-18-37';
 const next=host.locator('article[data-plan="'+id+'"]');
 const summary=next.locator('details[open] summary');
 const element=await summary.elementHandle();
 const order=()=>cards.evaluateAll(nodes=>nodes.map(row=>row.dataset.plan));
 const before=await order();
 assert.equal(before.length,18);assert.equal(before[7],id);
 return async()=>{
   const status=host.locator('.rf-rank-status[data-state="done"]');
   assert.match(await status.innerText(),/收起来源后按上年位次更新排序/);
   assert.deepEqual(await order(),before,'正在读取时原计划和相邻顺序不变');
   assert.ok(await summary.evaluate((e,original)=>e===original,element),'保留当前来源节点');
   const spot=await visible(summary,'上年位次返回后仍可收起原来源');
   assert.match(await next.locator('details[open]').innerText(),/收起来源后按上年位次更新排序/);
   await shot('reading-before-sort');
   await activate(spot);
   await next.waitFor({state:'detached'});
   assert.doesNotMatch(await status.innerText(),/收起来源后/);
   assert.equal(await cards.count(),18);
   assert.equal(await host.locator('.rec-saved').count(),0);
 };
}
async function exercise({which,page,host,cards,id,shot,picker,release,release24}){
 const press=key=>page.keyboard.press(key);
 const result=host.locator('article.rec-card[data-plan="'+id+'"]');
 const ranking=state=>host.locator('.rf-rank-status[data-state="'+state+'"]').waitFor();
 const history=page.getByRole('dialog',{name:'历年录取',exact:true});
 const reverse=which==='HistorySourceReverse'||which==='HistoryPickerProof';
 const short=which==='HistoryPickerShort';
 const deliver=async(year,closeSource)=>{
   if(year===2025){
     release();await ranking('done');
     if(closeSource)await closeSource();
     assert.notEqual(await cards.nth(6).getAttribute('data-plan'),id);
   }else{
     release24();
     await page.waitForFunction(()=>!Array.from(document.querySelectorAll('article .rec-fetch')).some(e=>e.innerText.includes('2024')));
   }
   assert.equal(await result.count(),1);
 };
 if(short)await deliver(2025);
 await press('Escape');await history.waitFor({state:'detached'});
 await visible(btn(result,'历年录取'),'历年录取关闭');
 const stages=short?[2024]:reverse?[2024,2025]:[2025,2024];
 if(which==='HistorySourceDisplaced'){
   await press('Tab');await press('Tab');
   const next=host.locator('article[data-plan="univ-4153010673-2026-18-37"]');
   const spot=await visible(next.locator('summary'),'下一条计划');
   const {width}=page.viewportSize();
   const activate=async point=>{
     if(width===320)await page.touchscreen.tap(point.x,point.y);
     else if(width===375)await page.mouse.click(point.x,point.y);
     else await press('Space');
   };
   await activate(spot);
   assert.equal(await next.locator('details[open]').count(),1);
   const closeSource=await pendingSource({page,host,cards,shot,activate});
   for(const year of stages){
     await deliver(year,closeSource);assert.equal(await next.count(),0);
     await visible(host.locator('.rec-total'),'原计划移出后 '+year);
   }
   assert.equal(await host.locator('.rec-saved').count(),0);
   return;
 }
 if(which.startsWith('HistorySource')){
   const source=result.locator('summary').filter({hasText:'查看计划与来源'});
   await press('Shift+Tab');
   const spot=await visible(source,'操作前');
   const checkOpen=async open=>assert.equal(await source.evaluate(e=>e.parentElement.open),open,'来源展开状态');
   await checkOpen(false);
   if(which==='HistorySourceMouse')await page.mouse.click(spot.x,spot.y);
   else if(which==='HistorySourceTouch')await page.touchscreen.tap(spot.x,spot.y);
   else if(which==='HistorySourceReturn'){
     await press('Home');await page.waitForFunction(()=>scrollY===0);
     await press('Enter');await visible(source,'回页首后回车重新激活');await checkOpen(true);
     await press('Home');await page.waitForFunction(()=>scrollY===0);
     await press('Space');await visible(source,'回页首后空格收起');await checkOpen(false);
     await press('End');
     await page.waitForFunction(()=>scrollY>0&&Math.abs(scrollY+innerHeight-document.scrollingElement.scrollHeight)<1);
     await press('Enter');await visible(source,'从页尾回车展开');await checkOpen(true);
     await press('Home');await page.waitForFunction(()=>scrollY===0);
     await press('Space');await visible(source,'连续返回页首再激活');await checkOpen(false);
     await press('Enter');
   }else if(which==='HistorySourceReverse')await press('Shift+Space');
   else if(which==='HistorySourceHome')await press('Enter');
   else{
     await press('Enter');await checkOpen(true);await visible(source,'回车展开');
     await press('Space');await checkOpen(false);await visible(source,'空格收起');
     await press('Space');
   }
   await checkOpen(true);await visible(source,'来源展开');
   const leave=which==='HistorySourceHome';
   if(leave){await press('Home');await page.waitForFunction(()=>scrollY===0)}
   await ranking('loading');await shot('source');
   for(const year of stages){
     await deliver(year);await checkOpen(true);
     if(leave)assert.equal(await page.evaluate(()=>scrollY),0,'主动离开后不得滚回');
     else await visible(source,year+' 年来源');
   }
   assert.equal(await host.locator('.rec-saved').count(),0);
   await shot('settled');
   return;
 }
 await press('Tab');await visible(btn(result,'加入志愿表'),'打开可填专业前');
 await press('Enter');await picker.waitFor();
 const major=picker.locator('.md-card').filter({has:btn(page,'生物育种科学')});
 const selected=btn(major,'专业1'),save=btn(picker,'保存志愿'),body=picker.locator('.md-body');
 await selected.waitFor();
 const proof=which==='HistoryPickerProof',leave=which==='HistoryPickerLeave',footer=which==='HistoryPickerSave';
 const unpick=which==='HistoryPickerUnpick',again=which==='HistoryPickerReactivate';
 let current=proof?major.locator('summary'):footer?save:selected;
 await tabTo(page,current);await visible(current,'分片返回前');
 if(proof)await press('Space');
 if(unpick){
   await press('Space');
   current=btn(major,'加入志愿表');
   await visible(current,'取消后等待');assert.ok(await save.isDisabled());
 }
 if(leave||again){
   if(page.viewportSize().width===320)assert.ok(await body.evaluate(e=>e.scrollTop>0),'已到下方专业');
   await press('Home');await page.waitForFunction(()=>document.querySelector('.md-body').scrollTop===0);
 }
 if(again){
   await press('Enter');await visible(btn(major,'加入志愿表'),'滚走后键盘取消');
   await press('Space');await visible(selected,'滚走后键盘重选');
 }
 await shot('waiting-picker');
 for(const year of stages){
   const text=year===2025?'20982名':'16589名';
   assert.equal(await major.getByText(text,{exact:true}).count(),0,'专业年份仍未返回');
   await deliver(year);
   await major.getByText(text,{exact:true}).waitFor();
   if(year===stages.at(-1))await picker.locator('.md-history').filter({hasText:'经核实的更名'}).waitFor();
   if(unpick)assert.equal(await current.getAttribute('aria-pressed'),'false');
   else assert.equal(await selected.getAttribute('aria-pressed'),'true');
   if(proof)assert.equal(await major.locator('details[open]').count(),1);
   if(leave){
     assert.equal(await body.evaluate(e=>e.scrollTop),0,'保留主动阅读位置');
     assert.ok(await isFocused(current),'原专业仍有焦点');
   }else await visible(current,year+' 年弹窗');
   await shot('picker-'+year);
 }
 if(footer||which==='HistoryPickerBoth'){
   if(!footer){
     await press('Enter');await visible(btn(major,'加入志愿表'),'取消选择');
     assert.ok(await save.isDisabled());
     await press('Space');await visible(selected,'重新选中');
     await tabTo(page,save);
   }
   await visible(save,'保存');await press('Enter');await picker.waitFor({state:'detached'});
   const view=btn(host.locator('.rec-saved'),'查看志愿表');await view.waitFor();
   await tabTo(page,view);await visible(view,'进入志愿表');await press('Enter');
   const sheet=page.locator('.vs-main');
   await sheet.waitFor();
   const expand=btn(sheet,'已填专业1');
   if(await expand.getAttribute('aria-expanded')!=='true')await expand.click();
   await sheet.getByRole('heading',{name:'生物育种科学',exact:true}).waitFor();
   assert.equal(await sheet.locator('.vs-major').filter({hasText:'生物育种科学'}).count(),1);
 }else{
   if(unpick){await press('Enter');await visible(selected,'再次预选')}
   if(leave){
     await press('Shift+Tab');await visible(major.locator('summary'),'主动移回来源');
   }
   await press('Escape');await btn(page.getByRole('dialog',{name:'提示',exact:true}),'取消').click();
   await picker.waitFor({state:'detached'});
   assert.equal(await host.locator('.rec-saved').count(),0);
   await visible(btn(result,'加入志愿表'),'取消预选');
 }
 await shot('settled');
}
// The list can re-sort *inside* a multi-major group, including beneath an open child dialog.
async function group({which,page,field,cards,picker,shot,release,release24,held}){
 await field.fill('武汉大学');await field.press('Enter');
 const card=cards.filter({hasText:'武汉大学'}).filter({hasText:'109 组'});
 const launch=card.locator('.rec-expand');
 const tap=which==='HistoryGroupTap',nested=which==='HistoryGroupReturn';
 const choose=tap||which==='HistoryGroupChoose';
 const name=choose?'遥感科学与技术(知卓创新班)':'机器人工程';
 if(tap)await launch.tap();
 else{await launch.focus();await page.keyboard.press('Enter')}
 await picker.waitFor();
 const major=picker.locator('.md-card').filter({has:btn(page,name)});
 const names=()=>picker.locator('.md-name').allInnerTexts();
 const before=await names();
 assert.ok(before.length>1&&before.includes(name));
 const target=choose?major.locator('.md-add'):btn(major,'历年录取');
 if(tap)await target.tap();
 else{
   await tabTo(page,target);
   if(choose)await page.keyboard.press('Enter');
 }
 if(choose)assert.equal(await target.innerText(),'专业1');
 if(page.viewportSize().width===1240){
   const pane=picker.locator('.md-body'),frame=await pane.boundingBox(),r=await target.boundingBox();
   const dy=Math.round(r.y+r.height/2-frame.y-(choose?frame.height-46:42));
   const end=await pane.evaluate(n=>n.scrollTop)+dy;
   await page.mouse.move(frame.x+3,frame.y+16);
   await page.mouse.wheel(0,dy);
   await page.waitForFunction(y=>Math.abs(document.querySelector('.md-body').scrollTop-y)<1,end);
 }
 const initial=await visible(target,'院校优先 109 组');
 // An open child can cover the picker. Identify the underlying geometry before opening it.
 const activeCards=await picker.locator('.md-card').evaluateAll(cards=>cards.filter(c=>{
   const b=c.closest('.md-body').getBoundingClientRect();
   return [...c.querySelectorAll('button,summary,a')].some(el=>{
     const r=el.getBoundingClientRect();
     return r.top>=b.top&&r.bottom<=b.bottom&&el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
   });
 }).map(c=>c.querySelector('.md-name').innerText));
 const multiple=page.viewportSize().width!==1240;
 assert.equal(activeCards.length,!multiple?1:tap&&page.viewportSize().width===1280?3:2);
 assert.equal(before.indexOf(name),choose?11:13);
 assert.ok(activeCards.includes(name));
 const history=page.getByRole('dialog',{name:'历年录取',exact:true});
 if(nested){await page.keyboard.press('Enter');await history.waitFor()}
 assert.ok(held(),'确实阻塞两个年度的真实请求');
 await shot('group-held');
 for(const year of [2025,2024]){
   if(year===2025){
     release();await major.locator('.score-year[data-year="2025"]').waitFor();
     if(!multiple)assert.notEqual((await names()).indexOf(name),before.indexOf(name),'该专业实际换位');
     const line=(await major.locator('.score-year[data-year="2025"]').innerText()).replace(/\s/g,'');
     assert.ok(line.includes(choose?'最低位次1566名比我位次靠前17310名等效分662分等效分差高62分':'最低位次2346名比我位次靠前16530名等效分655分等效分差高55分'),line);
   }else{
     release24();
     await picker.locator('.md-history').filter({hasText:'经核实的更名'}).waitFor();
   }
   if(nested)assert.ok(await history.evaluate(e=>e.contains(document.activeElement)),'二级弹窗内保留焦点');
   else await visible(target,year+' 年整组重排');
   if(choose)assert.equal(await target.innerText(),'专业1');
   if(multiple){
     assert.deepEqual(await names(),before,'两张卡仍可操作时不交换位置');
     const r=await target.boundingBox();
     assert(Math.abs(r.y+r.height/2-initial.y)<1,'原操作点保持稳定');
     if(!nested)assert(await target.evaluate((n,p)=>n.contains(document.elementFromPoint(p.x,p.y)),initial));
     if(year===2024)assert.match(await picker.locator('.md-history').innerText(),/结束当前操作后更新排序/);
   }
 }
 if(multiple&&!nested){
   // Reach the same card's source, then return across the completed reorder.
   await page.keyboard.press(choose?'Shift+Tab':'Tab');
   await visible(major.locator('summary'),'重新排序时来源仍是原专业');
   await page.keyboard.press(choose?'Tab':'Shift+Tab');
   await visible(target,'重新排序后回到同一专业原控件');
 }
 if(nested){
   await page.keyboard.press('Escape');await history.waitFor({state:'detached'});
   await visible(target,'关闭历年录取后仍能操作');
 }
 assert.notEqual((await names()).indexOf(name),before.indexOf(name),'结束操作后该专业实际换位');
 assert.equal((await names()).indexOf(name),choose?8:7);
 assert.doesNotMatch(await picker.locator('.md-history').innerText(),/结束当前操作后更新排序/);
 await shot('group-settled');
 if(!choose){await tabTo(page,major.locator('.md-add'));await page.keyboard.press('Enter')}
 assert.equal(await btn(picker,'专业1').count(),1);
 assert.equal(await btn(major,'专业1').count(),1,'仍是原专业');
 await page.keyboard.press('Escape');await btn(page.getByRole('dialog',{name:'提示',exact:true}),'取消').click();
 await picker.waitFor({state:'detached'});
 await visible(launch,'返回原院校组');
 assert.equal(await page.locator('.rec-saved').count(),0);
}
module.exports={scenarios,exercise,group,visible,tabTo,pendingSource};
