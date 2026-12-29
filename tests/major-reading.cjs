'use strict';
const reportFailure=require('./report-admissions-failure.cjs');
// Timing is controlled by the withheld admission shard. Only the browser reads the app.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const profile={province:'湖南',year:'2026',examType:'普通类',batch:'本科批',track:'新高考选科',
 subjects:['物理','化学','生物'],scoreMode:'estimate',score:'600',rank:'18876'};
const site='http://reading.test/';
const cases=[
 {group:'213',name:'药学',reading:2026,late:2024,cell:0,expected:'2人'},
 {group:'107',name:'法学',reading:2025,late:2024,cell:1,expected:'647分'},
 {group:'107',name:'法学',reading:2024,late:2025,cell:1,expected:'653分'},
 {group:'107',name:'法学',reading:2024,late:2025,cell:2,expected:'1958名',action:'away'},
 ...[2024,2025].map(late=>({group:'213',name:'药学',reading:2026,late,action:'press'})),
 {group:'213',name:'药学',reading:2026,late:2025,action:'cancel'},
 ...[2024,2025].flatMap(late=>['press','drag','selected'].map(action=>({
  group:'107',name:'法学',reading:late===2024?2025:2024,late,cell:2,expected:late===2024?'2614名':'1958名',action
 }))),
 {school:'山东理工大学',group:'105',name:'土木工程（建筑工程方向）',reading:2026,late:2024,cell:1,expected:'509分',action:'drag',
  line:['2026','2人','509分','93013名','靠后74137名','509分','低91分']},
 {school:'青岛农业大学',group:'101',name:'园艺（含创新实验班）',reading:2026,late:2025,cell:1,expected:'472分',action:'drag',
  line:['2026','2人','472分','138685名','靠后119809名','472分','低128分']},
];
const touches=[2024,2025].flatMap(late=>[
 {group:'213',name:'药学',reading:2026,late,action:'touch'},
 {group:'107',name:'法学',reading:late===2024?2025:2024,late,action:'touch'}
]);
const readText=page=>page.evaluate(()=>getSelection().toString().replace(/\s/g,''));
const button=(area,name)=>area.getByRole('button',{name,exact:true});
async function probe(browser,[width,height],{group,name,reading,late,cell,expected,action='read',school='武汉大学',line}){
 const ctx=await browser.newContext({viewport:{width,height},hasTouch:action==='touch',serviceWorkers:'block',reducedMotion:'reduce'});
 const page=await ctx.newPage(),errors=[],key=[width,action,group,reading,late].join('-');
 const destination=process.env.READING_EVIDENCE;
 async function capture(stage){
  if(!destination)return;
  fs.mkdirSync(destination,{recursive:true});
  await page.screenshot({path:path.join(destination,key+'-'+stage+'.png')});
 }
 let release,blocked=0;
 const gate=new Promise(resolve=>{release=resolve});
 page.setDefaultTimeout(7500);
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url());
  const file=path.join('dist',url.pathname.slice(1)||'index.html');
  if(!url.href.startsWith(site)||request.method()!=='GET'||!fs.existsSync(file)||!fs.statSync(file).isFile()){
   errors.push(request.method()+' '+url.pathname);return route.abort();
  }
  if(url.pathname.endsWith('/province-43-admission-'+late+'-01.json')){
   blocked++;await gate;
  }
  await route.fulfill({path:file});
 });
 await page.addInitScript(value=>localStorage.setItem('gaojiu:admissions-profile:1',JSON.stringify(value)),profile);
 try{
  await page.goto(site+'#admissions/plans');
  await page.locator('[data-rec-search]').fill(school);
  const initial=school==='武汉大学'?'213':group;
  const trigger=page.locator('.rec-card .rec-expand[data-group="'+initial+'"]');
  await trigger.click();
  const dialog=page.getByRole('dialog',{name:'可填专业'});
  if(group!==initial)await dialog.getByRole('tab',{name:/107/}).click();
  const major=dialog.locator('.md-card').filter({hasText:name});
  const history=dialog.locator('.md-history');
  const row=year=>major.locator('.md-year[data-level="major"][data-year="'+year+'"]');
  const value=row(reading).locator('span b').nth(cell||0);
  const picked=major.locator('.md-add');
  const releaseAndCheck=async()=>{
   assert.ok(blocked>0,'the second year must be withheld');
   assert.match(await history.innerText(),/查询历年专业记录中/);
   await capture('before');
   release();
   await history.filter({hasText:'无确切记录显示'}).waitFor();
   await capture('after');
  };
  await value.waitFor();
  if(action==='selected'){
   await button(major,'加入志愿表').click();
   await button(major,'专业1').waitFor();
  }
  if(action==='press'||action==='cancel'||action==='touch'){
   await picked.evaluate(el=>el.scrollIntoView({block:'center'}));
   const box=await picked.boundingBox();assert.ok(box);
   const point={x:box.x+box.width/2,y:box.y+box.height/2};
   const hit=()=>picked.evaluate((el,p)=>el.contains(document.elementFromPoint(p.x,p.y)),point);
   assert.ok(await hit(),'button reachable before press');
   const touch=action==='touch'?await ctx.newCDPSession(page):null;
   if(touch)await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
   else{await page.mouse.move(point.x,point.y);await page.mouse.down()}
   await releaseAndCheck();
   assert.ok(await hit(),'same button under pointer after response');
   if(action==='cancel')await page.mouse.move(point.x,point.y-box.height);
   if(touch){
    await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await button(major,'专业1').waitFor();
   }else await page.mouse.up();
   assert.equal(await picked.getAttribute('aria-pressed'),String(action!=='cancel'),'one trusted click');
   assert.equal(await button(dialog,'保存志愿').isEnabled(),action!=='cancel');
  }else{
   await value.evaluate(el=>el.scrollIntoView({block:'center'}));
   const box=await value.boundingBox();assert.ok(box);
   const top=box.y+box.height/2;
   await page.mouse.move(box.x+.1,top);await page.mouse.down();
   if(action==='drag'){
    await page.mouse.move(box.x+box.width*.55,top,{steps:5});
    assert.notEqual(await readText(page),'','drag started on the target value');
    await releaseAndCheck();
   }
   await page.mouse.move(box.x+box.width-.1,top,{steps:9});await page.mouse.up();
   assert.equal(await readText(page),expected,action==='drag'?'same text after finishing drag':'real text selection before response');
   const surface=dialog.locator('.md-body');
   const hit=()=>value.evaluate(el=>{
    const b=el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));
   });
   if(action==='away'){
    assert.ok(await surface.evaluate(el=>el.scrollTop>0),'room for a user scroll');
    await page.mouse.wheel(0,-3000);
    await page.waitForFunction(()=>document.querySelector('.md-body')?.scrollTop===0);
    assert.equal(await hit(),false,'the user scrolled away');
   }
   if(action!=='drag')await releaseAndCheck();
   if(action==='away'){
    assert.equal(await surface.evaluate(el=>el.scrollTop),0,'no forced return to the previous reading');
    assert.equal(await hit(),false);
   }else{
    assert.ok(await hit(),'selected value still in the scrollable window');
    assert.ok(Math.abs((await value.boundingBox()).y-box.y)<=1,'reading position preserved');
   }
   assert.equal(await readText(page),expected,'reading '+reading+' interrupted by '+late);
   assert.equal(await value.evaluate(el=>el.contains(getSelection().anchorNode)&&el.contains(getSelection().focusNode)),true);
  }
  assert.equal(await major.count(),1);
  const table=await major.locator('.md-year').evaluateAll(rows=>rows.map(r=>[r.dataset.year,...[...r.querySelectorAll(':scope > span b')].map(b=>b.innerText.replace(/\s/g,''))]));
  const blank=['2026','2人','—','—','—','—','—'];
  if(line)assert.deepEqual(table[0],line);
  else assert.deepEqual(table,group==='213'?[blank]:[blank,
   ['2025','5人','647分','2614名','靠前16262名','653分','高53分'],
   ['2024','5人','653分','1958名','靠前16918名','658分','高58分']]);
  if(!['press','selected','touch'].includes(action))await button(major,'加入志愿表').click();
  await button(major,'专业1').waitFor();
  await button(dialog,'保存志愿').click();
  await button(page.locator('.rec-saved'),'查看志愿表').click();
  const sheet=page.locator('.vs-sheet');
  await sheet.getByRole('radio',{name:'详细模式'}).check();
  const expand=button(sheet,'已填专业1');
  if(await expand.getAttribute('aria-expanded')!=='true')await expand.click();
  await sheet.locator('.vs-major-info').filter({hasText:name}).waitFor();
  assert.equal(await sheet.locator('.vs-major-info').count(),1);
  assert.deepEqual(errors,[]);
  console.log('PASS',key,'选取',expected||action,'返回',late,'保存',name);
 }catch(e){
  await reportFailure(key,e,errors,()=>capture('failure'));
 }finally{release();await ctx.close()}
}
(async()=>{
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||(process.platform==='win32'?'chrome':undefined)});
 try{
  const scenarios=[];
  for(const size of [[1280,820],[375,812],[320,568]]){
   for(const item of cases)scenarios.push([size,item]);
   if(size[0]!==1280)for(const item of touches)scenarios.push([size,item]);
  }
  assert.equal(scenarios.length,53);
  for(const [size,item] of scenarios)await probe(browser,size,item);
 }
 finally{await browser.close()}
})();
