'use strict';
const reportFailure=require('./report-admissions-failure.cjs');
// Physical input against the local web build. The schedule and expected plan are fixed before the UI is opened.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path');
const assert=require('node:assert/strict');
const profile={province:'湖南',year:'2026',batch:'本科批',examType:'普通类',track:'新高考选科',
 subjects:['物理','化学','生物'],score:'600',rank:'18876',scoreMode:'estimate'};
const origin='http://late-order.test/',output=process.env.ORDER_EVIDENCE;
const plans={
 '107':{name:'经济学类',first:2,last:0},
 '108':{name:'密码科学与技术(创新班)',first:0,last:5}
};
const btn=(host,name)=>host.getByRole('button',{name,exact:true});
function held(){
 let release;
 const wait=new Promise(resolve=>{release=resolve});
 return {wait,release,n:0};
}
async function verifySaved(page,dialog,major,shot,trace){
 await btn(dialog,'保存志愿').click();
 await btn(page.locator('.rec-saved'),'查看志愿表').click();
 await page.reload({waitUntil:'domcontentloaded'});
 const sheet=page.locator('.vs-sheet');
 await sheet.getByRole('radio',{name:'详细模式'}).check();
 const expand=btn(sheet,'已填专业1');
 if(await expand.getAttribute('aria-expanded')!=='true')await expand.click();
 const details=sheet.locator('.vs-major-info');
 await details.first().waitFor();
 trace.push({saved:await details.allInnerTexts()});
 await shot('saved');
 assert.equal(await details.count(),1);
 assert.equal((await details.locator('h4').innerText()).trim(),major,'wrong major saved');
}
// A filtered list can be shorter than the viewport. Even one new line can displace the press.
async function shortList(opts){
 const {page,ctx,action,dialog,card,cards,top,pane,year,ready,gates,hit,shot,trace,clearMark,major}=opts;
 const law=major==='法学';
 if(law)await dialog.getByRole('searchbox').fill(major);
 assert.equal(await cards.count(),law?1:2);
 assert.equal(await card.count(),1);
 const copy=action.startsWith('read'),touch=action.startsWith('touch'),cancel=action.includes('Cancel');
 const proof=action.includes('Proof'),both=!law||action.endsWith('Both'),loaded=action.endsWith('Ready');
 const rank=card.locator('.md-year[data-year="2024"] span b').nth(2);
 const add=card.locator('.md-add');
 const target=copy?rank:proof?card.locator('summary').first():add;
 const auxiliary=action.startsWith('middle')||action.startsWith('right');
 const button=action.startsWith('middle')?'middle':action.startsWith('right')?'right':'left';
 const settle=async()=>{
  assert.ok(gates[2025].n>0);
  gates[2025].release();await year(2025).waitFor();
  if(both)gates[2024].release();
  await ready();
  if(law){
   assert.equal((await rank.innerText()).trim(),'1958名');
   assert.equal((await year(2025).locator('span b').nth(2).innerText()).trim(),'2614名');
  }else{
   assert.equal(await card.locator('.md-year[data-year="2025"]').count(),1);
   assert.equal(await year(2024).count(),0);
  }
 };
 if(!both){gates[2024].release();await rank.waitFor()}
 if(loaded)await settle();
 await target.scrollIntoViewIfNeeded();
 const frame=await pane.boundingBox(),r=await target.boundingBox();
 const p={x:r.x+r.width/2,y:r.y+r.height/2};
 assert.ok(await hit(target,p),'press actually reaches target');
 const track=async tag=>trace.push({tag,y:(await target.boundingBox()).y,scroll:await top(),
  max:await pane.evaluate(e=>e.scrollHeight-e.clientHeight),hit:await hit(target,p)});
 await track('start');
 const cdp=touch?await ctx.newCDPSession(page):null;
 const hover=action==='readHover',drag=action==='readDrag';
 if(auxiliary)await page.evaluate(()=>{
  window.auxEvents=[];
  for(const name of ['pointerdown','pointerup','auxclick','contextmenu','click'])
   document.addEventListener(name,e=>window.auxEvents.push([name,e.button,e.isTrusted]),true);
 });
 const finishDrag=async()=>{
  await page.mouse.move(r.x+r.width-.2,p.y,{steps:5});
  await page.mouse.up();
 };
 if(copy&&!hover){
  await page.mouse.move(r.x+.2,p.y);await page.mouse.down();
  await page.mouse.move(r.x+r.width*.55,p.y,{steps:5});
  const partial=await page.evaluate(()=>getSelection().toString());
  assert.ok(partial&&'1958名'.startsWith(partial));
  if(!drag)await finishDrag();
 }else if(touch)await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[p]});
 else{await page.mouse.move(p.x,p.y);if(!hover)await page.mouse.down({button})}
 await shot('start');
 if(!loaded)await settle();
 await track('ready');
 await shot('ready');
 const stationary=await hit(target,p)&&Math.abs((await target.boundingBox()).y-r.y)<=1;
 if(copy){
  if(drag)await finishDrag();
  if(!hover){
   await page.evaluate(()=>document.addEventListener('copy',e=>{
    e.preventDefault();window.capturedCopy={text:getSelection().toString(),trusted:e.isTrusted};
   },{once:true}));
   await page.keyboard.press('Control+c');
   const result=await page.evaluate(()=>window.capturedCopy);
   assert.ok(result,'copy event fired');
   trace.push({copy:result.text.slice(0,40)});
   assert.deepEqual(result,{text:'1958名',trusted:true});
   await clearMark();
  }else await page.mouse.move(2,2);
 }else if(touch)await cdp.send('Input.dispatchTouchEvent',{type:cancel?'touchCancel':'touchEnd',touchPoints:[]});
 else{
  if(cancel&&!auxiliary){
   const dest={x:frame.x+frame.width/2,y:frame.y+5};
   assert.ok(!await hit(target,dest),'cancel off target');await page.mouse.move(dest.x,dest.y);
  }
  await page.mouse.up({button});
 }
 if(auxiliary){
  await page.mouse.move(2,2);
  const events=await page.evaluate(()=>window.auxEvents);
  trace.push({events});
  const id=button==='middle'?1:2;
  assert.ok(events.some(([type,b,real])=>type==='pointerdown'&&b===id&&real));
  assert.ok(events.some(([type,b,real])=>type===(id===1?'auxclick':'contextmenu')&&b===id&&real));
  assert.ok(!events.some(([type])=>type==='click'));
 }
 await track('released');await shot('released');
 const pressed=await card.locator('.md-add[aria-pressed=true]').count();
 const open=await card.locator('.md-proof details[open]').count();
 const choose=!cancel&&!copy&&!proof;
 assert.equal(pressed,choose?1:0,'only a requested choice may be added');
 assert.equal(open,proof&&!cancel?1:0,'plan source opens once on the requested card');
 assert.equal(await btn(dialog,'保存志愿').isEnabled(),choose);
 if(button!=='right')assert.ok(stationary,'late history must not move the target');
 if(cancel&&await page.evaluate(()=>!getSelection().isCollapsed))await clearMark();
 // Compare the actual scroll range to the bottom of the content. Temporary room must not linger.
 const bottomGap=()=>pane.evaluate(e=>{
  const end=e.querySelector('.md-history').getBoundingClientRect().bottom-e.getBoundingClientRect().top+e.scrollTop;
  const padding=parseFloat(getComputedStyle(e).paddingBottom);
  return e.scrollHeight-Math.max(e.clientHeight,end+padding);
 });
 const gap=await bottomGap();
 if(auxiliary){
  const gaps=[gap];
  await page.keyboard.press('Tab');
  gaps.push(await bottomGap());
  await page.mouse.move(frame.x+frame.width*.75,frame.y+frame.height*.7);
  await page.mouse.wheel(0,300);await page.mouse.move(2,2);
  await track('wheel');
  gaps.push(await bottomGap());
  trace.push({gaps});
  assert.ok(gaps.every(n=>Math.abs(n)<=2),'extra space after auxiliary release, Tab or wheel '+gaps);
  assert.doesNotMatch(await dialog.locator('.md-history').innerText(),/结束当前操作后更新排序/);
 }
 assert.ok(Math.abs(gap)<=2,'unexpected blank space after gesture '+gap);
 if(choose)await verifySaved(page,dialog,major,shot,trace);
 else{
  if(!law){
   assert.equal(await card.evaluate(c=>c.parentElement.lastElementChild===c),true);
   assert.equal(await cards.locator('.md-proof details[open]').count(),proof&&!cancel?1:0);
  }
  await dialog.getByRole('searchbox').fill('');
  await dialog.getByRole('searchbox').fill(major);
  assert.equal(await cards.count(),1);
  assert.equal(await top(),0);
  assert.ok(!/结束当前操作后更新排序/.test(await dialog.locator('.md-history').innerText()));
 }
}
async function scenario(browser,options){
 const {width,height,group,action,scroll,early24,late}=options;
 const key=[width,group,action,scroll??late,...options.compact?[height]:[]].join('-');
 const touch=action.startsWith('touch'),read=late!==undefined;
 const ctx=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch&&width===1024,
  serviceWorkers:'block',reducedMotion:'reduce'});
 const page=await ctx.newPage(),errors=[],gates={2024:held(),2025:held()},trace=[];
 const shot=async state=>{
  if(!output)return;
  fs.mkdirSync(output,{recursive:true});
  await page.screenshot({path:path.join(output,key+'-'+state+'.png')});
 };
 page.setDefaultTimeout(7500);
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async r=>{
  const req=r.request(),url=new URL(req.url()),file=path.join('dist',url.pathname.slice(1)||'index.html');
  if(!url.href.startsWith(origin)||req.method()!=='GET'||!fs.existsSync(file)||!fs.statSync(file).isFile()){
   errors.push(req.method()+' '+url.pathname);return r.abort();
  }
  const match=url.pathname.match(/\/province-43-admission-(202[45])-01\.json$/);
  if(match){
   const barrier=gates[match[1]];barrier.n++;await barrier.wait;
  }
  return r.fulfill({path:file});
 });
 await page.addInitScript(value=>localStorage.setItem('gaojiu:admissions-profile:1',JSON.stringify(value)),profile);
 try{
  await page.goto(origin+'#admissions/plans');
  await page.locator('[data-rec-search]').fill('武汉大学');
  await page.locator('.rec-card .rec-expand[data-group="213"]').click();
  const picker=page.getByRole('dialog',{name:'可填专业'});
  await picker.getByRole('tab',{name:new RegExp(group)}).click();
  const dialog=group==='317'?page.getByRole('dialog',{name:'查看专业'}):picker;
  const pane=dialog.locator('.md-body'),cards=dialog.locator('.md-card');
  const keyHome=action.startsWith('keyHome');
  const plan=plans[group],major=group==='317'?'大数据管理与应用':read||options.single||keyHome?'法学':plan.name;
  const card=cards.filter({has:btn(page,major)});
  const add=card.locator('.md-add');
  const index=()=>card.evaluate(el=>Array.from(el.parentElement.children).indexOf(el));
  const status=dialog.locator('.md-history');
  const ready=()=>status.filter({hasText:'无确切记录显示'}).waitFor();
  const year=n=>dialog.locator('.md-year[data-year="'+n+'"]').first();
  const top=()=>pane.evaluate(el=>el.scrollTop);
  const wheel=async delta=>{
   const frame=await pane.boundingBox();assert.ok(frame);
   const end=Math.max(0,await top()+delta);
   await page.mouse.move(frame.x+frame.width*.61,frame.y+frame.height*.48);
   await page.mouse.wheel(0,delta);
   await page.waitForFunction(y=>Math.abs(document.querySelector('.md-body').scrollTop-y)<2,end);
  };
  const middle=async locator=>{
   const b=await locator.boundingBox();assert.ok(b);
   return {x:b.x+b.width/2,y:b.y+b.height/2};
  };
  const hit=(locator,pt)=>locator.evaluate((el,p)=>el.contains(document.elementFromPoint(p.x,p.y)),pt);
  if(group==='317'){
   await card.locator('summary').first().waitFor();
   assert.equal(await dialog.locator('.md-add').count(),0,'special plan must remain read only');
   assert.match(await dialog.locator('.md-notice').innerText(),/不能加入普通志愿/);
  }else await add.waitFor();
  assert.equal(await card.count(),1);
  const selectedText=()=>page.evaluate(()=>getSelection().toString().replace(/\s/g,''));
  const clearMark=async()=>{
   const info=dialog.locator('.md-meta').first();
   await info.click();
   assert.equal(await selectedText(),'','user has finished copying');
  };
  // Test the visible part of a button. Closed source links can have geometry
  // without being reachable. Even a clipped heading can receive a tap.
  const checkActions=async(expected)=>{
   const active=await cards.evaluateAll(nodes=>nodes.filter(n=>{
    const b=n.closest('.md-body').getBoundingClientRect();
    return [...n.querySelectorAll('button,a,summary')].some(el=>{
     const r=el.getBoundingClientRect(),t=Math.max(r.top,b.top),end=Math.min(r.bottom,b.bottom);
     return t<end&&el.contains(document.elementFromPoint(r.x+r.width/2,(t+end)/2));
    });
   }).map(n=>n.querySelector('.md-name').innerText));
   trace.push({active});
   assert.deepEqual(active,expected??(options.compact?[major]:[major,'计算机类(国家网络安全学院)']));
  };
  const releaseOrder=async rank=>{
   if(!options.compact){
    assert.equal(await index(),0,'do not replace the next visible heading');
    assert.match(await status.innerText(),/结束当前操作后更新排序/);
    await dialog.getByRole('searchbox').click();
   }else if(!scroll){
    // After the first automatic scroll the previous action can be partly exposed.
    // The second response may leave the other cards in the same order.
    if(action==='copyAfter2024')assert.match(await status.innerText(),/结束当前操作后更新排序/);
    await dialog.getByRole('searchbox').click();
   }
   assert.equal(await index(),rank,'apply the latest rank as soon as it is safe');
   assert.doesNotMatch(await status.innerText(),/结束当前操作后更新排序/);
  };
  if(keyHome){
   const control=action.endsWith('Add')?add:card.locator('summary').first();
   for(let n=0;n<36&&!await control.evaluate(e=>e===document.activeElement);n++)await page.keyboard.press('Tab');
   assert.ok(await control.evaluate(e=>e===document.activeElement));
   assert.ok(await hit(control,await middle(control)));
   const first=cards.first().locator('.md-name');
   assert.equal(await first.innerText(),'大数据管理与应用');
   await page.keyboard.press('Home');
   await page.waitForFunction(()=>document.querySelector('.md-body').scrollTop===0);
   const position=await middle(first);
   assert.ok(await hit(first,position));
   const years=options.first===2024?[2024,2025]:[2025,2024];
   for(const y of years){
    assert.equal(gates[y].n,1);
    gates[y].release();await year(y).waitFor();
    const state={year:y,top:await top(),first:await first.innerText(),focus:await control.evaluate(e=>e===document.activeElement)};
    trace.push(state);await shot(String(y));
    assert.deepEqual(state,{year:y,top:0,first:'大数据管理与应用',focus:true});
    assert.ok(await hit(first,position));
   }
   await ready();
   assert.match(await status.innerText(),/结束当前操作后更新排序/);
   await dialog.getByRole('searchbox').click();
   assert.equal(await first.innerText(),'经济学类');
   assert.equal(await top(),0);
   assert.doesNotMatch(await status.innerText(),/结束当前操作后更新排序/);
   assert.ok(await btn(dialog,'保存志愿').isDisabled());
  }else if(options.single){
   await shortList({page,ctx,action,dialog,card,cards,top,pane,year,ready,gates,hit,shot,trace,clearMark,major});
  }else if(action.startsWith('copy')){
   assert.equal(await index(),0);
   if(action==='copyReady'){
    await checkActions();
    gates[2025].release();gates[2024].release();await ready();
    await releaseOrder(5);
   }
   if(action.startsWith('copyAfter')){
    const first=Number(action.slice(-4));
    assert.ok(first===2024||first===2025);
    if(scroll)await wheel(scroll);
    await checkActions();
    const original=await middle(add);
    assert.ok(await hit(add,original));
    gates[first].release();await year(first).waitFor();
    assert.equal(await index(),options.compact?(first===2024?2:5):0,'ranking with one year released');
    assert.ok(await hit(add,original),'first update stays on the original action');
    const button=await middle(add);
    assert.ok(await hit(add,button));
    if(options.compact&&scroll)await checkActions([major]);
    if(options.compact&&!scroll&&first===2024)await checkActions(['计算机类(计算机学院)',major]);
    gates[first===2024?2025:2024].release();await ready();
    if(options.compact&&scroll)await checkActions([major]);
    assert.equal(await index(),!options.compact?0:!scroll&&first===2024?2:5,'ranking without user input');
    assert.ok(await hit(add,button),'unchanged idle action across both years');
    await releaseOrder(5);
   }
   const value=card.locator('.md-year[data-year="2026"] span b').first();
   await value.scrollIntoViewIfNeeded();
   assert.equal((await value.innerText()).trim(),'2人');
   const r=await value.boundingBox(),y=r.y+r.height/2;
   await page.mouse.move(r.x+.2,y);await page.mouse.down();
   await page.mouse.move(r.x+r.width*.60,y,{steps:7});
   assert.ok(await selectedText(),'valid drag start');
   const end=async()=>{await page.mouse.move(r.x+r.width-.1,y,{steps:7});await page.mouse.up()};
   if(action!=='copyHeld')await end();
   await shot('start');
   if(action!=='copyReady'&&!action.startsWith('copyAfter')){
    assert.ok(gates[2025].n>0);gates[2025].release();await year(2025).waitFor();
    gates[2024].release();await ready();
   }
   if(action==='copyHeld')await end();
   trace.push({copied:await selectedText(),r,now:await value.boundingBox()});
   await shot('copied');
   assert.equal(await selectedText(),'2人','correct value only');
   assert.ok(await hit(value,{x:r.x+r.width/2,y}),'copy target remains visible');
   if(action!=='copyReady'&&!action.startsWith('copyAfter')){
    assert.equal(await index(),0);
    assert.match(await status.innerText(),/结束当前操作后更新排序/);
   }
   await clearMark();
   await page.waitForFunction(()=>!document.querySelector('.md-history').textContent.includes('结束当前操作后更新排序'));
   assert.equal(await index(),5);
   assert.ok(await btn(dialog,'保存志愿').isDisabled());
  }else if(action.startsWith('touchOpen')||action==='mouseOpen'){
   const kind=action.slice(action.indexOf('Open')+4)||'专业详情';
   const target=kind==='专业详情'?btn(card,major):kind==='查看计划与来源'?card.locator('summary').first():btn(card,kind);
   await target.scrollIntoViewIfNeeded();
   const point=await middle(target);
   assert.ok(await hit(target,point),'actual detail control');
   const cdp=touch?await ctx.newCDPSession(page):null;
   if(touch)await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
   else{await page.mouse.move(point.x,point.y);await page.mouse.down()}
   assert.ok(gates[2025].n>0);gates[2025].release();await year(2025).waitFor();
   gates[2024].release();await ready();
   trace.push({point,now:await middle(target),order:await index()});
   await shot('held');assert.ok(await hit(target,point));
   if(touch)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   else await page.mouse.up();
   await shot('opened');
   if(kind==='查看计划与来源'){
    assert.equal(await card.locator('.md-proof details[open]').count(),1);
    assert.equal(await cards.locator('.md-proof details[open]').count(),1);
   }else{
    const view=page.getByRole('dialog',{name:kind,exact:true});
    const first=page.locator('dialog[open] h4');
    trace.push({opened:await first.allTextContents()});
    await view.waitFor();
    assert.equal(await view.locator('h4').first().innerText(),major);
    await page.keyboard.press('Escape');await view.waitFor({state:'hidden'});
   }
   assert.equal(await index(),5);
   assert.ok(await btn(dialog,'保存志愿').isDisabled());
  }else if(read){
   const first=late===2024?2025:2024;
   gates[first].release();
   const row=card.locator('.md-year[data-year="'+first+'"]'),value=row.locator('span b').nth(2);
   await value.waitFor();
   assert.equal((await value.innerText()).trim(),first===2025?'2614名':'1958名');
   const box=await row.boundingBox(),frame=await pane.boundingBox();
   await wheel(Math.ceil(box.y+box.height-(frame.y+frame.height)+38));
   const point=await middle(value);
   await page.mouse.move(point.x,point.y);
   assert.ok(await hit(value,point));
   assert.ok(await value.evaluate(e=>e.matches(':hover')&&getSelection().isCollapsed));
   if(action==='home')await wheel(-4000);
   if(action==='away')await page.mouse.move(2,2);
   const search=dialog.getByRole('searchbox');
   if(action==='search')await search.focus();
   const old=await top();
   assert.ok(gates[late].n>0);
   await shot('held');gates[late].release();await ready();await shot('ready');
   const current=await middle(value);
   trace.push({point,current,old,now:await top()});
   if(action==='hover'){
    assert.ok(await hit(value,point),'same rank under pointer');
    assert.ok(Math.abs(current.y-point.y)<=1,'hover position');
   }else{
    assert.equal(await top(),old,'do not return after leaving');
    if(action==='search')assert.ok(await search.evaluate(el=>el===document.activeElement));
   }
  }else{
   if(early24){
    await checkActions();
    gates[2024].release();await year(2024).waitFor();
    await releaseOrder(2);
   }
   assert.ok(gates[2025].n>0);
   if(!early24)assert.equal(await index(),plan.first);
   else assert.equal(await index(),2);
   if(scroll){
    // A previous year may already have sorted this card and kept its button
    // on screen. Begin a fresh wheel gesture at the top of the current list.
    const from=await top();
    if(from)await wheel(-from);
    assert.ok(Math.abs(await top())<2,'fresh scroll starts from list top');
    const frame=await pane.boundingBox(),button=await middle(add);
    const travel=Math.max(scroll,Math.round(button.y-frame.y-frame.height/2));
    await wheel(travel);
    assert.ok(await top()>=scroll-1,'cover the original scroll distance');
   }
   const point=await middle(add),cdp=touch?await ctx.newCDPSession(page):null;
   const send=type=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchStart'?[point]:[]});
   assert.ok(await hit(add,point),'initial button reachable');
   await shot('down');
   if(touch)await send('touchStart');
   else{await page.mouse.move(point.x,point.y);await page.mouse.down()}
   const move=action==='touchMove',far=action==='wheelCancel';
   if(move){
    const next={x:point.x-3,y:point.y+4};
    assert.ok(await hit(add,next));
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[next]});
   }
   if(far){
    await page.mouse.wheel(0,480);
    await page.waitForFunction(()=>Math.abs(document.querySelector('.md-body').scrollTop-480)<2);
    assert.ok(!await hit(add,point));
   }
   gates[2025].release();await year(2025).waitFor();
   if(action.endsWith('Both')){gates[2024].release();await ready()}
   const stayed=await hit(add,point);
   trace.push({point,stayed,beforeRelease:await index(),now:await middle(add)});
   await shot('up');
   const cancel=action.endsWith('Cancel');
   if(touch)await send(cancel?'touchCancel':'touchEnd');
   else{
    if(cancel&&!far){
     const dest=action!=='innerCancel'?{x:1,y:1}:width<500?await middle(dialog.locator('.md-meta')):{x:width/2,y:point.y};
     assert.ok(!await hit(add,dest),'cancellation moves off the button');
     if(action==='innerCancel')assert.ok(await hit(pane,dest)||await hit(dialog.locator('.md-meta'),dest));
     await page.mouse.move(dest.x,dest.y);
    }
    await page.mouse.up();
   }
   gates[2024].release();await ready();
   if(!cancel)await dialog.locator('.md-add[aria-pressed="true"]').first().waitFor();
   const chosen=await cards.filter({has:page.locator('.md-add[aria-pressed="true"]')}).locator('strong').allTextContents();
   if(cancel){
    assert.deepEqual(chosen,[],'nothing added on cancellation');
    assert.ok(await btn(dialog,'保存志愿').isDisabled());
    if(await selectedText()){
     trace.push({cancelMark:await selectedText()});
     await clearMark();
    }
    await page.waitForFunction(()=>!document.querySelector('.md-history').textContent.includes('结束当前操作后更新排序'));
   }
   const reordered=await index();
   trace.push({chosen,reordered});
   await shot('selected');
   assert.equal(await btn(dialog,'保存志愿').isEnabled(),!cancel);
   if(!cancel){
    await verifySaved(page,dialog,major,shot,trace);
   }
   assert.deepEqual(chosen,cancel?[]:[major]);
   assert.equal(reordered,plan.last,'apply the latest ranking after the gesture');
   if(far){
    assert.ok(!stayed,'old target must remain offscreen when deliberately scrolling away');
    assert.ok(Math.abs(await top()-480)<2,'never jump to an old button');
   }else assert.ok(stayed,'moving sort must not change the press target');
  }
  assert.deepEqual(errors,[]);
  console.log('PASS',key,major);
 }catch(e){await reportFailure(key,e,trace,()=>shot('failed'))}
 finally{
  gates[2024].release();gates[2025].release();
  if(output){fs.mkdirSync(output,{recursive:true});fs.writeFileSync(path.join(output,key+'.json'),JSON.stringify({key,options,trace,errors}))}
  await ctx.close();
 }
}
(async()=>{
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||(process.platform==='win32'?'chrome':undefined)});
 try{
  const cases=[];
  for(const [width,height] of [[1280,820],[375,812],[320,640]]){
   for(const late of [2024,2025])for(const action of ['hover','home','away','search'])cases.push({width,height,group:'107',action,late});
  }
  for(const [width,height,group,scroll,early24] of [[1280,820,'107',130,false],[1280,820,'108',448,true],[1024,1366,'108',0,false],[375,812,'108',1002,true]]){
   for(const action of ['press','touch','touchCancel','mouseCancel','innerCancel','touchBoth'])cases.push({width,height,group,action,scroll,early24});
  }
  for(const [width,height] of [[1280,820],[1024,1366],[375,812]]){
   for(const action of ['copyHeld','copyDone','copyReady','wheelCancel','touchMove'])
    cases.push({width,height,group:'108',scroll:0,early24:false,action});
  }
  for(const [width,height] of [[1280,820],[1024,1366],[375,812]]){
   for(const action of ['touchOpen专业详情','touchOpen专业优势','touchOpen章程解析','touchOpen查看计划与来源','mouseOpen'])
    cases.push({width,height,group:'108',scroll:0,early24:false,action});
  }
  assert.equal(cases.length,78);
  const single=[];
  for(const [width,height] of [[1280,820],[1024,1366],[375,812],[320,640]]){
   for(const action of ['mouseAdd','touchAdd','touchAddBoth','mouseAddBoth','mouseProof','touchProof','mouseProofBoth','touchProofBoth',
    'mouseCancel','touchCancel','readHover','readDrag','readDone','touchAddReady','mouseProofReady']){
    single.push({width,height,group:'107',action,single:true,scroll:0});
   }
  }
  assert.equal(single.length,60);
  for(const action of ['mouseProofBoth','touchProofBoth','touchProofReady','mouseProofReady'])
   single.push({width:768,height:1024,group:'317',action,single:true,scroll:0});
  assert.equal(single.length,64);
  const auxiliary=[];
  for(const button of ['middle','right']){
   auxiliary.push({width:1280,height:820,group:'107',action:button+'CancelBoth',single:true,scroll:0});
   auxiliary.push({width:768,height:1024,group:'317',action:button+'ProofCancelBoth',single:true,scroll:0});
  }
  assert.equal(auxiliary.length,4);
  const releases=[];
  for(const [width,height] of [[1280,820],[1024,1366],[375,812]]){
   for(const action of ['copyAfter2024','copyAfter2025'])releases.push({width,height,group:'108',scroll:0,action});
  }
  assert.equal(releases.length,6);
  const compact=[];
  for(const [width,height] of [[1280,605],[1024,681],[375,778]]){
   for(const action of ['copyReady','copyAfter2024','copyAfter2025'])
    compact.push({width,height,group:'108',scroll:0,action,compact:true});
  }
  assert.equal(compact.length,9);
  const oneTarget=compact.filter(c=>c.action.startsWith('copyAfter')).map(c=>({...c,scroll:18}));
  const returnHome=[];
  for(const [width,height] of [[320,568],[375,667]])for(const first of [2024,2025]){
   for(const op of ['Add','Proof'])returnHome.push({width,height,group:'107',action:'keyHome'+first+op,first,scroll:0});
  }
  assert.equal(oneTarget.length,6);
  assert.equal(returnHome.length,8);
  const run=process.argv[2]==='--single'?single:cases.concat(single,auxiliary,releases,compact,oneTarget,returnHome);
  assert.equal(run.length,process.argv[2]==='--single'?64:175);
  for(const c of run)await scenario(browser,c);
  if(process.argv[2]!=='--single'){
   await require('./major-late.cjs')(browser,{output:output&&path.join(output,'picker')});
  }
 }finally{await browser.close()}
})();
