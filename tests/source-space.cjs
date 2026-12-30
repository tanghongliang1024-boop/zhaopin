'use strict';
// A touch can clear :active while Space is still held. Observe the real key sequence,
// window focus and individual activations; do not replay a failed interaction.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const reportFailure=require('./report-admissions-failure.cjs');
const scenarios=[
 ...[320,375,640,1280].flatMap(width=>['quick','hold','repeat'].map(action=>[width,'school',action])),
 ...['cancelDown','cancelUp','move','switch','close','preventClick','keyOnly','synthetic'].map(action=>[320,'school',action]),
 [375,'major','hold'],[320,'major','quick'],[320,'major','cancelUp'],
 ...['sheet','list','detail'].flatMap(entry=>['hold','cancelUp'].map(action=>[375,entry,action])),
 ...[320,375,640,1280].map(width=>[width,'school','reopen']),
 ...[320,1280].flatMap(width=>['twice','nextEnter','nextTab','nextDown'].map(action=>[width,'school',action])),
 ...['cancelNext','clickNext','twice','nextTab'].map(action=>[375,'school',action]),
 ...['lateCancel','moveBack','replaced','navigate','modified'].map(action=>[320,'school',action])
];
const viewport=w=>({width:w,height:({320:568,375:812,640:360,1280:820})[w]});
const btn=(host,name)=>host.getByRole('button',{name,exact:true});
async function run(browser,{base,profile,site,output},width,entry,action){
 const key='mixed-'+width+'-'+entry+'-'+action,major=entry==='major',mobile=width<760;
 const ctx=await browser.newContext({viewport:viewport(width),hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce',serviceWorkers:'block'});
 const page=await ctx.newPage(),errors=[],states=[];
 const shot=s=>output?page.screenshot({path:path.join(output,key+'-'+s+'.png')}):Promise.resolve();
 page.setDefaultTimeout(site?45000:9000);
 try{
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400)errors.push([new URL(r.url()).pathname,r.status()])});
  await ctx.route('**/*',route=>{
   const r=route.request(),u=new URL(r.url());
   if(r.method()!=='GET'||!u.href.startsWith(base)){errors.push([r.method(),u.origin]);return route.abort()}
   if(site)return route.continue();
   const rel=u.pathname.slice(new URL(base).pathname.length)||'index.html';
   return route.fulfill({path:path.join(width===1280?'.':'dist',rel)});
  });
  await page.clock.setFixedTime(new Date('2026-12-29T02:00:00Z'));
  await page.addInitScript(p=>localStorage.setItem('gaojiu:admissions-profile:1',JSON.stringify(p)),profile);
  await page.goto(base+'#admissions/plans',{waitUntil:'domcontentloaded'});
  const dialog=page.getByRole('dialog',{name:'可填专业'}),search=page.locator('[data-rec-search]');
  const direct=entry==='list',sheet=entry==='sheet',detail=entry==='detail';
  const result=page.locator('article[data-plan="whu-whu-plan-18-2026-da39a3-15"]');
  if(major||direct){
   await page.locator('[aria-label="推荐模式"]').selectOption('专业');
   await search.fill('法学');
   await page.locator('[aria-label="排序"]').selectOption('优先去年同位次可录取');
   await page.locator('.rec-results > button').click();
   if(!direct)await result.locator('.rf-add').tap();
  }else{
   await page.getByRole('combobox',{name:'搜索范围'}).selectOption('院校');
   await search.fill(action==='switch'?'武汉大学':'4201 107');
   const act=n=>mobile?n.tap():n.click();
   await act(page.locator('[data-band="全部"]'));
   await act(page.locator('.rec-card .rec-expand[data-group="107"]'));
  }
  const card=direct?result:dialog.locator('.md-card').filter({has:btn(page,'法学')});
  let target=card;
  const add=card.locator('.md-add');
  for(const [year,rank] of [[2024,'1958'],[2025,'2614']]){
   const row=card.locator((direct?'.rec-years .rec-year':'.md-year')+'[data-level="major"][data-year="'+year+'"]');
   await row.waitFor();
   const item=row.locator('span b').nth(2);
   await item.waitFor();
   assert.equal((await item.innerText()).trim(),rank+(direct?' 名':'名'));
  }
  if(!direct)assert.equal(await add.getAttribute('aria-pressed'),String(major));
  if(sheet){
   await add.tap();
   await btn(dialog,'保存志愿').tap();
   await btn(page.locator('.rec-saved'),'查看志愿表').tap();
   await page.reload({waitUntil:'domcontentloaded'});
   const view=page.locator('.vs-sheet');
   await view.getByRole('radio',{name:'详细模式'}).check();
   const expand=btn(view,'已填专业1');
   if(await expand.getAttribute('aria-expanded')!=='true')await expand.tap();
   target=view.locator('.vs-major-info');
   assert.equal(await target.locator('h4').innerText(),'法学');
  }
  if(detail){
   await btn(card,'专业优势').tap();
   target=page.getByRole('dialog',{name:'专业优势'});
   assert.equal(await target.locator('h4').innerText(),'法学');
  }
  const info=target.locator('summary').filter({hasText:'查看计划与来源'});
  const frame=n=>page.evaluate(total=>new Promise(done=>{
   function next(){if(--total>0)requestAnimationFrame(next);else done()}
   requestAnimationFrame(next);
  }),n);
  const useTouch=mobile&&action!=='keyOnly',keyboard=page.keyboard;
  if(useTouch&&action!=='hold')await info.tap();
  else if(mobile){await info.focus();await keyboard.press('Enter')}
  else await info.click();
  await frame(2);
  const point=await info.evaluate(el=>{
   const r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
   if(!el.parentElement.open||el!==document.activeElement||!el.contains(document.elementFromPoint(x,y)))throw Error('initial opening or hit target');
   const details=el.parentElement,events=[];
   for(const name of ['keydown','keyup','click','toggle'])document.addEventListener(name,e=>{
    if(e.target!==el&&e.target!==details)return;
    const row={name,time:e.timeStamp,key:e.key,trusted:e.isTrusted,repeat:e.repeat,focused:el===document.activeElement,
     active:el.matches(':active'),connected:el.isConnected,opened:details.open};
    events.push({row,e});
   },true);
   window.mixedProof={el,details,events};
   return {x,y};
  });
  const observed=()=>page.evaluate(()=>{
   const {el,details}=window.mixedProof;return [details.open,document.activeElement===el];
  });
  if(useTouch)await page.touchscreen.tap(point.x,point.y);
  else if(mobile)await keyboard.press('Enter');
  else await page.mouse.click(point.x,point.y);
  await frame(2);
  assert.deepEqual(await observed(),[false,true]);
  if(action==='quick'){
   await keyboard.press('Tab');await frame(2);
   await keyboard.press('Shift+Tab');await frame(2);assert.deepEqual(await observed(),[false,true]);
  }
  const reopen=action==='reopen';
  if(!reopen){
   await keyboard.press('Enter');await frame(2);
   assert.deepEqual(await observed(),[true,true]);
  }
  const next=({twice:'Space',nextEnter:'Enter',nextTab:'Tab',nextDown:'ArrowDown',cancelNext:'Space',clickNext:'Space'})[action];
  const prevented=action==='preventClick'||action==='clickNext';
  const cancelUp=action==='lateCancel'||action==='cancelNext';
  if(action==='cancelDown'||action==='cancelUp'||cancelUp||prevented){
   await page.evaluate(what=>{
    const n=window.mixedProof.el;
    const type=what==='preventClick'?'click':what==='cancelUp'?'keyup':'keydown';
    if(what==='lateCancel')window.addEventListener('keyup',e=>e.preventDefault(),{once:true});
    else n.addEventListener(type,e=>e.preventDefault(),{once:true});
   },prevented?'preventClick':cancelUp?'lateCancel':action);
  }
  if(action==='synthetic'){
   await page.evaluate(()=>{
    const n=window.mixedProof.el;
    for(const type of ['keydown','keyup'])n.dispatchEvent(new KeyboardEvent(type,{key:' ',bubbles:true,cancelable:true}));
   });
  }else{
   if(action==='modified')await keyboard.down('Control');
   await keyboard.down('Space');
   if(action==='move')await keyboard.press('Tab');
   if(action==='moveBack'){
    await keyboard.press('Tab');
    assert(!await info.evaluate(n=>n===document.activeElement));
    await keyboard.press('Shift+Tab');
    assert(await info.evaluate(n=>n===document.activeElement));
   }
   if(action==='replaced'){
    const q=dialog.getByPlaceholder('请输入专业名称',{exact:true});
    await q.fill('大数据管理与应用');
    assert.equal(await info.count(),0);
   }
   if(action==='navigate'){
    await page.evaluate(()=>{location.hash='admissions'});
    await dialog.waitFor({state:'detached'});
   }
   if(action==='close')await keyboard.press('Escape');
   if(action==='switch')await dialog.getByRole('tab',{name:/213/}).click();
   // Keep the original two-frame switch and also cover a longer physical hold.
   await frame(action==='quick'?2:12);
   if(action==='repeat')await keyboard.down('Space');
   await keyboard.up('Space');
   // A second command belongs to a new gesture even before another paint.
   if(next)await keyboard.press(next);
   if(action==='modified')await keyboard.up('Control');
  }
  await frame(2);
  const state=await page.evaluate(()=>{
   const {el,details,events}=window.mixedProof;
   return {events:events.map(({row,e})=>({...row,cancel:e.defaultPrevented})),open:details.open,focused:el===document.activeElement,connected:el.isConnected};
  });
  states.push(state);
  const {events}=state,clicks=events.filter(e=>e.name==='click'),toggles=events.filter(e=>e.name==='toggle');
  const space=events.filter(e=>e.key===' ');
  const left=['move','close','switch','replaced','navigate'].includes(action);
  const change=['quick','hold','repeat','keyOnly','reopen'].includes(action);
  const before=reopen?1:2;
  assert.equal(space.length,left?1:action==='repeat'?3:next==='Space'?4:2);
  assert(space.every(e=>e.connected&&e.focused&&e.trusted===(action!=='synthetic')));
  assert.equal(space.filter(e=>e.repeat).length,Number(action==='repeat'));
  assert.equal(space.filter(e=>e.cancel).length,Number(cancelUp||['cancelDown','cancelUp'].includes(action)));
  const paired=action==='twice'||action==='nextEnter';
  const changes=paired?2:Number(change||!!next);
  const activations=clicks.slice(before);
  assert.equal(activations.length,changes+Number(prevented),'one activation per completed gesture');
  assert.equal(state.open,reopen||changes%2===0,'unrelated focus and cancelled events must leave the correct open state');
  // HTML coalesces successive toggle notifications. Check the two distinct
  // clicks and intermediate open state even if only one notification fires.
  if(paired)assert([1,2].includes(toggles.length-before));
  else assert.equal(toggles.length,before+changes);
  assert(clicks.slice(0,before).every(e=>e.trusted));
  assert.deepEqual(activations.map(e=>e.opened),paired?[true,false]:activations.map(()=>!reopen));
  assert.deepEqual(activations.map(e=>e.cancel),activations.map((_,i)=>i===0&&prevented));
  for(const e of activations){
   if(e.trusted)continue;
   const up=events.slice(0,events.indexOf(e)).findLast(r=>r.name==='keyup');
   assert(useTouch&&up?.key===' '&&up.trusted&&!up.active&&!up.cancel);
  }
  if(left||next==='Tab')assert(!state.focused);
  else assert(state.connected&&state.focused);
  if(action==='close'||action==='navigate')assert.equal(await dialog.count(),0);
  else if(action==='switch'||action==='replaced')assert.equal(await dialog.locator('.md-card details[open],.md-add[aria-pressed=true]').count(),0);
  else if(sheet)assert.equal(await target.locator('h4').innerText(),'法学');
  else if(direct)assert.equal(await dialog.count(),0);
  else assert.equal(await add.getAttribute('aria-pressed'),String(major));
  assert.deepEqual(errors,[]);
  await shot('final');
  console.log('PASS',key);
 }catch(e){await reportFailure(key,e,states,()=>shot('failed'))}
 finally{
  if(output)fs.writeFileSync(path.join(output,key+'.json'),JSON.stringify({base,key,states,errors}));
  await ctx.close();
 }
}
module.exports=async function mixed(browser,options){
 assert.equal(scenarios.length,50);
 for(const c of scenarios)await run(browser,options,...c);
};
