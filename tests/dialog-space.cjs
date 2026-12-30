'use strict';
// A delayed year may move the focused control before the native Space click on keyup.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs');
const reportFailure=require('./report-admissions-failure.cjs');
const output=process.env.DSPACE_EVIDENCE,site=process.env.DSPACE_SITE;
if(site)assert.ok(['https://139.199.78.12/zhaopin/','https://tanghongliang1024-boop.github.io/zhaopin/'].includes(site));
const base=site||'http://dialog-space.test/';
const profile={province:'湖南',year:'2026',batch:'本科批',examType:'普通类',track:'新高考选科',
 subjects:['物理','化学','生物'],score:'600',rank:'18876',scoreMode:'estimate'};
const btn=(host,name)=>host.getByRole('button',{name,exact:true});
function pause(){
 let resume;
 const wait=new Promise(resolve=>{resume=resolve});
 return {resume,wait,requests:0};
}
async function run(browser,viewport,entry,control,gesture){
 const {width,height}=viewport,major=entry==='major',proof=control==='proof';
 const key=[width,height,entry,control,gesture].join('-'),mobile=width===320||width===640;
 const ctx=await browser.newContext({viewport,hasTouch:mobile,isMobile:mobile,serviceWorkers:'block',reducedMotion:'reduce'});
 const page=await ctx.newPage(),states=[],errors=[],years={2024:pause(),2025:pause()};
 const shot=async label=>{if(output)await page.screenshot({path:path.join(output,key+'-'+label+'.png')})};
 page.setDefaultTimeout(site?45000:9000);
 page.on('pageerror',e=>errors.push(e.message));
 page.on('response',r=>{if(r.status()>=400)errors.push([new URL(r.url()).pathname,r.status()])});
 await ctx.route('**/*',async route=>{
  const request=route.request(),u=new URL(request.url());
  if(request.method()!=='GET'||!u.href.startsWith(base)){
   errors.push([request.method(),u.pathname]);return route.abort();
  }
  const rel=u.pathname.slice(new URL(base).pathname.length)||'index.html';
  const y=rel.match(/^admissions-db\/province-43-admission-(202[45])-01\.json$/)?.[1];
  if(y){years[y].requests++;await years[y].wait}
  if(site)return route.continue();
  return route.fulfill({path:path.join(width===1280?'.':'dist',rel)});
 });
 await page.addInitScript(data=>{
  const key='gaojiu:admissions-profile:1';
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(data));
 },profile);
 try{
  await page.clock.setFixedTime(new Date('2026-12-29T02:00:00Z'));
  await page.goto(base+'#admissions/plans',{waitUntil:'domcontentloaded'});
  const dialog=page.getByRole('dialog',{name:'可填专业'}),search=page.locator('[data-rec-search]');
  if(major){
   await page.locator('[aria-label="推荐模式"]').selectOption('专业');
   await search.fill('法学');
   await page.locator('[aria-label="排序"]').selectOption('优先去年同位次可录取');
   await page.locator('.rec-results > button').click();
   const add=page.locator('article[data-plan="whu-whu-plan-18-2026-da39a3-15"] .rf-add');
   if(mobile)await add.tap();else await add.click();
  }else{
   await search.fill('武汉大学');
   await page.locator('.rec-card .rec-expand[data-group="213"]').click();
   await dialog.getByRole('tab',{name:/107/}).click();
  }
  const law=dialog.locator('.md-card').filter({has:btn(page,'法学')});
  const add=law.locator('.md-add'),info=law.locator('summary').filter({hasText:'查看计划与来源'});
  const target=proof?info:add;
  await target.waitFor();assert.equal(await add.getAttribute('aria-pressed'),String(major));
  for(let i=0;i<36&&!await target.evaluate(el=>el===document.activeElement);i++)await page.keyboard.press('Tab');
  await target.evaluate(el=>{
   window.spaceLog={el,events:[]};
   for(const event of ['keydown','keyup','click','focusout']){
    el.addEventListener(event,e=>window.spaceLog.events.push([event,e.key,e.repeat,e.isTrusted]));
   }
  });
  const view=async label=>{
   const row=await page.evaluate(async label=>{
    await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())));
    const {el,events}=window.spaceLog,body=el.closest('.md-body'),b=body.getBoundingClientRect(),r=el.getBoundingClientRect();
    const hit=[r.top+2,(r.top+r.bottom)/2,r.bottom-2].map(y=>el.contains(document.elementFromPoint(r.x+r.width/2,y)));
    return {label,events,focus:el===document.activeElement,pressed:el.matches(':active'),hit,top:r.top,bottom:r.bottom,
     bounds:[b.top,b.bottom],scroll:body.scrollTop,selected:el.getAttribute('aria-pressed'),open:el.closest('details')?.open};
   },label);
   states.push(row);
   return row;
  };
  const visible=s=>s.focus&&s.hit.every(Boolean)&&s.top>=s.bounds[0]-1&&s.bottom<=s.bounds[1]+1;
  assert.ok(visible(await view('tab')),'Tab must reach an unobscured control');
  assert.ok(years[2024].requests&&years[2025].requests);
  assert.equal(await law.locator('.md-year:is([data-year="2024"],[data-year="2025"])').count(),0);
  const hold=gesture!=='focus',cancel=gesture==='cancel',leave=gesture==='scroll';
  if(hold){
   await page.keyboard.down('Space');
   const initial=await view('down');
   assert.ok(visible(initial)&&initial.pressed);
   assert.deepEqual(initial.events,[['keydown',' ',false,true]]);
  }
  if(cancel)await page.keyboard.press('Tab');
  if(leave){
   await page.keyboard.press('Home');
   await page.waitForFunction(()=>document.querySelector('.md-picker[open] .md-body').scrollTop===0);
   assert.equal(visible(await view('departure')),false);
  }
  const heading=dialog.locator('.md-name').first();
  if(leave)assert.equal(await heading.innerText(),'大数据管理与应用');
  const rounds=gesture==='reverse'?[2025,2024]:[2024,2025];
  const held=[];
  for(const year of rounds){
   if(gesture==='repeat'||leave)await page.keyboard.down('Space');
   years[year].resume();
   const rank=law.locator('.md-year[data-year="'+year+'"] span b').nth(2);
   await rank.waitFor();
   assert.equal((await rank.innerText()).trim(),year===2024?'1958名':'2614名');
   held.push(await view('year'+year));await shot(String(year));
   if(leave)assert.equal(await heading.innerText(),'大数据管理与应用','hold the current card while Space is down');
  }
  if(hold)await page.keyboard.up('Space');
  const done=await view('up');await shot('up');
  const clicks=done.events.filter(e=>e[0]==='click');
  assert.equal(clicks.length,hold&&!cancel?1:0);
  if(clicks.length)assert.ok(clicks[0][3]);
  const expected=hold&&!cancel;
  assert.equal(await add.getAttribute('aria-pressed'),String(expected&&!proof?!major:major));
  assert.equal(await info.evaluate(el=>el.parentElement.open),proof&&expected);
  if(cancel){
   assert.ok(held.every(r=>!r.focus));assert.equal(done.focus,false);
  }else if(leave){
   assert.ok(held.every(r=>!visible(r)&&r.scroll===0&&r.pressed&&r.focus),'an explicit Home must not be undone');
   assert.ok(visible(done),'the original keyboard target is reachable again after keyup');
   if(proof){
    await page.keyboard.press('Enter');
    await law.locator('details:not([open])').waitFor();
   }
   await dialog.locator('.md-history').filter({hasNotText:'结束当前操作后更新排序'}).waitFor();
   assert.equal(await heading.innerText(),'经济学类');
  }else{
   assert.ok(held.every(r=>visible(r)&&(!hold||r.pressed)&&!r.events.some(e=>e[0]==='click')),
    'focused action must stay visible and active until release');
   assert.ok(visible(done),'the activated control must stay in view');
  }
  if(gesture==='repeat')assert.equal(done.events.filter(e=>e[0]==='keydown'&&e[2]&&e[3]).length,2);
  if(!proof&&!major&&hold&&!cancel){
   assert.equal(await dialog.locator('.md-add[aria-pressed=true]').count(),1);
   await btn(dialog,'保存志愿').click();
   await btn(page.locator('.rec-saved'),'查看志愿表').click();
   await page.reload({waitUntil:'domcontentloaded'});
   const sheet=page.locator('.vs-sheet');
   await sheet.getByRole('radio',{name:'表格模式'}).check();
   const saved=await sheet.locator('.vs-main tbody').evaluateAll(groups=>groups.map(g=>[g.rows.length,...[0,1,2,4,5].map(i=>g.rows[0].cells[i].textContent)]));
   states.push({saved});assert.deepEqual(saved,[[6,'01','4201','武汉大学 [107组]','034','法学']]);await shot('saved');
  }
  assert.deepEqual(errors,[]);
  console.log('PASS',key);
 }catch(e){await reportFailure(key,e,states,()=>shot('failed'))}
 finally{
  for(const y of Object.values(years))y.resume();
  if(output)fs.writeFileSync(path.join(output,key+'.json'),JSON.stringify({base,key,states,errors}));
  await ctx.close();
 }
}
(async()=>{
 if(output)fs.mkdirSync(output,{recursive:true});
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||(process.platform==='win32'?'chrome':undefined)});
 try{
  for(const [width,height]of [[320,568],[360,640],[640,360],[1280,820]]){
   for(const entry of ['school','major'])for(const control of ['proof','add']){
    const gestures=['hold',...(control==='proof'?['focus']:[]),...(width===320?['cancel','repeat','reverse']:[])];
    if(width===320&&entry==='school')gestures.push('scroll');
    for(const action of gestures)await run(browser,{width,height},entry,control,action);
   }
  }
  await require('./source-space.cjs')(browser,{base,profile,site,output});
 }finally{await browser.close()}
})();
