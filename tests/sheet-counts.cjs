'use strict';
const withBrowser=require('./voluntary-browser.cjs');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {measure}=require('./source-viewports.cjs');
const {rotateTo}=require('./voluntary-touch.cjs');
const failure=require('./report-admissions-failure.cjs');
const profile={province:'湖南',year:'2026',batch:'本科批',examType:'普通类',track:'新高考选科',
 subjects:['物理','化学','生物'],score:'400',rank:'221240',scoreMode:'estimate'};
const key='gaojiu:admissions-plans:1';
const firstTen=[
 ['scut','115','scut-hn-26-047','计算机类（含计算机科学与技术、信息安全）'],
 ['whu','107','whu-whu-plan-18-2026-da39a3-15','法学'],
 ['whu','213','whu-whu-plan-18-2026-da39a3-74','药学(中外合作办学)'],
 ...[[105,4,'电子封装技术'],[107,9,'软件工程'],[108,11,'应用统计学'],[109,13,'测控技术与仪器'],
     [110,17,'光电信息材料与器件'],[111,19,'生物医学工程'],[112,21,'土木工程']]
    .map(([code,row,major])=>['school-4145010595',String(code),'hn26-near-guet-0-r'+row,major])
];
function fixture(count){
 const entries={};
 for(let i=0;i<count;i++){
  // The rest only fill positions. No admissions claim is made for a synthetic group.
  const [schoolId,groupCode,planId,planMajor]=firstTen[i]||['whu',String(400+i),'fixture-'+i,'测试专业'];
  const id='e'+i;
  entries[id]={id,order:i,schoolId,groupCode,planId,planMajor,sheetPosition:i+1,majorId:'',note:'',adjustment:'不服从'};
 }
 return {activeId:'a',plans:{a:{id:'a',year:'2026',province:'湖南',name:'测试志愿',createdAt:'fixed',updatedAt:'fixed',entries}}};
}
async function check(browser,{site,output},width,touch,count,identity='guest'){
 const base=site||'http://counts.test/',height=width===761?820:301,plans=fixture(count);
 const name=['sheet-count',width,touch?'touch':'mouse',count].join('-')+(width===761?'-'+identity:'');
 const localStorage=[{name:'gaojiu:admissions-profile:1',value:JSON.stringify(profile)},{name:key,value:JSON.stringify(plans)}];
 if(identity!=='guest')localStorage.push({name:'gaojiu:portal:1',value:JSON.stringify({identity})});
 const ctx=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:false,reducedMotion:'reduce',
  serviceWorkers:'block',storageState:{cookies:[],origins:[{origin:new URL(base).origin,localStorage}]}});
 const page=await ctx.newPage(),errors=[],states=[],sweeps=[];
 const shot=async stage=>{if(output)await page.screenshot({path:path.join(output,name+'-'+stage+'.png')})};
 const nav=page.locator('.vs-nav'),sheet=page.locator('.vs-sheet');
 const list='志愿表('+count+')';
 const btn=text=>nav.getByRole('button',{name:text,exact:true});
 const click=async text=>touch?btn(text).tap():btn(text).click();
 async function pageFit(){
  return page.evaluate(()=>{
   const root=document.documentElement;
   const controls=[...document.querySelectorAll('.topinner .brand,.topinner .usernav button')].filter(n=>n.getClientRects().length);
   return {available:root.clientWidth,width:root.scrollWidth,buttons:controls.map(n=>{
    const r=n.getBoundingClientRect();
    return {id:n.id||'brand',left:r.left,right:r.right,box:r.width,height:r.height};
   })};
  });
 }
 function fits({available,width,buttons}){
  assert(width===available,'avoid horizontal document scroll');
  assert.deepEqual(buttons.map(b=>b.id),['brand','identitySwitch','accountEntry']);
  assert(buttons.every(b=>b.box>0&&b.height>0&&b.left>=0&&b.right<=available),'show full account controls');
 }
 // Sweep both sides of the mobile and desktop breakpoints. These are actual
 // guest controls, measured with a classic scrollbar and the minimum font on.
 async function sweep(stage){
  if(width===280||count!==10)return;
  await page.evaluate(()=>window.scrollTo({top:0,left:0,behavior:'instant'}));
  const widths=[280,291,300,319,320,321,359,360,361,369,370,371,375,390,412,479,480,481,
   519,520,521,539,540,541,640,739,740,741,759,760,...Array.from({length:20},(_,i)=>761+i),
   800,820,879,899,900,901,960,999,1000,1001,1040,1041,1180,1280,1440,width];
  for(const w of widths){
   if(page.viewportSize().width!==w)assert.deepEqual(await rotateTo(page,w,height),[w,height,1,true]);
   const check=await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>{
    const root=document.documentElement;
    const controls=[...document.querySelectorAll('.topinner .brand,.topinner .gj-global-nav a,.topinner .usernav button')]
     .filter(n=>n.getClientRects().length);
    const items=controls.map(n=>{
     const r=n.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
     return {label:n.id||n.textContent.trim(),left:r.left,right:r.right,top:r.top,bottom:r.bottom,
      hit:[x,r.left+2,r.right-2].every(at=>n.contains(document.elementFromPoint(at,y)))};
    });
    done({client:root.clientWidth,scroll:root.scrollWidth,scrollY,items});
   })));
   sweeps.push({stage,w,...check});
  }
 }
 function checkSweep(){
  assert.equal(sweeps.length,width!==280&&count===10?132:0);
  const issues=[];
  for(const {stage,w,client,scroll,scrollY,items} of sweeps){
   if(scrollY!==0)issues.push([stage,w,'returned to header',scrollY]);
   const middle=identity==='admissions'?['院校专业','志愿方案']:identity==='careers'?['找岗位','我的投递']:['高考志愿','招聘就业'];
   const brand=identity==='guest'?'高就':identity==='admissions'?'高就 · 高考志愿':'高就 · 招聘就业';
   const links=w<=760?[]:['首页',...middle,'生涯规划','成长规划','毕业选岗','我的'];
   assert.deepEqual(items.map(n=>n.label),[brand,...links,'identitySwitch','accountEntry']);
   if(scroll!==client||client>=w)issues.push([stage,w,client,scroll]);
   for(const [i,b] of items.entries()){
    if(!b.hit||b.left<0||b.left>=b.right||b.right>client||b.top<0||b.bottom<=b.top||b.bottom>height)
     issues.push([stage,w,b.label,b.left,b.right,client]);
    for(const a of items.slice(0,i)){
     if(a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom)issues.push([stage,w,a.label,b.label]);
    }
   }
  }
  assert.deepEqual(issues,[],'header must fit at mobile and desktop breakpoints');
 }
 async function verify(stage){
  const row=sheet.locator('.vs-main .vs-row[data-index="1"] .vs-year[data-level=group][data-year="2026"]');
  await row.waitFor();
  const size=await measure(row);
  const parts=await row.locator(':scope>span>b').allTextContents();
  const buttons=await nav.locator(':scope>button').evaluateAll(items=>items.map(n=>{
   const r=n.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
   return {label:n.getAttribute('aria-label')||n.textContent,active:n.getAttribute('aria-pressed'),
    inside:r.left>=0&&r.right<=document.documentElement.clientWidth&&r.top>=0&&r.bottom<=innerHeight,
    hit:n.contains(document.elementFromPoint(x,y))};
  }));
  const header=await pageFit();
  states.push({stage,buttons,parts,size,header});
  await shot(stage);
  assert.deepEqual(parts,['49人','644分','4212名','靠前217028名','644分','高244分']);
  assert.deepEqual(buttons.map(b=>b.label),['模拟填报','定制方案',list,'防掉档诊断']);
  assert.deepEqual(buttons.filter(b=>b.active==='true').map(b=>b.label),[list]);
  fits(header);
  assert(buttons.every(b=>b.inside&&b.hit),'all four navigation controls must be reachable');
  assert(size.scrollbar>0&&size.font>=16,'visible scrollbar and enforced text size');
  assert.deepEqual(size.escaped,[],'keep tab text and count inside the button');
  assert.deepEqual(size.split,[],'wrap a group value and its unit together');
  assert.equal(size.overflow,0);
  assert.deepEqual(await page.evaluate(k=>JSON.parse(window.localStorage.getItem(k)),key),plans);
 }
 await withBrowser.checkPage(ctx,page,errors,async()=>{
  page.setDefaultTimeout(site?45000:10000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400)errors.push([new URL(r.url()).pathname,r.status()])});
  await ctx.route('**/*',route=>{
   const req=route.request();
   if(req.method()!=='GET'||!req.url().startsWith(base)){errors.push('unexpected request '+req.method());return route.abort()}
   if(site)return route.continue();
   const file=path.resolve('dist',new URL(req.url()).pathname.slice(1)||'index.html');
   if(!file.startsWith(path.resolve('dist')+path.sep)||!fs.existsSync(file)){errors.push('file');return route.abort()}
   return route.fulfill({path:file});
  });
  await page.clock.setFixedTime(new Date('2026-12-31T02:00:00Z'));
  await page.goto(base+'#admissions/plans?view=sheet',{waitUntil:'domcontentloaded'});
  const radio=sheet.getByRole('radio',{name:'详细模式'});
  if(touch)await radio.tap();else await radio.check();
  await nav.evaluate(n=>n.scrollIntoView({block:'start',behavior:'instant'}));
  await verify('sheet');
  await click('模拟填报');
  await page.locator('[data-rec-search]').waitFor();
  assert.equal(await btn('模拟填报').getAttribute('aria-pressed'),'true');
  const header=await pageFit();
  states.push({stage:'simulation',header});
  fits(header);
  await sweep('simulation');
  await click(list);
  await sheet.locator('.vs-summary').waitFor();
  assert(await radio.isChecked());
  await nav.evaluate(n=>n.scrollIntoView({block:'start',behavior:'instant'}));
  await verify('returned');
  await sweep('returned');
  checkSweep();
  const annual=[];
  if(width===280&&count===10){
   const first=sheet.locator('.vs-main .vs-row[data-index="1"]');
   const expand=first.getByRole('button',{name:'已填专业1',exact:true});
   if(await expand.getAttribute('aria-expanded')!=='true'){
    if(touch)await expand.tap();else await expand.click();
   }
   for(const y of [2024,2025]){
    const row=first.locator('.vs-major-info .vs-year[data-year="'+y+'"]');
    await row.waitFor();
    const values=(await row.locator(':scope>span>b').allTextContents()).slice(1);
    assert.deepEqual(values,y===2024?['645分','2862名','靠前218378名','651分','高251分']:
     ['639分','3975名','靠前217265名','645分','高245分']);
    const size=await measure(row);
    assert(size.scrollbar>0&&size.font>=16&&size.overflow===0&&size.width>0);
    assert.deepEqual(size.split,[]);
    annual.push({values,size});
   }
   await first.locator('.vs-major-info .vs-year[data-year="2025"]').evaluate(n=>n.scrollIntoView({behavior:'instant',block:'center'}));
   await shot('major');
   states[2].annual=annual;
   assert.deepEqual(await page.evaluate(k=>JSON.parse(window.localStorage.getItem(k)),key),plans);
  }
  if(width===320&&count===44){
   // A scrollbar or an accessibility action can move the viewport without a
   // pointer/key event on the sheet. Do not reset that reading position.
   const later=sheet.locator('.vs-main .vs-row[data-index="10"]');
   const moved=await later.evaluateHandle(n=>{
    const state={ended:false};
    document.addEventListener('scrollend',e=>{state.ended=e.isTrusted},{once:true});
    n.scrollIntoView({block:'start',behavior:'instant'});
    return state;
   });
   try{await page.waitForFunction(s=>s.ended,moved)}finally{await moved.dispose()}
   const readPosition=()=>sheet.locator('.vs-main .vs-row[data-index="1"]').evaluate(n=>({
    firstBottom:n.getBoundingClientRect().bottom,scrollY
   }));
   const before=await readPosition();
   assert.ok(before.firstBottom<0&&before.scrollY>height,'reading beyond the first group');
   const turn=await rotateTo(page,height,width);
   const after=await readPosition();
   states[2].reading={before,turn,after};
   assert.deepEqual(turn,[height,width,1,true]);
   assert.ok(after.firstBottom<0&&after.scrollY>width,'resize must not return the reader to the first group');
   assert.deepEqual(await page.evaluate(k=>JSON.parse(window.localStorage.getItem(k)),key),plans);
  }
  const broken=states.filter(s=>s.size).concat(annual).flatMap(s=>s.size.brokenAmounts);
  assert.deepEqual(broken,[],'each number and its unit must stay together in group and major rows');
  assert.deepEqual(errors,[]);
 },{
  failure:e=>failure(name,e,states,()=>shot('failed')),
  record:()=>{
   if(output)fs.writeFileSync(path.join(output,name+'.json'),JSON.stringify({name,base,states,errors,sweeps}));
  },
 });
 console.log('PASS',name);
}
// Change the embedded viewport and the reading position in a single task.
// The browser delivers resize before the pending scroll event. Never wait for
// a desired button coordinate or dispatch synthetic visibility events.
async function pendingScroll(browser,width,height,scale,heading=''){
 const base='http://counts.test/',book=fixture(10);
 if(heading){
  const entries=book.plans.a.entries;
  book.plans.a.entries={e0:{...entries.e2,id:'e0',order:0,sheetPosition:1,adjustment:''}};
 }
 const ctx=await browser.newContext({viewport:{width:920,height:920},deviceScaleFactor:scale,
  hasTouch:true,serviceWorkers:'block',reducedMotion:'reduce',
  storageState:{cookies:[],origins:[{origin:new URL(base).origin,localStorage:[
   {name:'gaojiu:admissions-profile:1',value:JSON.stringify(profile)},{name:key,value:JSON.stringify(book)}
  ]}]}});
 const page=await ctx.newPage(),errors=[];
 page.setDefaultTimeout(10000);
 page.on('pageerror',error=>errors.push(error.message));
 const line=await withBrowser.checkPage(ctx,page,errors,async()=>{
  await page.clock.setFixedTime(new Date('2026-12-31T02:00:00Z'));
  await ctx.route('**/*',route=>{
   const req=route.request();
   if(req.method()!=='GET'||!req.url().startsWith(base)){errors.push('unexpected request '+req.method());return route.abort()}
   if(req.url()===base+'frame.html'){
    return route.fulfill({contentType:'text/html',body:'<!doctype html><iframe name="sheet" width="'+width+
     '" height="'+height+'" src="./index.html#admissions/plans?view=sheet"></iframe>'});
   }
   const file=path.resolve('dist',new URL(req.url()).pathname.slice(1));
   if(!file.startsWith(path.resolve('dist')+path.sep)||!fs.existsSync(file)){errors.push('unexpected file');return route.abort()}
   return route.fulfill({path:file});
  });
  await page.goto(base+'frame.html');
  const frame=page.frame({name:'sheet'});
  assert.ok(frame);
  const first=frame.locator('.vs-main .vs-row[data-index="1"] .vs-expand');
  await first.waitFor();
  if(heading){
   const title=frame.locator('.vs-heading');
   await title.waitFor();
   assert.match(await first.innerText(),/已填专业1/);
   const trace=await title.evaluateHandle(async (el,order)=>{
    const steps=[];
    const mark=(type,trusted=null)=>{
     const r=el.getBoundingClientRect();
     steps.push([type,trusted,innerWidth,innerHeight,scrollY,r.top,r.bottom,
      document.querySelector('.vs-nav').getBoundingClientRect().bottom]);
    };
    const w=innerWidth,h=innerHeight;
    const done=new Promise(resolve=>window.addEventListener('scrollend',e=>resolve(e.isTrusted),{once:true}));
    window.addEventListener('resize',e=>mark(e.type,e.isTrusted),{once:true});
    window.addEventListener('scroll',e=>mark(e.type,e.isTrusted),{once:true});
    scrollBy({top:el.getBoundingClientRect().top-55,behavior:'instant'});
    mark('reading');
    if(order==='settled')mark('scrollend',await done);
    frameElement.width=String(h);
    frameElement.height=String(w);
    mark('resized');
    return steps;
   },heading);
   await frame.waitForFunction(items=>items.some(i=>i[0]==='resize')&&items.some(i=>i[0]==='scroll'),trace);
   const steps=await trace.jsonValue();
   await trace.dispose();
   const initial=[['reading',null,width,height]],end=[['resized',null,height,width],['resize',true,height,width]];
   const order=heading==='pending'?[...initial,...end,['scroll',true,height,width]]:
    [...initial,['scroll',true,width,height],['scrollend',true,width,height],...end];
   assert.deepEqual(steps.map(s=>s.slice(0,4)),order);
   const prior=steps.find(s=>s[0]==='resized');
   const final=await title.evaluate(el=>{
    const r=el.getBoundingClientRect();
    return [scrollY,r.top,r.bottom,document.querySelector('.vs-nav').getBoundingClientRect().bottom];
   });
   assert.ok(Math.abs(steps[0][5]-55)<=1&&steps[0][5]>=steps[0][7]&&prior[5]>=prior[7],
    'reader is looking at the heading both before and just after reflow');
   assert.ok(final[1]>=final[3]&&final[2]<=width&&Math.abs(final[0]-prior[4])<=1,
    'rotation must not scroll the visible title behind the tabs');
   assert.deepEqual(await frame.evaluate(k=>JSON.parse(localStorage.getItem(k)),key),book);
   assert.deepEqual(errors,[]);
   return ['HEADING',width,height,scale,heading,JSON.stringify({steps,final})];
  }
  const later=frame.locator('.vs-main .vs-row[data-index="10"]');
  await later.waitFor();
  const trace=await later.evaluateHandle(row=>{
   const opening=document.querySelector('.vs-main .vs-row[data-index="1"] .vs-expand');
   const steps=[];
   const mark=e=>steps.push([e.type,e.isTrusted,innerWidth,innerHeight,scrollY,
    opening.getBoundingClientRect().bottom,row.getBoundingClientRect().top]);
   window.addEventListener('resize',mark,{once:true});
   window.addEventListener('scroll',mark,{once:true});
   const w=innerWidth,h=innerHeight;
   row.scrollIntoView({behavior:'instant',block:'center'});
   steps.push(['reading',null,w,h,scrollY,opening.getBoundingClientRect().bottom,row.getBoundingClientRect().top]);
   frameElement.width=String(h);
   frameElement.height=String(w);
   // Resolve the new inner viewport now, before the queued scroll is processed.
   steps.push(['resized',null,innerWidth,innerHeight,scrollY,opening.getBoundingClientRect().bottom,row.getBoundingClientRect().top]);
   return steps;
  });
  await frame.waitForFunction(s=>s.length===4,trace);
  const steps=await trace.jsonValue();
  await trace.dispose();
  assert.deepEqual(steps.map(s=>s.slice(0,4)),[
   ['reading',null,width,height],['resized',null,height,width],['resize',true,height,width],['scroll',true,height,width]
  ]);
  assert.ok(steps[0][5]<0,'reading the tenth group before resize');
  const bottom=await first.evaluate(n=>n.getBoundingClientRect().bottom);
  assert.ok(bottom<0,'pending scroll must not jump back to group one '+JSON.stringify({bottom,steps}));
  assert.deepEqual(await frame.evaluate(k=>JSON.parse(localStorage.getItem(k)),key),book);
  assert.deepEqual(errors,[]);
  return ['RESIZE',width,height,scale,JSON.stringify(steps)];
 });
 console.log(...line);
}

async function sameFrame(browser){
 const failures=[];
 for(const target of [[360,640,2],[390,844,1],[320,301,1],
  [360,640,1,'pending'],[360,640,2,'pending'],[360,640,1,'settled'],[360,640,2,'settled'],
  // Cross the header breakpoint in both directions while reading the tenth
  // group. A scrollbar move to the title must also survive the reflow.
  [1024,1120,1],[1041,1040,2],[1040,1041,1],[1120,1024,2],
  [1041,1040,1,'pending'],[1041,1040,2,'pending'],[1041,1040,1,'settled'],[1041,1040,2,'settled']]){
  try{await pendingScroll(browser,...target)}
  catch(e){console.error('FAIL pending scroll',...target,e.message);failures.push(target)}
 }
 assert.deepEqual(failures,[],'reading position across same-frame resizes');
}

async function run({site,output}={}){
 if(site)assert(['https://139.199.78.12/zhaopin/','https://tanghongliang1024-boop.github.io/zhaopin/'].includes(site));
 if(output)fs.mkdirSync(output,{recursive:true});
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||(process.platform==='win32'?'chrome':undefined),
  ignoreDefaultArgs:['--hide-scrollbars'],args:['--blink-settings=minimumFontSize=16']});
 await withBrowser(browser,async()=>{
  for(const w of [280,320])for(const touch of [false,true])for(const n of [10,44,45])await check(browser,{site,output},w,touch,n);
  for(const id of ['guest','admissions','careers'])for(const touch of [false,true])await check(browser,{site,output},761,touch,10,id);
  if(!site)await sameFrame(browser);
  if(!site&&!output)await require('./fixtures/admissions-closing.cjs')(browser,[
   ['counts',b=>check(b,{},280,false,10)],
   ['resize',b=>pendingScroll(b,1041,1040,2)],
   ['heading',b=>pendingScroll(b,1041,1040,1,'pending')],
  ]);
 });
}
module.exports=run;
module.exports.sameFrame=sameFrame;
if(require.main===module)run({site:process.env.COUNT_SITE,output:process.env.COUNT_EVIDENCE})
 .catch(e=>{console.error(e);process.exitCode=1});
