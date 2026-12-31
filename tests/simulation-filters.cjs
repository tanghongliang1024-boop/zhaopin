'use strict';
// Synthetic visitor. No account or API writes. The expected examples are frozen independently in the test log.
const {chromium}=require('playwright');
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {FILTER_SITE:site,FILTER_EVIDENCE:dest,FILTER_CASES:target}=process.env;
if(site)assert.ok(['https://139.199.78.12/zhaopin/','https://tanghongliang1024-boop.github.io/zhaopin/'].includes(site));
const base=site||'http://filter.localhost/';
const profile={province:'湖南',year:'2026',batch:'本科批',examType:'普通类',track:'新高考选科',subjects:['物理','化学','生物'],score:'600',rank:'18876',scoreMode:'estimate'};
const role=(p,type,name)=>p.getByRole(type,{name,exact:typeof name==='string'});
const btn=(p,name)=>role(p,'button',name);
const select=(p,name)=>role(p,'combobox',name);
const click=async(p,n)=>{const b=btn(p,n);assert.equal(await b.count(),1,'唯一入口 '+n);await b.click()};
const tick=async(p,n)=>{const c=role(p,'checkbox',n);assert.equal(await c.count(),1,'唯一条件 '+n);await c.check();assert.ok(await c.isChecked())};
const has=async(l,re)=>assert.match(await l.innerText(),re);
const retries=require('./simulation-retry.cjs');
const activation=require('./simulation-activation.cjs');
const continuedHistory=[...activation.scenarios,'HistoryNext','HistoryReturn','HistoryPrevious','HistoryCross','HistoryNextScroll',
 'HistoryToPicker','HistoryEarlyWheel','HistoryEarlyHome','HistoryEarlyDisplaced','HistoryEarlyReverse','HistoryEarlyPlain'];
function screenHeight(width,test){
 if(/^rank(Home|Wheel|Ctrl|Still)/.test(test)){
   if(width===320)return test==='rankCtrlFailure'?568:360;
   if(width===375)return 667;
 }
 if(test.startsWith('retryHistory')&&width!==1280){
   return width===375?667:/Card|Space|Away|Rank|School|Sheet|Table/.test(test)?568:360;
 }
 if(width===320&&test.startsWith('lateHistoryGroup'))return 568;
 if(width===1260&&test.startsWith('lateHistoryGroup'))return 628;
 if(width===1240&&test.startsWith('lateHistoryGroup'))return 360;
 if(width===1280)return test==='searchBack'?820:850;
 if(width===375)return activation.scenarios.includes(test.slice(4))?667:812;
 if(width===568)return 320;
 if(width===360)return 375;
 if(['rankBack','searchBack','savedLate','savedTab','lateHistoryPickerShort'].includes(test))return 568;
 return test==='lateHistoryLate'||continuedHistory.includes(test.slice(4))?360:640;
}
async function run(browser,width,test,fn){
 const hasTouch=(test.startsWith('explain')&&!['explainPointer','explainKeys','explainDrag','explainHoverSwap','explainPopupScroll','explainMajorKeys','explainSpecialKeys','explainShort','explainNoteWheel','explainPage','explainReadKeys','explainOuterKeys','explainApproach'].includes(test))||test==='lateHistorySourceTouch'||test==='lateHistoryGroupTap'||(test==='lateHistorySourceDisplaced'&&width===320)||width!==1280&&['choose','savedLate','savedOrder','savedTable'].includes(test);
 const ctx=await browser.newContext({hasTouch,isMobile:test.startsWith('explain')&&hasTouch&&width<600,viewport:{width,height:screenHeight(width,test)},serviceWorkers:'block',reducedMotion:'reduce'});
 const page=await ctx.newPage(),errors=[];
 page.setDefaultTimeout(site?50000:4800);
 page.on('pageerror',e=>errors.push(e.message));
 page.on('requestfailed',r=>{if(r.isNavigationRequest())errors.push(r.failure()?.errorText)});
 page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
 await page.route('**/*',r=>{
   const req=r.request(),u=new URL(req.url());
   if(!u.href.startsWith(base)||!['GET','HEAD'].includes(req.method())){errors.push(req.method()+' '+u.origin);return r.abort()}
   if(site)return r.continue();
   const file=path.join(width===1280?'.':'dist',u.pathname.slice(1)||'index.html');
   return fs.existsSync(file)&&fs.statSync(file).isFile()?r.fulfill({path:file}):r.abort();
 });
 const shot=async label=>{if(dest){fs.mkdirSync(dest,{recursive:true});await page.screenshot({path:path.join(dest,[width,test,label].join('-')+'.png')})}};
 const field=page.locator('[data-rec-search]'),host=page.locator('.ad-recommend'),cards=host.locator('article.rec-card');
 const find=(s,g)=>cards.filter({hasText:s}).filter({hasText:g+' 组'});
 const inspect=async()=>{
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'无整页横向溢出');
  const over=await page.locator('.rf-main button,.rf-main select,.rf-main input,.rf-panel[open] footer button,.rf-panel[open] [role=tab]').evaluateAll(es=>es.flatMap(e=>{
    const r=e.getBoundingClientRect();if(!r.width)return [];
    return r.x<-.5||r.right>innerWidth+.5||r.height<30||e.tagName==='BUTTON'&&e.scrollWidth>e.clientWidth+1?[e.outerHTML.slice(0,110)]:[]
  }));
  assert.deepEqual(over,[],'操作按钮无裁切');
 };
 const open=async (label,name=label+'筛选')=>{await click(host,label);const pane=role(page,'dialog',name);await pane.waitFor();await inspect();return pane};
 const accept=async pane=>{await click(pane,'确定');await pane.waitFor({state:'detached'});await inspect()};
 const mode=async value=>{const el=select(host,'推荐模式');assert.equal(await el.count(),1,'模式下拉');await el.selectOption(value);await inspect()};
 const all=async()=>{await host.locator('[data-band="全部"]').click()};
 const q=async value=>{await field.fill(value);await field.press('Enter')};
 const ready=async()=>{await field.waitFor();await inspect()};
 const visit=async(patch={})=>{
   await page.addInitScript(({base,p})=>{if(!location.href.startsWith(base))return;
     const k='gaojiu:admissions-profile:1';if(!localStorage.getItem(k))localStorage.setItem(k,JSON.stringify(p));
   },{base,p:{...profile,...patch}});
   await page.goto(base+'#admissions/plans',{waitUntil:'domcontentloaded'});
   if(patch.year&&patch.year!=='2026')await btn(host,'查看 2026 年历史演练').click();
   await ready();
 };
 const total=host.locator('.rec-total'),picker=role(page,'dialog','可填专业');
 try{
   await fn({page,host,field,cards,find,total,picker,inspect,open,accept,mode,all,q,ready,visit,shot});
   await inspect();assert.deepEqual(errors,[]);
   console.log('PASS',width,test,base);
 }catch(err){await shot('failed').catch(()=>{});console.error('FAIL',width,test,err.message,errors);throw err}
 finally{await ctx.close()}
}
// Hold a real shard until focus has moved. Synthetic visitors only, no production writes.
async function delayedRanking({page,host,cards,mode,field,visit,shot,picker,total},which){
 await visit();
 const historyCase=which.includes('History');
 const continued=continuedHistory.includes(which),early=which.startsWith('HistoryEarly');
 const secondYear=continued||['HistoryLate','HistoryAway','HistoryScroll'].includes(which);
 let release24,held24=0;
 const gate24=new Promise(resolve=>{release24=resolve});
 if(secondYear)await page.route('**/province-43-admission-2024-01.json*',async route=>{
   held24++;await gate24;await route.fallback();
 });
 let release,held=0;
 const gate=new Promise(resolve=>{release=resolve});
 await page.route('**/province-43-admission-2025-01.json*',async route=>{
   held++;await gate;await route.fallback();
 });
 const focused=locator=>locator.evaluate(el=>document.activeElement===el);
 const verify=async target=>{
   assert.equal(await target.count(),1,'返回位置唯一');
   assert.ok(await focused(target),'上年位次返回后焦点正确 '+which);
   assert.ok(await target.evaluate(el=>{
     const r=el.getBoundingClientRect();
     return [r.top+3,r.bottom-3].every(y=>el.contains(document.elementFromPoint(r.left+r.width/2,y)));
   }),'定位控件没有被固定导航遮住 '+which);
 };
 try{
   if(which.startsWith('HistoryGroup')){
     return await activation.group({which,page,field,cards,picker,shot,release,release24,held:()=>held>0&&held24>0});
   }
   await mode('专业');
   await select(host,'排序').selectOption('优先去年同位次可录取');
   await host.locator('.rf-rank-status[data-state="loading"]').waitFor();
   const more=btn(host,'显示更多');
   await more.focus();await page.keyboard.press('Enter');
   assert.equal(await cards.count(),18);
   const displaced=which.startsWith('Displaced');
   const index=displaced?7:6;
   const first=cards.nth(index),id=await first.getAttribute('data-plan');
   assert.equal(id,displaced?'univ-4153010673-2026-18-37':'univ-4153010673-2026-18-36','云南大学相邻专业计划');
   if(which==='Heading')assert.ok(await focused(first.locator('h3')));
   if(which==='Source'||which==='Displaced'){
     await first.locator('summary').focus();
     await page.keyboard.press('Enter');
     assert.equal(await first.locator('details[open]').count(),1);
   }
   if(which==='Other')await host.locator('[data-band="稳"]').focus();
   if(which==='Search')await field.focus();
   if(which==='More')await more.focus();
   if(['Add','Dialog','DisplacedDialog'].includes(which)){
     const add=first.locator('.rf-add');assert.ok(await add.isEnabled());
     await add.focus();
     if(which!=='Add'){
       await page.keyboard.press('Enter');await picker.waitFor();
     }
   }
   if(which==='HistoryEarlyPlain')await btn(first,'历年录取').focus();
   else if(historyCase){
     await click(first,'历年录取');await role(page,'dialog','历年录取').waitFor();
   }
   assert.ok(held>0,'2025 省录取分片确实被拦截');
   await shot('waiting');
   if(activation.scenarios.includes(which)){
     assert.ok(held24>0,'2024 省录取分片确实被拦截');
     return await activation.exercise({which,page,host,cards,id,shot,picker,release,release24});
   }
   const earlyDisplaced=which==='HistoryEarlyDisplaced';
   const atTop=async()=>assert.equal(await page.evaluate(()=>scrollY),0,'用户回到页首后异步排序不应强制滚回 '+which);
   if(early){
     if(which==='HistoryEarlyPlain')assert.ok(await focused(btn(first,'历年录取')));
     else{
       await page.keyboard.press('Escape');
       await role(page,'dialog','历年录取').waitFor({state:'detached'});
       await verify(btn(first,'历年录取'));
     }
     if(earlyDisplaced){
       await page.keyboard.press('Tab');await page.keyboard.press('Tab');
       assert.ok(await cards.nth(7).evaluate(el=>el.contains(document.activeElement)));
       assert.equal(await cards.nth(7).getAttribute('data-plan'),'univ-4153010673-2026-18-37');
     }
     if(which==='HistoryEarlyWheel'){
       await page.mouse.move(100,200);await page.mouse.wheel(0,-30000);
     }else await page.keyboard.press('Home');
     await page.waitForFunction(()=>scrollY===0);
     assert.equal(await host.locator('.rf-rank-status[data-state="loading"]').count(),1);
     if(which==='HistoryEarlyReverse'){
       assert.ok(held24>0);release24();
       await page.waitForFunction(()=>!Array.from(document.querySelectorAll('article.rec-card .rec-fetch')).some(n=>n.textContent.includes('2024')));
       await atTop();
     }
   }
   const closeSource=which==='Displaced'?await activation.pendingSource({
     page,host,cards,shot,activate:()=>page.keyboard.press('Enter')
   }):null;
   release();
   await host.locator('.rf-rank-status[data-state="done"]').waitFor();
   if(closeSource)await closeSource();
   const same=host.locator('.rec-card[data-plan="'+id+'"]');
   if(displaced)assert.equal(await same.count(),0,'重排后原专业已经离开加载范围');
   else {
     assert.equal(await same.count(),1,'仍在本页的原计划');
     assert.notEqual(await cards.nth(index).getAttribute('data-plan'),id,'确实发生重排');
   }
   if(which.endsWith('Dialog')){
     assert.ok(await picker.evaluate(el=>el.contains(document.activeElement)),'重排不能关闭弹窗或从弹窗夺走焦点');
     await page.keyboard.press('Escape');await click(role(page,'dialog','提示'),'取消');
     await picker.waitFor({state:'detached'});
     assert.equal(await host.locator('.rec-saved').count(),0);
   }
   const add=btn(same,'加入志愿表');
   if(early){
     await atTop();
     if(which!=='HistoryEarlyReverse')assert.ok(held24>0&&await same.locator('.rec-fetch').filter({hasText:'2024'}).count());
     if(earlyDisplaced)assert.equal(await host.locator('[data-plan="univ-4153010673-2026-18-37"]').count(),0);
     if(which==='HistoryEarlyHome'){
       await page.keyboard.press('Tab');
       await verify(add);
     }
     release24();
     await page.waitForFunction(()=>!document.querySelector('article.rec-card .rec-fetch'));
     if(which==='HistoryEarlyHome')await verify(add);
     else await atTop();
   }else if(historyCase){
     const history=role(page,'dialog','历年录取');
     assert.ok(await history.evaluate(el=>el.contains(document.activeElement)));
     // Native dialog.close() drops the open attribute before delivering the queued close event.
     // Check the first microtask with the list interactive, then check it again after late responses.
     await history.evaluate((dialog,{id,displaced})=>{
       const observer=new MutationObserver(()=>{
         if(dialog.open)return;
         observer.disconnect();
         const orig=document.querySelector('article.rec-card[data-plan="'+id+'"]');
         const target=displaced?document.querySelector('.ad-recommend .rec-total'):
           Array.from(orig.querySelectorAll('.rec-major button')).find(b=>b.innerText==='历年录取');
         const b=target.getBoundingClientRect(),x=b.left+b.width/2;
         window.historyReturn={focus:document.activeElement===target,
           hits:[b.top+3,b.top+b.height/2,b.bottom-3].map(y=>target.contains(document.elementFromPoint(x,y)))};
       });
       observer.observe(dialog,{attributes:true,attributeFilter:['open']});
     },{id,displaced});
     if(which==='HistoryEscape'||continued)await page.keyboard.press('Escape');
     else await click(history,'关闭');
     await history.waitFor({state:'detached'});
     const immediate=await page.evaluate(()=>window.historyReturn);
     if(secondYear){
       const target=btn(same,'历年录取');
       assert.ok(held24>0&&await same.locator('.rec-fetch').filter({hasText:'2024'}).count(),'2024 记录仍未返回');
       let current=target;
       if(continued){
         const prev=which==='HistoryPrevious';
         await page.keyboard.press(prev?'Shift+Tab':'Tab');
         if(prev){
           await verify(same.locator('details summary'));
           await page.keyboard.press('Shift+Tab');
           current=btn(host.locator('article.rec-card[data-plan="hn26-near-guet-0-r10"]'),'加入志愿表');
         }else{
           await verify(add);
           current=add;
           if(which==='HistoryReturn'){await page.keyboard.press('Shift+Tab');current=target}
           if(which==='HistoryCross'){
             await page.keyboard.press('Tab');
             await verify(host.locator('article.rec-card[data-plan="univ-4153010673-2026-18-38"] details summary'));
             await page.keyboard.press('Shift+Tab');
           }
         }
         await verify(current);
         if(which==='HistoryNextScroll'){
           await page.keyboard.press('Home');await page.waitForFunction(()=>scrollY===0);
         }else if(which==='HistoryToPicker'){
           await page.keyboard.press('Enter');await picker.waitFor();
           await btn(picker,'专业1').waitFor();
         }
       }
       if(which==='HistoryAway')await field.focus();
       if(which==='HistoryScroll'){
         await page.keyboard.press('Home');
         await page.waitForFunction(()=>scrollY===0);
       }
       release24();
       await page.waitForFunction(()=>!document.querySelector('article.rec-card .rec-fetch'));
       if(which==='HistoryAway')assert.ok(await focused(field),'不要从搜索框夺走焦点');
       else if(which==='HistoryScroll')assert.ok(await target.evaluate(el=>el.getBoundingClientRect().top>innerHeight),'尊重主动滚动');
       else if(which==='HistoryNextScroll')await atTop();
       else if(which==='HistoryToPicker'){
         assert.ok(await picker.evaluate(el=>el.contains(document.activeElement)),'不得从专业弹窗夺焦');
         await page.keyboard.press('Escape');await click(role(page,'dialog','提示'),'取消');
         await picker.waitFor({state:'detached'});await verify(add);
       }else await verify(current);
     }
     assert.deepEqual(immediate,{focus:true,hits:[true,true,true]},'历年录取关闭时应立即定位原计划或列表计数 '+which);
   }
   await shot('done');
   if(continued)assert.equal(await host.locator('.rec-saved').count(),0,'只移动键盘或取消预选不得保存');
   else if(displaced)await verify(total);
   else if(which==='Source'){
     await verify(same.locator('details[open] summary'));
   }else if(which==='Heading'){
     await verify(same.locator('h3'));
     await page.keyboard.press('Tab');
     assert.ok(await same.evaluate(el=>el.contains(document.activeElement)),'下一项还在该专业');
   }else if(which==='More')await verify(more);
   else if(which==='HistoryAway')assert.ok(await focused(field));
   else if(which==='HistoryScroll')assert.equal(await page.evaluate(()=>scrollY),0);
   else if(historyCase)await verify(btn(same,'历年录取'));
   else if(which==='Other')assert.ok(await focused(host.locator('[data-band="稳"]')));
   else if(which==='Search')assert.ok(await focused(field));
   else await verify(same.locator('.rf-add'));
 }finally{release24();release()}
}
function keyboardChecks(page){
   const blocked=[];
   const checkKey=async direction=>{
     const state=await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>{
       const el=document.activeElement,r=el.getBoundingClientRect();
       const hit=[r.top+3,r.bottom-3].every(y=>el.contains(document.elementFromPoint(r.left+r.width/2,y)));
       resolve({id:el.dataset.band||el.getAttribute('aria-label')||el.className||el.tagName,
         top:Math.round(r.top),bottom:Math.round(r.bottom),ok:r.height>8&&r.width>0&&hit});
     })));
     if(!state.ok)blocked.push([direction,state.id,state.top,state.bottom]);
   };
   return {blocked,checkKey};
}
async function retryPriority({page,host,visit,mode,cards,shot,field},leave){
   const {blocked,checkKey}=keyboardChecks(page);
   await visit();
   let release,again,tries=0;
   const retryGate=new Promise(resolve=>{again=resolve});
   const gate=new Promise(resolve=>{release=resolve});
   await page.route('**/province-43-admission-2025-01.json*',async route=>{
     tries++;
     if(tries===1){
       await gate;
       return route.abort('failed');
     }
     await retryGate;return route.fallback();
   });
   try{
     await mode('专业');
     await select(host,'排序').selectOption('优先去年同位次可录取');
     const status=host.locator('.rf-rank-status');
     await host.locator('.rf-rank-status[data-state="loading"]').waitFor();
     const initial=await cards.evaluateAll(nodes=>nodes.map(el=>el.dataset.plan));
     assert.equal(initial.length,6);
     release();
     const retry=btn(status,'重新读取');
     await retry.waitFor();await has(status,/暂不可用.*保留原顺序/);
     assert.deepEqual(await cards.evaluateAll(nodes=>nodes.map(el=>el.dataset.plan)),initial);
     await shot('error');
     await retry.focus();await page.keyboard.press('Enter');
     await host.locator('.rf-rank-status[data-state="loading"]').waitFor();
     const stable=host.locator('[data-band="稳"]');
     if(leave==='band'){
       for(let i=0;i<24;i++){
         await page.keyboard.press('Shift+Tab');
         await checkKey('back');
         if(await stable.evaluate(e=>e===document.activeElement))break;
       }
       assert.ok(await stable.evaluate(e=>e===document.activeElement),'反向 Tab 回到稳妥');
       await shot('back');
     }else if(leave)await field.focus();
     again();
     await host.locator('.rf-rank-status[data-state="done"]').waitFor();
     await has(cards.first(),/上年位次/);
     assert.equal(tries,2,'失败后只重试一次并共用相同读取');
     assert.equal(await retry.count(),0);
     assert.equal(await host.getByRole('button',{name:'2025 年重试'}).count(),0);
     await shot('recovered');
     if(leave==='band'){
       assert.ok(await stable.evaluate(el=>el===document.activeElement),'资料返回时仍可继续用稳妥按钮');
       await checkKey('settled');
       for(let i=0;i<26;i++){
         await page.keyboard.press('Tab');await checkKey('forward');
         if(await cards.first().evaluate(el=>el.contains(document.activeElement)))break;
       }
       assert.ok(await cards.first().evaluate(el=>el.contains(document.activeElement)),'正向 Tab 可进入第一条计划');
       assert.deepEqual(blocked,[],'连续键盘焦点不可被固定导航遮挡 '+JSON.stringify(blocked));
     }else if(leave)assert.ok(await field.evaluate(el=>el===document.activeElement),'等待重试期间进入搜索框，恢复后不夺焦点');
     else{
       assert.ok(await status.evaluate(e=>e===document.activeElement),'键盘重试后焦点应留在排序结果提示');
       assert.ok(await status.evaluate(el=>{
         const r=el.getBoundingClientRect();
         return [r.top+3,r.bottom-3].every(y=>el.contains(document.elementFromPoint(r.left+r.width/2,y)));
       }),'状态文字可见');
       await page.keyboard.press('Tab');
       assert.ok(await host.evaluate(el=>el.contains(document.activeElement)),'继续浏览结果');
     }
   }finally{release();again()}
}
// Do not call locator.click() before measuring the receipt. It can scroll a covered button into view.
async function savedHit(page,host,shot,label,open=true){
 const action=btn(host,'查看志愿表');
 await action.waitFor();
 const actual=await action.evaluate(async el=>{
   await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())));
   const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
   const at=level=>el.contains(document.elementFromPoint(x,level));
   const box=el.closest('.rec-saved').getBoundingClientRect();
   return {x,y,top:r.top,bottom:r.bottom,screen:innerHeight,
     full:box.top>=0&&box.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth,
     hit:[at(r.top+2),at(y),at(r.bottom-2)]};
 });
 await shot('ready-'+label);
 assert.ok(actual.full&&actual.hit.every(Boolean),'保存回执按钮上中下沿无需预滚即可点击 '+JSON.stringify(actual));
 if(!open)return;
 if(await page.evaluate(()=>navigator.maxTouchPoints>0))await page.touchscreen.tap(actual.x,actual.y);
 else await page.mouse.click(actual.x,actual.y);
 await page.waitForURL('**/#admissions/plans?view=sheet');
 await page.locator('.vs-summary').waitFor();
}
async function savedHistory({page,host,field,visit,mode,find,shot,picker},intent){
 const keyboard=intent.startsWith('tab');
 const activate=async(owner,name)=>{
   if(!keyboard)return click(owner,name);
   await btn(owner,name).focus();await page.keyboard.press('Enter');
 };
 await visit();await mode('专业');await field.fill('法学');
 if(intent==='tabOrderLeave'){
   await select(host,'排序').selectOption('优先去年同位次可录取');
   await host.locator('.rf-rank-status[data-state="done"]').waitFor();
 }
 await activate(host,'显示更多');
 const card=find('武汉大学','107').filter({hasText:'专业计划'});
 await activate(card,'加入志愿表');await picker.waitFor();
 // Delay only the two actual prior-year packets for the next render. The current plan and score are real assets.
 await page.evaluate(()=>{
   const api=GaojiuAdmissionsFacts,read=api.recommendationData;
   const held=new Map();window.heldYears=[];
   window.showYear=year=>held.get(year)();
   api.recommendationData=async(...args)=>{
     const [province,year,types]=args;
     const data=await read(...args);
     if(province==='湖南'&&['2024','2025'].includes(year)&&types?.includes('admission')&&!held.has(year)){
       await new Promise(resolve=>{held.set(year,resolve);window.heldYears.push(year)});
     }
     return data;
   };
 });
 await activate(picker,'保存志愿');await picker.waitFor({state:'detached'});
 await btn(card,'已加入').waitFor();
 await page.waitForFunction(()=>window.heldYears.length===2);
 await savedHit(page,card,shot,'held',false);
 if(intent==='focus'){await field.focus();await field.press('End')}
 const receipt=btn(card,'查看志愿表');
 const isFocused=locator=>locator.evaluate(el=>document.activeElement===el);
 if(keyboard){
   await page.keyboard.press('Tab');
   assert.ok(await isFocused(receipt),'保存后 Tab 直接定位到查看志愿表');
   if(intent==='tabReturn'||intent==='tabAway'){
     await page.keyboard.press('Shift+Tab');
     assert.ok(await isFocused(btn(card,'历年录取')),'回到同一专业的历年录取');
     if(intent==='tabReturn'){
       await page.keyboard.press('Tab');assert.ok(await isFocused(receipt));
     }else await page.keyboard.press('Home');
   }
 }
 if(intent==='tabOrderLeave'){
   await page.keyboard.press('Home');
   await page.waitForFunction(()=>scrollY===0);
   assert.equal(await host.locator('.rf-rank-status[data-state="loading"]').count(),1);
 }
 if(intent==='scroll'||intent==='tabAway'){
   if(intent==='scroll'){
     await page.mouse.move(100,200);
     await page.mouse.wheel(0,-1300);
   }
   await page.waitForFunction(()=>document.querySelector('.rec-saved').getBoundingClientRect().top>innerHeight);
 }
 const order=[['2024','1958'],['2025','2614']];
 if(intent==='tab'||intent==='tabOrderLeave')order.reverse();
 for(const [year,line] of order){
   await page.evaluate(y=>window.showYear(y),year);
   await card.locator('.rec-major .rec-year').filter({hasText:line}).waitFor();
   if(intent==='tabOrderLeave'){
     if(year==='2025')await host.locator('.rf-rank-status[data-state="done"]').waitFor();
     assert.equal(await page.evaluate(()=>scrollY),0,'回执已离开，重排不应滚回去 '+year);
   }
   if(intent==='tab'||intent==='tabReturn'){
     await savedHit(page,card,shot,'tab-'+year,false);
     assert.ok(await isFocused(receipt),'历史返回时保持回执焦点');
   }else if(intent==='stay')await savedHit(page,card,shot,'year-'+year,year==='2025');
   else{
     const view=await field.evaluate(async el=>{
       await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())));
       const r=el.getBoundingClientRect();
       return {focus:el===document.activeElement,inView:r.top>=0&&r.bottom<=innerHeight,
         away:document.querySelector('.rec-saved').getBoundingClientRect().top>innerHeight};
     });
     if(intent==='focus')assert.ok(view.focus&&view.inView,'移动到搜索后保持焦点 '+JSON.stringify(view));
     assert.ok(view.away,'主动离开回执后历史加载不能拉回页面 '+JSON.stringify(view));
   }
 }
 if(intent==='tab'||intent==='tabReturn'){
   await page.keyboard.press('Enter');
   await page.waitForURL('**/#admissions/plans?view=sheet');
 }
 if(['stay','tab','tabReturn'].includes(intent))await has(page.locator('.vs-sheet'),/武汉大学.*107/);
}
const cases={
 ...require('./score-help.cjs'),
 ...retries,
 async savedTable({page,host,field,visit,mode,find,picker,shot}){
  // Match the retained grid view in OfflineJourneyTest. Native CSV export runs only on Android.
  await visit();await field.fill('武汉大学');
  const group=find('武汉大学','213');
  await group.locator('.rec-expand').click();await picker.waitFor();
  await click(picker,'加入志愿表');await click(picker,'保存志愿');
  await btn(group,'志愿1·已选1').waitFor();
  const nav=page.locator('.vs-nav'),sheet=page.locator('.vs-sheet');
  await click(nav,'志愿表(1)');await sheet.waitFor();
  await role(sheet,'radio','表格模式').check();
  await sheet.locator('.vs-main tbody').filter({hasText:'078'}).waitFor();
  await click(nav,'模拟填报');await field.waitFor();
  await click(host,'重置');await mode('专业');await field.fill('法学');
  await click(host,'显示更多');
  const law=find('武汉大学','107').filter({hasText:'专业计划'});
  assert.equal(await law.getAttribute('data-plan'),'whu-whu-plan-18-2026-da39a3-15');
  await click(law,'加入志愿表');await picker.waitFor();
  const chosen=picker.locator('.md-card').filter({has:btn(page,'专业1')});
  await has(chosen,/法学/);assert.equal(await chosen.locator('.md-add').getAttribute('aria-pressed'),'true');
  await click(picker,'保存志愿');await picker.waitFor({state:'detached'});
  await btn(law,'已加入').waitFor();
  await law.locator('.rec-year').filter({hasText:'1958'}).waitFor();
  await law.locator('.rec-year').filter({hasText:'2614'}).waitFor();
  await savedHit(page,law,shot,'after-export');
  await shot('return-mode');
  const row=sheet.locator('.vs-main .vs-row[data-index="2"]');
  assert.ok(await role(sheet,'radio','表格模式').isChecked(),'回到保存前使用的表格模式');
  const detail=await sheet.locator('.vs-main tbody').evaluateAll(groups=>groups.map(g=>
    [g.rows.length,...[0,1,2,4,5].map(i=>g.rows[0].cells[i].textContent)]));
  assert.deepEqual(detail,[
   [6,'01','4201','武汉大学中外合作 [213组]','078','药学(中外合作办学)'],
   [6,'02','4201','武汉大学 [107组]','034','法学']
  ]);
  await role(sheet,'radio','精简模式').check();
  await row.waitFor();assert.equal(await row.count(),1);
  await has(row,/武汉大学 \[107组\]/);
 },

 savedTab:env=>savedHistory(env,'tab'),
 savedTabOrderLeave:env=>savedHistory(env,'tabOrderLeave'),
 savedReturn:env=>savedHistory(env,'tabReturn'),
 savedLeave:env=>savedHistory(env,'tabAway'),
 savedLate:env=>savedHistory(env,'stay'),
 savedFocus:env=>savedHistory(env,'focus'),
 savedScroll:env=>savedHistory(env,'scroll'),
 // Observe a row for a school outside the requested set. Its fields may be indexed once,
 // but a new scan for every candidate would make the sort depend on the full province file per plan.
 async historyIndex({page,host,visit,mode,cards,total,shot}){
   await visit();
   await page.evaluate(()=>{
     const api=GaojiuAdmissionsFacts,load=api.recommendationData;
     window.lookupProbe={calls:0,reads:0};
     api.recommendationData=async(...args)=>{
       const result=await load(...args);
       if(args[1]!=='2025')return result;
       window.lookupProbe.calls++;
       const marker={year:2025,province:'湖南',category:'物理类',level:'major',
         schoolName:'隔离测试校',majorName:'仅计数',get type(){window.lookupProbe.reads++;return 'admission'}};
       return {...result,records:[...result.records,marker]};
     };
   });
   await mode('专业');
   await select(host,'排序').selectOption('优先去年同位次可录取');
   await host.locator('.rf-rank-status[data-state="done"]').waitFor();
   assert.ok(Number((await total.innerText()).match(/(\d+) 条计划/)[1])>100,'实际大列表');
   await has(cards.first(),/上年位次.*本人位次达到上年参考线/);
   const scan=await page.evaluate(()=>window.lookupProbe);
   assert.equal(scan.calls,1,'同一版本同年一次请求');
   assert.ok(scan.reads>0&&scan.reads<10,'同一分片的无关行不应随专业数反复扫描 '+JSON.stringify(scan));
   await shot('ranked');
 },
 rankRetry:env=>retryPriority(env,false),
 rankRetryAway:env=>retryPriority(env,true),
 rankBack:env=>retryPriority(env,'band'),
 async searchBack({page,visit,host,field,cards,shot,total}){
   const {blocked,checkKey}=keyboardChecks(page);
   await visit();
   for(const [value,n] of [['武汉大学 213',1],['检索无对应院校',0]]){
     await field.fill(value);await field.press('Enter');
     assert.ok(await total.evaluate(el=>el===document.activeElement));
     assert.equal(await cards.count(),n);
     const visited=new Set();
     for(let i=0;i<24;i++){
       await page.keyboard.press('Shift+Tab');
       await checkKey('search-back-'+n);
       const step=await host.evaluate(root=>{
         const el=document.activeElement,list=[...root.querySelectorAll('.rf-main :is(button,input,select)')];
         return {index:list.indexOf(el),band:el.dataset.band};
       });
       if(step.index>=0)visited.add(step.index);
       if(!i)await shot('reset-'+n);
       if(step.band==='冲')break;
     }
     assert.equal(visited.size,11,'11 个搜索及筛选控件均按 Shift+Tab 经过');
     assert.ok(await host.locator('[data-band="冲"]').evaluate(el=>el===document.activeElement));
     for(let i=0;i<18;i++){
       await page.keyboard.press('Tab');await checkKey('search-forward-'+n);
       if(await host.locator('.rf-clear').evaluate(el=>el===document.activeElement))break;
     }
     assert.ok(await host.locator('.rf-clear').evaluate(el=>el===document.activeElement));
   }
   assert.deepEqual(blocked,[],'搜索后所有反向与正向焦点均可操作 '+JSON.stringify(blocked));
 },
 ...Object.fromEntries(['Heading','Source','Add','Dialog','History',...continuedHistory,'HistoryEscape','HistoryLate','HistoryAway','HistoryScroll','DisplacedHistory','Displaced','Other','More','DisplacedDialog','Search']
   .map(which=>['late'+which,env=>delayedRanking(env,which)])),
 async restriction({host,field,visit,mode,open,accept,cards,shot}){
  await visit();await mode('专业');await select(host,'搜索范围').selectOption('院校');
  await field.fill('武汉大学 213');
  for(const key of ['不看色弱','不看色盲']){
   assert.equal(await cards.count(),1);
   await has(cards,/色弱、色盲不录/);const p=await open('类型');await tick(p,key);await accept(p);
   assert.equal(await cards.count(),0,key+' 不得保留明确不录的药学');await click(host,'移除 '+key);
  }
  const p=await open('类型');await tick(p,'不看语种要求');await accept(p);
  assert.equal(await cards.count(),1,'入学后第一外语不是报考语种限制');await shot('preserved');
 },
 async teacher({host,visit,field,mode,open,accept,cards,shot}){
  await visit({province:'湖北',rank:''});await mode('专业');await select(host,'搜索范围').selectOption('院校');
  await field.fill('广西民族大学');
  const parent=await open('类型');await tick(parent,'师范');await accept(parent);
  const target='invschool-aca64bdd1bf6dbe2-11';
  assert.equal(await host.locator('[data-plan="'+target+'"]').count(),1,'招考方向师范类');
  for(const c of await cards.allInnerTexts())assert.match(c,/数学与应用数学|师范/);await shot('matched');
  const p=await open('类型');await click(p,'清空已选');await tick(p,'不看师范');await accept(p);
  if(await btn(host,'显示更多').count())await click(host,'显示更多');
  assert.equal(await btn(host,'显示更多').count(),0);assert.equal(await host.locator('[data-plan="'+target+'"]').count(),0);
 },
 async language({host,visit,mode,field,open,accept,cards,shot}){
  await visit({province:'湖北',rank:'',subjects:['历史','化学','生物']});
  await mode('专业');await select(host,'搜索范围').selectOption('院校');await field.fill('宜春学院');
  const target=host.locator('[data-plan="invschool-421c0f395b8a5b9c-2"]');
  const expand=async()=>{for(let i=0;i<8&&await btn(host,'显示更多').count();i++)await click(host,'显示更多');assert.equal(await btn(host,'显示更多').count(),0)};
  await expand();assert.equal(await target.count(),1);await has(target,/法语/);
  const p=await open('类型');await tick(p,'不看语种要求');await accept(p);await expand();
  assert.equal(await target.count(),0,'法语有英语语种要求');assert.ok(await cards.count());await shot('excluded');
 },
 async chips({page,host,visit,open,accept,total,shot}){
  await visit();
  const p=await open('专业');await tick(p,'法学');await role(p,'tab','具体专业').click();
  await p.getByRole('searchbox').fill('法学');await tick(p,'法学');await accept(p);
  const list=host.locator('.rf-remove');assert.equal(await list.count(),2);
  const text=await list.allInnerTexts();assert.deepEqual(text,['学科门类 法学','具体专业 法学']);
  // 湘南学院新增法学和社会工作，只有法学符合具体专业筛选。
  await has(total,/共 8 所院校 · 1 个专业 · 8 条计划/);await shot('distinct');await click(host,'移除 具体专业 法学');
  await has(total,/· 20 条计划/);assert.equal(await list.count(),1);
  await click(host,'重置');await select(host,'排序').selectOption('招生人数从高到低');
  const visible=host.locator('.rf-rank-status');await has(visible,/整组招生人数从高到低/);
  assert.ok(await visible.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1));
  await select(host,'排序').selectOption('招生人数从低到高');await has(visible,/整组招生人数从低到高/);
  const sort=select(host,'排序');
  const fits=()=>sort.evaluate(field=>{
   const style=getComputedStyle(field),canvas=document.createElement('canvas').getContext('2d');
   canvas.font=[style.fontWeight,style.fontSize,style.fontFamily].join(' ');
   const pixels=canvas.measureText(field.selectedOptions[0].text).width+parseFloat(style.paddingLeft)+parseFloat(style.paddingRight)+22;
   return {text:field.selectedOptions[0].text,pixels,actual:field.clientWidth};
  });
  const measure=await fits();assert.ok(measure.pixels<=measure.actual,'排序需要完整可见 '+JSON.stringify(measure));
  await sort.scrollIntoViewIfNeeded();await shot('selected-control');
  await visible.scrollIntoViewIfNeeded();await shot('sort-order');
 },
 async savedOrder({page,host,visit,mode,field,picker,cards,shot}){
  await visit();await mode('专业');await select(host,'搜索范围').selectOption('院校');await field.fill('武汉大学 213');
  await select(host,'排序').selectOption('优先去年同位次可录取');
  const loaded=host.locator('.rf-rank-status[data-state="done"]');await loaded.waitFor();
  await click(cards,'加入志愿表');await picker.waitFor();await click(picker,'保存志愿');
  await picker.waitFor({state:'detached'});await loaded.waitFor();
  assert.equal(await host.locator('.rec-saved').count(),1,'历史缓存返回不得抹掉反馈');
  await has(cards,/已加入/);await shot('after-ranking');await savedHit(page,host,shot,'after-ranking');
  await page.locator('.vs-summary').waitFor();await has(page.locator('.vs-sheet'),/武汉大学.*213/);
 },
 async pinpoint({picker,q,find,visit,shot}){
  await visit();const open=async(input,g)=>{
    await q(input);await find('武汉大学',g).locator('.rec-expand').click();await picker.waitFor();
    return picker.locator('.md-tab').evaluateAll(list=>list.map(x=>x.dataset.group));
  };
  assert.deepEqual(await open('武汉大学 107','107'),['107']);await shot('targeted');await click(picker,'关闭');
  assert.deepEqual(await open('4201 第213组','213'),['213']);await click(picker,'关闭');
  const tabs=await open('武汉大学','107');
  assert.ok(tabs.includes('213')&&tabs.includes('107')&&tabs.includes('317')&&tabs.includes('318'),tabs.join(' '));await shot('all');
 },
 async previous({host,mode,q,visit,cards,shot}){
  await visit();await mode('专业');const order=select(host,'排序');
  await order.selectOption('优先去年同位次可录取');await host.locator('.rf-rank-status[data-state="done"]').waitFor();
  for(const [name,id,rank,higher] of [['人工智能','cnu-2026-3d49500391-43-10',15860,false],['建筑学','invschool-4a3bbb627fc4f03c-20',110693,true]]){
    await q(name);const row=host.locator('.rec-card[data-plan="'+id+'"]');
    for(let k=0;k<16&&!await row.count()&&await btn(host,'显示更多').count();k++)await click(host,'显示更多');
    assert.equal(await row.count(),1);await row.locator('.score-year[data-year="2025"]').filter({hasText:'掌上高考'}).waitFor();
    await has(row,new RegExp('上年位次 '+rank+' 名 · 本人位次'+(higher?'达到':'低于')+'上年参考线'));
    const ranks=(await cards.allInnerTexts()).map(t=>t.includes('本人位次达到')?0:t.includes('本人位次低于')?1:2);
    assert.deepEqual(ranks,[...ranks].sort());await row.scrollIntoViewIfNeeded();await shot('verified-'+rank);
  }
  await q('化学类');const changed=host.locator('article[data-plan="univ-4114010108-2026-18-11"]');
  for(let k=0;k<16&&!await changed.count()&&await btn(host,'显示更多').count();k++)await click(host,'显示更多');
  await changed.locator('.score-year[data-year="2025"]').filter({hasText:'东山校区'}).waitFor();
  await has(changed,/上年位次待核/);
  await mode('院校');
  assert.match(await order.locator('option[value="招生人数从高到低"]').innerText(),/整组/);
  await mode('专业');
  assert.match(await order.locator('option[value="招生人数从高到低"]').innerText(),/专业/);
 },
 async scope({page,visit,q,host,mode,field,total,cards,shot,ready}){
  await visit();await q('武汉大学 213');assert.equal(await cards.count(),1);
  await mode('专业');assert.equal(await field.inputValue(),'武汉大学 213','切换结果展示保留生效中的院校约束');
  assert.equal(await select(host,'搜索范围').inputValue(),'院校');await has(total,/1 条计划/);
  await has(cards.first(),/药学/);await shot('kept-school');
  await select(host,'搜索范围').selectOption('专业');await q('计算机科学与技术');
  const before=await total.innerText();await mode('院校');
  assert.equal(await field.inputValue(),'计算机科学与技术');assert.equal(await select(host,'搜索范围').inputValue(),'专业');
  assert.equal((await total.innerText()).split('，')[0],before.split('，')[0]);
  await page.reload({waitUntil:'domcontentloaded'});await ready();
  assert.equal(await field.inputValue(),'计算机科学与技术');
  await select(host,'搜索范围').selectOption('院校');assert.equal(await field.inputValue(),'武汉大学 213');assert.equal(await cards.count(),1);
 },
 async labels({page,visit,q,host,find,picker,shot}){
  await visit();await q('广西大学 109');const guangxi=find('广西大学','109');await guangxi.locator('.rec-expand').click();
  const cs=picker.locator('.md-card').filter({has:page.locator('.md-name').filter({hasText:'计算机科学与技术'})});
  await cs.waitFor();await has(cs.locator('.md-major-tier'),/^专业 冲$/);
  await has(cs.locator('.md-band'),/^组线 稳$/);await shot('tiers');
  await click(picker,'关闭');await q('武汉大学 107');await find('武汉大学','107').locator('.rec-expand').click();
  const law=picker.locator('.md-card').filter({has:page.locator('.md-name').filter({hasText:'法学'})});
  await has(law.locator('.md-major-tier'),/^专业待核$/);await has(law.locator('.md-band'),/^组线 高风险$/);
  await shot('pending');
 },
 async employment({host,mode,visit,open,accept,q,total,cards,shot}){
  await visit();await mode('专业');await q('计算机科学与技术');const plans=async()=>{
   for(let k=0;k<12&&await btn(host,'显示更多').count();k++)await click(host,'显示更多');
   assert.equal(await btn(host,'显示更多').count(),0);
   return cards.evaluateAll(es=>es.map(e=>e.dataset.plan).sort());
  };
  const found=await plans(),broad=['scut-hn-26-023','scut-hn-26-024','scut-hn-26-047'];
  // 2026 湖南物理普通计划，绥化学院 3 人、哈理工 2 人、黑龙江科技大学 3 人。
  // 大连工业大学艺术与信息工程学院 2 人、湘南学院 71 人、广西民族大学 3 人。
  const added=['univ-4123010236-2026-18-8','univ-4123010214-2026-18-10','univ-4123010219-2026-18-20',
    'invschool-a93fcf715f091ab6-8','invschool-eab2e28847fa3bca-26','invschool-4a3bbb627fc4f03c-14'];
  assert.equal(found.length,53);
  assert.equal(new Set(found).size,53);
  for(const id of [...broad,...added])assert.ok(found.includes(id),id);
  assert.ok(!found.includes('univ-4123010214-2026-18-26'),'不混入哈理工 S5 双学士项目');
  const p=await open('就业');await role(p,'tab','职业库').click();await p.getByRole('searchbox').fill('软件');
  await tick(p,'软件开发');await role(p,'tab','行业方向').click();await tick(p,'软件和信息技术服务业');await shot('occupations');await accept(p);
  await has(total,/50 条计划/);assert.deepEqual(await plans(),found.filter(id=>!broad.includes(id)));
  await q('临床医学');assert.equal(await cards.count(),0);
  const panel=await open('就业');await click(panel,'清空已选');await accept(panel);assert.ok(await cards.count());
 },
 async intent({page,host,visit,open,accept,total,q,shot,cards}){
  await visit();let p=await open('意向','填报意向');await tick(p,'长沙市');await accept(p);
  const old=await total.innerText();assert.match(old,/共 [1-9]\d* 所院校/);
  p=await open('院校');await tick(p,'湖南');await accept(p);
  assert.equal(await total.innerText(),old);for(const meta of await cards.locator('.rec-meta').allInnerTexts())assert.match(meta,/长沙市/);
  p=await open('院校');await click(p,'清空已选');await tick(p,'湖北');await accept(p);
  await has(total,/未匹配/);assert.equal(await cards.count(),0);await shot('incompatible');
  await click(host,'移除 意向城市 长沙市');await q('武汉大学 107');assert.equal(await cards.count(),1);
  p=await open('意向','填报意向');await role(p,'tab','意向专业').click();await p.getByRole('searchbox').fill('法学');await tick(p,'法学');await accept(p);
  p=await open('专业');await tick(p,'法学');await accept(p);await has(total,/1 条计划/);await shot('aligned');
  await cards.locator('.rec-expand').click();const box=role(page,'dialog','可填专业');
  await box.waitFor();assert.deepEqual(await box.locator('.md-name').allTextContents(),['法学']);
  assert.equal(await box.locator('.md-tab').count(),1,'弹窗遵守筛选');await click(box,'关闭');
  await click(host,'重置');assert.ok((await cards.count())>1);
 },
 async tuition({page,host,visit,open,accept,mode,cards,q,total,shot}){
  await visit();await mode('专业');await q('药学');let p=await open('类型');
  await tick(p,'中外合作办学');await tick(p,'化学');await accept(p);await has(total,/[1-9]\d* 条计划/);
  const n=await total.innerText();p=await open('类型');await tick(p,'不看中外合作');await accept(p);await has(total,/未匹配/);
  await click(host,'移除 不看中外合作');assert.equal(await total.innerText(),n);
  p=await open('类型');await click(p,'清空已选');
  await p.getByLabel('最低学费',{exact:true}).fill('9000');await p.getByLabel('最高学费',{exact:true}).fill('5000');
  await click(p,'确定');await has(p.getByRole('alert'),/最低学费/);await shot('validation');
  await p.getByLabel('最低学费',{exact:true}).fill('0');await accept(p);await q('');
  assert.ok(await cards.count());for(const text of await cards.allInnerTexts()){
   const fee=text.match(/学费\/学制\s*(\d+)/);assert.ok(fee&&Number(fee[1])<=5000);
  }
  await page.reload();await host.locator('[data-rec-search]').waitFor();p=await open('类型');
  assert.equal(await p.getByLabel('最高学费',{exact:true}).inputValue(),'5000');await click(p,'清空已选');await accept(p);
  assert.equal(await host.locator('.rf-remove').count(),0);
 },
 async order({host,mode,visit,cards,shot,field,page,ready}){
  await visit();const sort=select(host,'排序');
  for(const v of ['院校','专业']){
   await mode(v);
   for(const [sortName,dir] of [['招生人数从低到高',1],['招生人数从高到低',-1]]){
    await sort.selectOption(sortName);await click(host,'显示更多');
    const texts=await cards.allInnerTexts();
    const nums=texts.map(t=>Number(t.match(v==='院校'?/(?:年招生|匹配计划合计)\s*(\d+)\s*人/:/专业计划\s*(\d+)\s*人/)?.[1]));
    assert.ok(nums.length>=10&&nums.every(x=>x>0));assert.deepEqual(nums,[...nums].sort((a,b)=>dir*(a-b)));
   }
  }
  await field.fill('计算机');await sort.selectOption('优先去年同位次可录取');
  await host.locator('.rf-rank-status[data-state="done"]').waitFor();await has(cards.first(),/上年位次/);await shot('rank');
  await mode('院校');await click(host,'重置');await field.fill('武汉大学');await page.evaluate(()=>{const k='gaojiu:admissions-profile:1';localStorage.setItem(k,JSON.stringify({...JSON.parse(localStorage.getItem(k)),score:'610',rank:''}))});
  await page.reload({waitUntil:'domcontentloaded'});await ready();assert.equal(await field.inputValue(),'','分数变更后未带入旧查询');
 },
 async choose({page,host,visit,mode,field,find,picker,shot,ready}){
  await visit();await mode('专业');
  const key='gaojiu:admissions-plans:1';
  const book=()=>page.evaluate(k=>JSON.parse(GaojiuChoices.getItem(k)),key);
  const entries=async()=>{const s=await book();return s?Object.values(s.plans[s.activeId].entries).filter(Boolean).sort((a,b)=>a.order-b.order):[]};
  for(const [i,query] of ['法学','大数据管理与应用'].entries()){
   const original=await book();await field.fill(query);
   const card=find('武汉大学','107').filter({hasText:'专业计划'});
   if(!i){assert.equal(await card.count(),0,'首屏之外的计划');await click(host,'显示更多')}
   assert.equal(await card.count(),1,'武汉大学 107 组目标唯一');await click(card,'加入志愿表');await picker.waitFor();
   assert.deepEqual(await book(),original,'点击加入只预选不入库');
   const selected=btn(picker,'专业'+(i+1));assert.equal(await selected.count(),1);
   await shot('selected-'+i);await click(picker,'关闭');await click(role(page,'dialog','提示'),'取消');await picker.waitFor({state:'detached'});
   assert.deepEqual(await book(),original,'放弃未提交草稿不得改表');
   await click(card,'加入志愿表');await picker.waitFor();await click(picker,'保存志愿');await ready();await btn(card,'已加入').waitFor();
   assert.equal(await field.inputValue(),query);
   assert.deepEqual((await entries()).map(e=>e.planMajor),['法学','大数据管理与应用'].slice(0,i+1));
   await card.locator('.rec-major .rec-fetch').first().waitFor({state:'detached'});
   await savedHit(page,card,shot,'natural-'+i);await shot('sheet-'+i);
   await has(page.locator('.vs-sheet'),/武汉大学/);await page.goBack();await ready();assert.equal(await field.inputValue(),query);
  }
  await page.reload({waitUntil:'domcontentloaded'});await ready();assert.equal(await field.inputValue(),'大数据管理与应用');assert.equal((await entries()).length,2);
 },
 async title({page,host,cards,visit,q,shot,picker}){
   await visit();
   await q('武汉大学中外合作');
   assert.ok(await cards.count()>0,'可搜到带中外合作后缀的可见校名');
   for(const heading of await cards.locator('h3').allInnerTexts())assert.match(heading,/武汉大学中外合作/);
   await q('武汉大学中外合作 [213 组]');
   assert.equal(await cards.count(),1);
   const label=await cards.locator('h3').innerText();
   assert.match(label,/武汉大学中外合作 \[213 组\]/);
   await q(label);
   assert.equal(await cards.count(),1,'含分档文字的整行复制');
   await shot('group');
   await cards.locator('.rec-expand').click();await picker.waitFor();
   await has(picker,/武汉大学中外合作/);
   await page.keyboard.press('Escape');await picker.waitFor({state:'detached'});
   await q('武汉大学中外合作 [107 组]');assert.equal(await cards.count(),0);
   await q('武汉大学 [107 组]');assert.equal(await cards.count(),1);
   await select(host,'搜索范围').selectOption('专业');
   await q('武汉大学中外合作');assert.equal(await cards.count(),0);
 },
 async titleHistory({host,cards,visit,q,page,shot}){
   await visit({province:'湖北',year:'2027',rank:'',subjects:['物理','化学','思想政治']});
   await q('武汉大学中外合作');
   assert.ok(await cards.count()>0,'湖北历史演练可按展示校名搜索');
   for(const title of await cards.locator('h3').allInnerTexts())assert.match(title,/武汉大学中外合作/);
   await cards.first().locator('.rec-expand').click();
   const box=role(page,'dialog','查看专业');await box.waitFor();
   assert.ok(await btn(box,'保存志愿').isDisabled());
   await shot('hubei-read-only');
 },
 async search({page,host,field,cards,find,visit,q,mode,ready,shot}){
  await visit();await q('4201 213');assert.equal(await find('武汉大学','213').count(),1,'院校代码加专业组');
  await q('武汉大学 213');assert.equal(await cards.count(),1);
  await q('武汉大学');await click(host,'显示更多');const n=await cards.count();assert.ok(n>6);
  await mode('院校');assert.equal(await field.inputValue(),'武汉大学');assert.equal(await cards.count(),n);
  await mode('专业');assert.equal(await field.inputValue(),'武汉大学');await select(host,'搜索范围').selectOption('专业');
  await q('大数据管理与应用');await mode('院校');assert.equal(await field.inputValue(),'大数据管理与应用');
  await select(host,'搜索范围').selectOption('院校');assert.equal(await field.inputValue(),'武汉大学');
  await select(host,'搜索范围').selectOption('专业');assert.equal(await field.inputValue(),'大数据管理与应用');
  assert.equal(await select(host,'推荐模式').inputValue(),'院校');await q('法学');
  await select(host,'搜索范围').selectOption('院校');await q('武汉大学 213');await select(host,'排序').selectOption('招生人数从高到低');
  await page.reload({waitUntil:'domcontentloaded'});await ready();assert.equal(await field.inputValue(),'武汉大学 213');
  assert.equal(await select(host,'排序').inputValue(),'招生人数从高到低');assert.equal(await cards.count(),1);
  await select(host,'搜索范围').selectOption('专业');assert.equal(await field.inputValue(),'法学');
  await click(host,'重置');assert.equal(await field.inputValue(),'');await click(host,'显示更多');await shot('restored');
 },
 async compound({page,host,field,find,cards,visit,open,accept,q,shot,ready}){
  await visit();const popup=await open('院校');await tick(popup,'长沙市');await tick(popup,'武汉市');await has(popup,/已选\s*2/);
  await shot('draft');await page.keyboard.press('Escape');await popup.waitFor({state:'detached'});
  assert.equal(await host.locator('.rf-remove').count(),0);
  let panel=await open('院校');await tick(panel,'长沙市');await tick(panel,'武汉市');
  await role(panel,'tab','院校类型').click();await tick(panel,'985');await shot('type');await accept(panel);
  assert.ok((await cards.count())>0);for(const s of await cards.locator('.rec-meta').allInnerTexts())assert.match(s,/长沙市|武汉市/);
  await q('中南大学');assert.ok(await cards.count());await q('武汉大学 107');assert.equal(await cards.count(),1);
  panel=await open('院校');await click(panel,'清空已选');await has(panel,/已选\s*0/);await click(panel,'取消');
  assert.ok(await host.locator('.rf-remove').count()>=3);await page.reload({waitUntil:'domcontentloaded'});await ready();
  assert.equal(await field.inputValue(),'武汉大学 107');assert.ok(await host.locator('.rf-remove').count()>=3);
  await click(host,'移除 武汉市');assert.equal(await cards.count(),0);await click(host,'重置');
  assert.equal(await host.locator('.rf-remove').count(),0);await q('武汉大学 107');assert.equal(await find('武汉大学','107').count(),1);
  await shot('toolbar');
 },
 async cooperative({host,visit,open,accept,mode,cards,total,q,shot}){
  await visit();await mode('专业');await q('计算机科学与技术');let p=await open('类型');await tick(p,'中外合作办学');await accept(p);
  await has(total,/[1-9]\d* 条计划/);const n=await total.innerText();p=await open('专业');await tick(p,'工学');await shot('category');await accept(p);
  assert.equal(await total.innerText(),n);p=await open('就业');await role(p,'tab','职业关键词').click();await tick(p,'计算机');await shot('keyword');await accept(p);
  assert.equal(await total.innerText(),n);for(let k=0;k<10&&await btn(host,'显示更多').count();k++)await click(host,'显示更多');assert.equal(await btn(host,'显示更多').count(),0);
  assert.ok((await cards.filter({hasText:'中南大学'}).filter({hasText:'邓迪'}).count())>0,'邓迪专业方向可检索');
  for(const c of await cards.allInnerTexts())assert.match(c,/中外合作/);
  await shot('intersection');
 },
 async tiers({host,mode,open,visit,accept,cards,total,shot}){
  await visit();await mode('专业');const p=await open('专业');
  await role(p,'tab','具体专业').click();await p.getByRole('searchbox').fill('计算机科学与技术');await tick(p,'计算机科学与技术');
  await accept(p);const n=Number((await total.innerText()).match(/(\d+) 条计划/)[1]);assert.ok(n>=26);
  await has(host.locator('[data-band="全部"]'),new RegExp('全部专业\\s*'+n+'$'));
  const counts=await host.locator('.rec-bands button:not([data-band="全部"])').allInnerTexts();
  assert.equal(counts.reduce((a,s)=>a+Number(s.match(/\d+$/)[0]),0),n);
  await host.locator('[data-band="冲"]').click();const row=cards.filter({hasText:'广西大学'});
  assert.equal(await row.count(),1,'专业 610 独立分档');await has(row,/610\s*分/);assert.equal(await row.locator('h3 [data-tier="冲"]').count(),1);
  await host.locator('[data-band="待核"]').click();assert.ok(await cards.count()>0);await shot('unknown');
 }
};
(async()=>{
 const selected=target?target.split(','):Object.keys(cases);
 assert.ok(selected.length&&selected.every(s=>Object.hasOwn(cases,s)));
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||(process.platform==='win32'?'chrome':undefined)});
 const failed=[];
 const matrix=[1280,375,320].flatMap(w=>selected.map(t=>[w,t]));
 // One actionable card at desktop width must still sort on the first response.
 for(const name of selected)if(name.startsWith('lateHistoryGroup'))matrix.push([1260,name],[1240,name]);
 for(const [width,name] of [[568,'rankWheelSuccess'],[568,'lateHistoryPickerBoth'],[568,'lateHistoryPickerProof'],[360,'lateHistorySourceSpace']]){
   if(selected.includes(name))matrix.push([width,name]);
 }
 try{
   for(const [w,t] of matrix){
     try{await run(browser,w,t,cases[t])}
     catch(e){failed.push([w,t,e.message.slice(0,180)])}
   }
 }
 finally{await browser.close()}
 assert.deepEqual(failed,[]);
})().catch(e=>{console.error(e);process.exitCode=1});
