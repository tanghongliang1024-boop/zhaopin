'use strict';
// Keep the actual 2024/2025 shards. Only their order relative to a physical press is controlled.
const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const dest=process.env.RESULT_EVIDENCE;
const base='http://result-press.test/';
const law='whu-whu-plan-18-2026-da39a3-15';
const profile={province:'湖南',year:'2026',batch:'本科批',examType:'普通类',track:'新高考选科',
 subjects:['物理','化学','生物'],score:'600',rank:'18876',scoreMode:'estimate'};
const button=(where,name)=>where.getByRole('button',{name,exact:true});

async function verifySheet(page){
 const picker=page.locator('.md-picker[open]');
 const selected=picker.locator('.md-card').filter({has:page.locator('.md-add[aria-pressed=true]')});
 assert.equal(await selected.count(),1);
 assert.equal(await selected.locator('.md-name strong').innerText(),'法学');
 await button(picker,'保存志愿').click();
 await button(page.locator('.rec-saved'),'查看志愿表').click();
 await page.reload({waitUntil:'domcontentloaded'});
 const sheet=page.locator('.vs-sheet');
 await sheet.getByRole('radio',{name:'详细模式'}).check();
 const expand=button(sheet,'已填专业1');
 if(await expand.getAttribute('aria-expanded')!=='true')await expand.click();
 const details=sheet.locator('.vs-major-info');
 await details.first().waitFor();
 assert.equal(await details.count(),1);
 assert.equal((await details.locator('h4').innerText()).trim(),'法学');
 assert.match(await sheet.innerText(),/武汉大学.*107/);
}

async function scenario(browser,{width,touch,prior,action,timing}){
 const key=[width,touch?'touch':'mouse',prior?'rank':'default',action,timing].join('-');
 const ctx=await browser.newContext({viewport:{width,height:width===320?592:812},hasTouch:touch,
   isMobile:touch,serviceWorkers:'block',reducedMotion:'reduce'});
 const page=await ctx.newPage(),errors=[],trace=[],packets=new Set();
 page.on('pageerror',e=>errors.push(e.message));
 page.setDefaultTimeout(8500);
 let release;
 const gate=new Promise(resolve=>{release=resolve});
 await page.route('**/*',async r=>{
   const req=r.request(),u=new URL(req.url());
   if(req.method()!=='GET'||!u.href.startsWith(base)){errors.push(req.method()+' '+u.origin);return r.abort()}
   const file=path.join(width===1280?'.':'dist',u.pathname.slice(1)||'index.html');
   if(!fs.existsSync(file)||!fs.statSync(file).isFile()){errors.push(file);return r.abort()}
   const match=/province-43-admission-(202[45])-01\.json$/.exec(u.pathname);
   if(match){packets.add(match[1]);await gate}
   return r.fulfill({path:file});
 });
 await page.addInitScript(p=>{const name='gaojiu:admissions-profile:1';
   if(!localStorage.getItem(name))localStorage.setItem(name,JSON.stringify(p));
 },profile);
 const shot=async name=>{if(dest)await page.screenshot({path:path.join(dest,key+'-'+name+'.png')})};
 const cdp=await ctx.newCDPSession(page);
 const sample=async label=>{
   const value=await page.evaluate(label=>{
     const t=window.resultTest,b=t.button,r=b.getBoundingClientRect();
     return {label,top:r.top,attached:b.isConnected,hit:b.contains(document.elementFromPoint(t.x,t.y)),scrollY,
       cards:document.querySelectorAll('.rec-results > .rec-card').length,
       loading:document.querySelectorAll('.rec-fetch').length,events:t.events};
   },label);
   trace.push(value);return value;
 };
 const more=page.locator('.rec-results > button');
 const card=page.locator('article[data-plan="'+law+'"]');
 const count=page.locator('.rec-results > .rec-card');
 const ready=()=>page.waitForFunction(prior=>!document.querySelector('.rec-fetch')&&
   (!prior||document.querySelector('.rf-rank-status[data-state=done]')),prior);
 try{
   await page.goto(base+'#admissions/plans',{waitUntil:'domcontentloaded'});
   await page.getByRole('combobox',{name:'推荐模式'}).selectOption('专业');
   await page.locator('[data-rec-search]').fill('法学');
   if(prior)await page.getByRole('combobox',{name:'排序',exact:true}).selectOption('优先去年同位次可录取');
   await more.waitFor();
   assert.equal(await more.innerText(),'显示更多');
   assert.equal(await count.count(),6);
   if(action!=='more'){await more.click();await card.waitFor();assert.equal(await count.count(),12)}
   if(timing==='early'){release();await ready()}
   const target=action==='more'?more:action==='source'?card.locator('summary').filter({hasText:'查看计划与来源'}):button(card,'加入志愿表');
   assert.equal(await target.count(),1);
   const {x,y}=await target.evaluate(b=>{
     b.scrollIntoView({block:'center',behavior:'instant'});
     const r=b.getBoundingClientRect();
     const t=window.resultTest={button:b,events:[],x:r.left+r.width/2,y:r.top+r.height/2};
     for(const k of ['pointerdown','pointerup','pointercancel','click']){
       window.addEventListener(k,e=>t.events.push({type:k,control:e.target.className,hit:b.contains(e.target),trusted:e.isTrusted}),
        {capture:true,once:true});
     }
     return {x:t.x,y:t.y};
   });
   assert.ok((await sample('pre')).hit,'button initially hittable');
   if(touch)await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
   else{await page.mouse.move(x,y);await page.mouse.down()}
   const down=await sample('down');
   assert.ok(down.events.some(e=>e.type==='pointerdown'&&e.hit&&e.trusted));
   if(timing!=='early'){
     assert.ok(down.loading>0);
     if(timing==='leave'||timing==='home'){
       assert.equal(touch,false);
       await page.mouse.wheel(0,-580);
       await page.waitForFunction(old=>scrollY<=old-350,down.scrollY);
       const away=await sample('moved');
       assert.ok(!away.hit&&away.top>down.top+300,'wheel moved away before data arrived');
       if(timing==='home'){
         await page.keyboard.press('Home');
         await page.waitForFunction(()=>scrollY===0);
       }
     }
     release();await ready();
   }
   assert.deepEqual([...packets].sort(),['2024','2025']);
   const during=await sample('ready');
   await shot('ready');
   if(touch){
     await cdp.send('Input.dispatchTouchEvent',{type:timing==='cancel'?'touchCancel':'touchEnd',touchPoints:[]});
   }else{
     if(timing==='cancel')await page.mouse.move(2,2);
     await page.mouse.up();
   }
   const end=await sample('released');
   if(timing==='cancel'||timing==='leave'||timing==='home'){
     if(timing==='leave')assert.ok(!during.hit&&Math.abs(during.top-down.top)>250,'a reranked card may move in either direction');
     if(timing==='home')assert.ok(!during.hit&&during.scrollY===0&&end.scrollY===0,'respect a deliberate return to the top');
     assert.ok(!end.events.some(e=>e.type==='click'&&e.hit),'no click on cancelled press');
     assert.equal(end.cards,down.cards);
     assert.equal(await page.locator('dialog[open],.rec-results details[open],.rec-saved').count(),0);
   }else{
     assert.ok(end.events.some(e=>e.type==='click'&&e.hit&&e.trusted),'the intended button must receive the real click');
     assert.ok(during.attached&&during.hit&&Math.abs(during.top-down.top)<=1,'late results displaced a press');
     if(action==='more'){
       assert.equal(end.cards,12);
       assert.equal(await card.count(),1);
       assert.equal(await count.nth(6).locator('h3').evaluate(el=>el===document.activeElement),true);
     }else if(action==='source'){
       assert.equal(await card.locator('details[open]').count(),1);
       assert.equal(await page.locator('.rec-results details[open]').count(),1);
       assert.equal(await page.locator('dialog[open]').count(),0);
     }else{
       await verifySheet(page);
     }
   }
   if(action!=='add'||timing==='cancel'||timing==='leave'||timing==='home'){
     await ready();
     if(prior){
       const sorted=await count.evaluateAll(es=>es.map(e=>[e.dataset.plan,
         Array.from(e.querySelectorAll(':scope > .rec-basis')).filter(p=>p.innerText.startsWith('上年位次')).length]));
       assert.equal(sorted.length,end.cards);
       assert.ok(sorted.every(([,n])=>n===1),'apply the delayed ranking once');
       trace.push({sorted});
     }
   }
   await shot('result');
   assert.deepEqual(errors,[]);
   console.log('PASS',key);
 }catch(e){
   await shot('failed').catch(()=>{});
   console.error('FAIL',key,e.message,errors);
   process.exitCode=1;
 }finally{
   release();
   if(dest)fs.writeFileSync(path.join(dest,key+'.json'),JSON.stringify({trace,errors,packets:[...packets]}));
   await ctx.close();
 }
}

(async()=>{
 if(dest)fs.mkdirSync(dest,{recursive:true});
 const cases=[];
 for(const width of [320,375,1280])for(const touch of [true,false])for(const prior of [false,true]){
   for(const action of ['more','add']){
     for(const timing of ['early','late'])cases.push({width,touch,prior,action,timing});
     if(width===375){
       cases.push({width,touch,prior,action,timing:'cancel'});
       if(!touch)for(const timing of ['leave','home'])cases.push({width,touch,prior,action,timing});
     }
   }
   if(width===375)cases.push({width,touch,prior,action:'source',timing:'late'});
 }
 assert.equal(cases.length,68);
 const browser=await chromium.launch({channel:'chrome'});
 try{for(const opts of cases)await scenario(browser,opts)}
 finally{await browser.close()}
})()
