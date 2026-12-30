'use strict';
const reportFailure=require('./report-admissions-failure.cjs');
// Keep the actual 2024/2025 shards. Only their order relative to a physical press is controlled.
const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const dest=process.env.RESULT_EVIDENCE;
const base='http://result-press.test/';
const law='whu-whu-plan-18-2026-da39a3-15';
// 专业优先的“法学”关键字包含相关方向。#413 的湘南学院法学在两种顺序下都为第 13 项。
const xiangnanLaw='invschool-eab2e28847fa3bca-10';
const lawCount=13;
async function verifyLawResults(cards,ranked){
 const ids=await cards.evaluateAll(es=>es.map(el=>el.dataset.plan));
 assert.equal(ids.length,lawCount,'all keyword results after 显示更多');
 assert.equal(new Set(ids).size,lawCount,'every visible plan is distinct');
 assert.ok(ids.every(Boolean),'no missing plan identifiers');
 assert.equal(ids[ranked?10:8],law,'WHU 107 law is eleventh by prior rank or ninth by default');
 assert.equal(ids.at(-1),xiangnanLaw,'湘南学院法学 in the last position');
}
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

// Focus alone can be outside the viewport when the same pagination button is reused.
async function expectHeading(cards,index){
 const heading=cards.nth(index).locator('h3');
 assert.ok(await heading.evaluate(el=>{
   const r=el.getBoundingClientRect();
   return document.activeElement===el&&r.height>0&&
     [r.top+2,r.top+r.height/2,r.bottom-2].every(y=>el.contains(document.elementFromPoint(r.left+r.width/2,y)));
 }),'first new heading must have visible focus outside both fixed navigation bars');
}

// On the initial list these plans are adjacent. Priority moves 36 to #4 and
// 37 out of the first 18. An open source stays readable until the user closes it.
async function tabTo(page,target){
 // Use actual browser keyboard navigation for the final focus move.
 await target.focus();
 await page.keyboard.press('Shift+Tab');
 assert.ok(await target.evaluate(b=>b!==document.activeElement));
 await page.keyboard.press('Tab');
 assert.ok(await target.evaluate(b=>b===document.activeElement));
}
async function holdSpace(page,target,repeat){
 await page.keyboard.down('Space');
 assert.ok(await target.evaluate(b=>b===document.activeElement&&b.matches(':active')));
 if(repeat)await page.keyboard.down('Space');
}
async function releaseSpace(page,cancel){
 if(cancel)await page.keyboard.press('Tab');
 await page.keyboard.up('Space');
}

async function sourceAtBoundary({page,touch,keyboard,sourceId,timing,release24,release25,packets,trace,shot,ready,cdp}){
 const cards=page.locator('.rec-results > .rec-card');
 const id=n=>'univ-4153010673-2026-18-'+n;
 const target=page.locator('article[data-plan="'+id(sourceId)+'"]');
 const summary=target.locator('summary').filter({hasText:'查看计划与来源'});
 const details=target.locator('details').filter({has:page.locator('summary').filter({hasText:'查看计划与来源'})});
 const total=page.locator('.rec-total');
 const order=async()=>{
   const ids=await cards.evaluateAll(es=>es.map(e=>e.dataset.plan));
   assert.equal(ids.length,18);
   assert.equal(ids[3],id(36),'生物育种科学 reaches fourth place');
   assert.ok(!ids.includes(id(37)),'电子信息工程 leaves the current page');
   assert.equal(new Set(ids).size,18);
   trace.push({sorted:ids});
 };
 await page.getByRole('combobox',{name:'排序',exact:true}).selectOption('优先去年同位次可录取');
 await page.locator('.rf-rank-status[data-state=loading]').waitFor();
 await button(page,'显示更多').click();
 assert.equal(await cards.count(),18);
 await expectHeading(cards,6);
 assert.equal(await cards.nth(6).getAttribute('data-plan'),id(36));
 assert.equal(await cards.nth(7).getAttribute('data-plan'),id(37));
 assert.match(await target.innerText(),sourceId===36?/生物育种科学/:/电子信息工程/);
 const noYear=year=>page.waitForFunction(y=>![...document.querySelectorAll('article .rec-fetch')].some(n=>n.innerText.includes(y)),String(year));
 if(timing==='first24'){
   release24();await noYear(2024);
   assert.ok(await target.locator('.rec-fetch').filter({hasText:'2025'}).count());
 }
 if(keyboard)await tabTo(page,summary);
 const {x,y}=await summary.evaluate(e=>{
   e.scrollIntoView({block:'center',behavior:'instant'});
   const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
   window.proofTest={top:r.top,summary:e,clicks:[],events:[]};
   for(const k of ['keydown','focusout','keyup','click']){
     e.addEventListener(k,ev=>window.proofTest.events.push([ev.type,ev.isTrusted,ev.key,ev.repeat]));
   }
   e.addEventListener('keydown',ev=>{window.proofTest.down=ev.key===' '&&ev.isTrusted},{once:true});
   e.addEventListener('pointerdown',event=>{window.proofTest.down=event.isTrusted&&event.isPrimary},{once:true});
   e.addEventListener('click',event=>window.proofTest.clicks.push(event.isTrusted));
   return {x,y};
 });
 const snap=async label=>{
   const v=await page.evaluate(({x,y,label})=>{
     const {top,summary:b,clicks}=window.proofTest;
     return {label,top,now:b.getBoundingClientRect().top,hit:b.contains(document.elementFromPoint(x,y)),connected:b.isConnected,
       state:b.parentElement.open,clicks,text:b.parentElement.innerText,events:window.proofTest.events};
   },{x,y,label});
   trace.push(v);return v;
 };
 const read=async()=>{
   const state=await snap('open');
   assert.ok(state.connected&&state.state,'the first click must leave the original source open and attached');
   assert.deepEqual(state.clicks,[true]);
   assert.equal(state.text.includes('收起来源后按上年位次更新排序'),sourceId===37&&!completed);
   assert.match(state.text,sourceId===36?/农学院.*090116/:/信息学院.*080701/);
   assert.ok(state.text.includes('分专业表第 '+sourceId+' 条'));
   assert.equal(await page.locator('.rec-results details[open]').count(),1);
   assert.ok(await details.locator('p').first().evaluate(el=>{
     const r=el.getBoundingClientRect();
     return r.height>0&&el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
   }),'first paragraph is visible before any scrolling or focus helper');
   await shot('open');
 };
 const deliver=async()=>{
   release25();
   await page.locator('.rf-rank-status[data-state=done]').waitFor();
   release24();await ready();
   assert.deepEqual([...packets].sort(),['2024','2025']);
 };
 const completed=timing==='opened'||timing==='closed';
 if(keyboard)await holdSpace(page,summary,timing==='first24');
 else if(touch)await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
 else{await page.mouse.move(x,y);await page.mouse.down()}
 assert.equal(await page.evaluate(()=>window.proofTest.down),true);
 assert.equal(await page.locator('.rf-rank-status[data-state=loading]').count(),1);
 if(!completed)await deliver();
 const held=await snap('held');
 if(keyboard){
   await releaseSpace(page,timing==='cancel');
   const {events}=await snap('space-up');
   assert.deepEqual(events[0],['keydown',true,' ',false]);
   if(timing==='first24')assert.deepEqual(events[1],['keydown',true,' ',true]);
   if(timing!=='cancel'){
     assert.deepEqual(events.filter(([k])=>k!=='focusout'&&k!=='keydown').map(e=>e.slice(0,2)),[['keyup',true],['click',true]]);
     assert.ok(!events.slice(0,events.findIndex(e=>e[0]==='click')).some(e=>e[0]==='focusout'));
   }
 }
 assert.ok(held.connected&&held.hit&&Math.abs(held.top-held.now)<=1,'pressed summary stays visible');
 if(!keyboard&&touch)await cdp.send('Input.dispatchTouchEvent',{type:timing==='cancel'?'touchCancel':'touchEnd',touchPoints:[]});
 else if(!keyboard){
   if(timing==='cancel')await page.mouse.move(2,2);
   await page.mouse.up();
 }
 if(timing==='cancel'){
   assert.deepEqual((await snap('cancelled')).clicks,[]);
 }else{
   await read();
   if(timing==='change'){
     await page.locator('[data-rec-search]').fill('法学');
     await page.locator('.rf-rank-status[data-state=done]').waitFor();
     assert.equal(await target.count(),0);
     assert.equal(await cards.count(),6);
     assert.equal(await page.locator('.rec-results details[open]').count(),0);
     return;
   }
   if(timing==='opened'){
     await deliver();
     const pending=await snap('reading');
     assert.ok(pending.connected&&pending.state,'a late rank cannot evict a source after the completed click');
     assert.deepEqual(pending.clicks,[true]);
     assert.match(pending.text,/收起来源后按上年位次更新排序/);
     assert.ok(await details.locator('p').first().evaluate(el=>{
       const r=el.getBoundingClientRect();
       return r.height>0&&el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
     }),'the source paragraph remains readable while ranking is deferred');
     await shot('reading');
   }
   if(keyboard)await page.keyboard.press('Space');
   else if(touch)await summary.tap();else await summary.click();
   assert.deepEqual((await snap('closed')).clicks,[true,true]);
   if(timing==='closed')await deliver();
 }
 if(sourceId===37)await target.waitFor({state:'detached'});
 await order();
 assert.doesNotMatch(await page.locator('.rf-rank-status').innerText(),/收起来源后/);
 assert.equal(await page.locator('.rec-results details[open],.rec-saved,dialog[open]').count(),0);
 if(timing!=='cancel'){
   const where=sourceId===37?total:summary;
   assert.ok(await where.evaluate(el=>{
     const r=el.getBoundingClientRect();
     return el===document.activeElement&&el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
   }),'closing returns visible focus to count or original source');
 }
}

// The summary alone may stay focused while the fixed footer covers all source links.
async function readingLinks({page,card,inside,timing,fast,touch,release24,release25,trace,shot,ready}){
 const picker=page.locator('.md-picker[open]');
 const selected=picker.locator('.md-card').filter({has:page.locator('.md-add[aria-pressed=true]')});
 const target=inside?selected:card;
 const activate=async el=>touch?el.tap():el.click();
 if(inside)await activate(button(card,'加入志愿表'));
 const summary=target.locator('summary').filter({hasText:'查看计划与来源'});
 const frames=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
 const state=async label=>{
   await frames();
   const s=await summary.evaluate((el,label)=>{
     const details=el.parentElement,link=details.querySelector('a[href]'),body=el.closest('.md-body');
     const hit=(e,r,f)=>e.contains(document.elementFromPoint(r.left+r.width*f,r.top+r.height/2));
     const rects=[...link.getClientRects()];
     const hits=rects.map(r=>[.12,.35,.5,.75,.9].map(f=>hit(link,r,f)));
     const box=body?.getBoundingClientRect(),b=el.getBoundingClientRect();
     return {label,open:details.open,focus:document.activeElement===el,header:hit(el,b,.5),
       first:link.innerText,source:details.innerText.includes('whu-plan-18-2026-da39a3.json / list[14]'),
       hits,top:b.top,rows:rects.map(r=>[r.top,r.bottom]),scroll:body?body.scrollTop:scrollY,
       bounds:box?[box.top,box.bottom]:[0,innerHeight]};
   },label);
   trace.push(s);return s;
 };
 const readable=s=>{
   assert.ok(s.open&&s.focus&&s.header&&s.source,JSON.stringify(s));
   assert.match(s.first,/武汉大学本科招生网/);
   assert.ok(s.hits[0]?.every(Boolean),'the first source line must remain clickable, '+JSON.stringify(s));
 };
 await activate(summary);
 const initial=await state('before');
 assert.ok(initial.open&&initial.header&&initial.focus&&initial.source);
 if(timing==='closed')await activate(summary);
 let moved;
 if(timing==='away'){
   const box=await summary.boundingBox();
   await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
   await page.mouse.wheel(0,inside?1800:-12000);
   await page.waitForFunction(inside=>{
     const b=document.querySelector('.md-picker .md-body');
     return inside?b.scrollTop>=b.scrollHeight-b.clientHeight-1:scrollY===0;
   },inside);
   moved=await state('away');
   assert.ok(!moved.header&&moved.open&&Math.abs(moved.scroll-initial.scroll)>100);
 }
 const changes=[];
 for(const year of [fast,fast===2024?2025:2024]){
   if(year===2024)release24();else release25();
   const score=target.locator('.score-year[data-level=major][data-year="'+year+'"]');
   await score.waitFor({state:'attached'});
   const values=(await score.locator(':scope > span > b').allTextContents()).map(x=>x.replace(/\s/g,''));
   assert.deepEqual(values,year===2024?['5人','653分','1958名','靠前16918名','658分','高58分']:
     ['5人','647分','2614名','靠前16262名','653分','高53分']);
   changes.push(await state('loaded'+year));
   await shot('loaded'+year);
 }
 await ready();
 if(timing==='read'){
   for(const s of [initial,...changes])readable(s);
   // Use native input at the previously exposed link. Suppress the outbound navigation only.
   const point=await summary.evaluate(el=>{
     const link=el.parentElement.querySelector('a[href]'),r=link.getClientRects()[0];
     window.sourceActivation=[];
     link.addEventListener('click',e=>{e.preventDefault();window.sourceActivation.push([e.isTrusted,link.href])});
     return [r.left+r.width/2,r.top+r.height/2];
   });
   if(touch)await page.touchscreen.tap(...point);else await page.mouse.click(...point);
   const clicks=await page.evaluate(()=>window.sourceActivation);
   trace.push({label:'activation',clicks});
   assert.deepEqual(clicks,[[true,'https://zsdata.whu.edu.cn/public/wzgl/']]);
 }else if(timing==='away'){
   assert.ok(changes.every(s=>s.open&&s.scroll===moved.scroll),'no scroll correction after readers deliberately move away');
   if(!inside)assert.ok(changes.every(s=>s.scroll===0));
 }else assert.ok(changes.every(s=>!s.open),'keep deliberately collapsed sources closed');
 if(timing!=='closed')await activate(summary);
 assert.equal(await target.locator('details[open]').count(),0);
 if(!inside)await activate(button(card,'加入志愿表'));
 await verifySheet(page);
}

async function scenario(browser,{width,touch,prior,action,timing,sourceId,keyboard=false,fast,height}){
 const depart=timing.startsWith('depart-');
 const key=[height?width+'x'+height:width,keyboard?'space':touch?'touch':'mouse',prior?'rank':'default',action,timing].join('-');
 const ctx=await browser.newContext({viewport:{width,height:height??(width===320?592:812)},hasTouch:touch,
   isMobile:touch,serviceWorkers:'block',reducedMotion:'reduce'});
 const page=await ctx.newPage(),errors=[],trace=[],packets=new Set();
 page.on('pageerror',e=>errors.push(e.message));
 page.setDefaultTimeout(8500);
 let release24,release25;
 const gate24=new Promise(resolve=>{release24=resolve});
 const gate25=new Promise(resolve=>{release25=resolve});
 const release=()=>{release24();release25()};
 await page.route('**/*',async r=>{
   const req=r.request(),u=new URL(req.url());
   if(req.method()!=='GET'||!u.href.startsWith(base)){errors.push(req.method()+' '+u.origin);return r.abort()}
   const file=path.join(width===1280?'.':'dist',u.pathname.slice(1)||'index.html');
   if(!fs.existsSync(file)||!fs.statSync(file).isFile()){errors.push(file);return r.abort()}
   const match=/province-43-admission-(202[45])-01\.json$/.exec(u.pathname);
   if(match){packets.add(match[1]);await (match[1]==='2024'?gate24:gate25)}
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
   if(sourceId){
     await sourceAtBoundary({page,touch,keyboard,sourceId,timing,release24,release25,packets,trace,shot,ready,cdp});
     await shot('result');assert.deepEqual(errors,[]);console.log('PASS',key);return;
   }
   await page.locator('[data-rec-search]').fill('法学');
   if(prior)await page.getByRole('combobox',{name:'排序',exact:true}).selectOption('优先去年同位次可录取');
   await more.waitFor();
   assert.equal(await more.innerText(),'显示更多');
   assert.equal(await count.count(),6);
   if(action!=='more'){await more.click();await card.waitFor();await verifyLawResults(count,false)}
   if(fast){
     await expectHeading(count,6);
     assert.equal(await count.nth(8).getAttribute('data-plan'),law);
     await readingLinks({page,card,inside:action.startsWith('inside'),timing,fast,touch,release24,release25,trace,shot,ready});
     assert.deepEqual([...packets].sort(),['2024','2025']);
     assert.deepEqual(errors,[]);await shot('result');console.log('PASS',key);return;
   }
   if(timing==='early'){release();await ready()}
   const target=action==='more'?more:action==='source'?card.locator('summary').filter({hasText:'查看计划与来源'}):button(card,'加入志愿表');
   assert.equal(await target.count(),1);
   if(keyboard)await tabTo(page,target);
   const {x,y}=await target.evaluate(b=>{
     b.scrollIntoView({block:'center',behavior:'instant'});
     const r=b.getBoundingClientRect();
     const t=window.resultTest={button:b,events:[],x:r.left+r.width/2,y:r.top+r.height/2};
     for(const k of ['pointerdown','pointerup','pointercancel','keydown','keyup','click']){
       window.addEventListener(k,e=>t.events.push({type:k,control:e.target.className,hit:b.contains(e.target),
        trusted:e.isTrusted,key:e.key,repeat:e.repeat}),{capture:true});
     }
     return {x:t.x,y:t.y};
   });
   assert.ok((await sample('pre')).hit,'button initially hittable');
   if(keyboard)await holdSpace(page,target,timing==='late');
   else if(touch)await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
   else{await page.mouse.move(x,y);await page.mouse.down()}
   const down=await sample('down');
   assert.ok(down.events.some(e=>e.type===(keyboard?'keydown':'pointerdown')&&e.hit&&e.trusted));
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
     if(depart){
       assert.ok(down.scrollY>350);
       if(timing.includes('home'))await page.keyboard.press('Home');
       else{
         await page.mouse.move(20,90);
         await page.mouse.wheel(0,-35000);
       }
       await page.waitForFunction(()=>scrollY===0);
       const out=await sample('away');
       assert.ok(!out.hit&&out.top>down.top+350&&out.attached);
       const repeat=timing.endsWith('repeat');
       if(repeat)await page.keyboard.down('Space');
       release24();
       await page.waitForFunction(()=>![...document.querySelectorAll('.rec-fetch')].some(e=>e.innerText.includes('2024')));
       const partial=await sample('first-year');
       assert.ok(partial.loading>0);
       if(repeat)await page.keyboard.down('Space');
       release25();await ready();
       const both=await sample('both-years');
       assert.deepEqual(both.events.filter(e=>e.type==='keydown'&&e.key===' '&&e.trusted&&e.hit).map(e=>e.repeat),
         repeat?[false,true,true]:[false]);
       await shot('held');
       assert.ok(partial.scrollY===0&&both.scrollY===0,'a Space repeat must not drag a departed reader back');
     }else{release();await ready()}
   }
   assert.deepEqual([...packets].sort(),['2024','2025']);
   const during=await sample('ready');
   await shot('ready');
   if(keyboard)await releaseSpace(page,timing==='cancel');
   else if(touch){
     await cdp.send('Input.dispatchTouchEvent',{type:timing==='cancel'?'touchCancel':'touchEnd',touchPoints:[]});
   }else{
     if(timing==='cancel')await page.mouse.move(2,2);
     await page.mouse.up();
   }
   const end=await sample('released');
   if(keyboard){
     const clicks=end.events.filter(e=>e.type==='click');
     assert.equal(clicks.length,timing==='cancel'?0:1);
     if(timing!=='cancel')assert.ok(end.events.some(e=>e.type==='keyup'&&e.hit&&e.trusted));
   }
   const cancelled=timing==='cancel'||timing==='leave'||timing==='home';
   if(action==='more'&&cancelled)assert.equal(end.cards,6);
   else{
     assert.equal(end.cards,lawCount);
     await verifyLawResults(count,prior);
   }
   if(cancelled){
     if(timing==='leave')assert.ok(!during.hit&&Math.abs(during.top-down.top)>250,'a reranked card may move in either direction');
     if(timing==='home')assert.ok(!during.hit&&during.scrollY===0&&end.scrollY===0,'respect a deliberate return to the top');
     assert.ok(!end.events.some(e=>e.type==='click'&&e.hit),'no click on cancelled press');
     assert.equal(end.cards,down.cards);
     assert.equal(await page.locator('dialog[open],.rec-results details[open],.rec-saved').count(),0);
   }else{
     assert.ok(end.events.some(e=>e.type==='click'&&e.hit&&e.trusted),'the intended button must receive the real click');
     if(depart)assert.ok(during.attached&&!during.hit&&during.scrollY===0);
     else assert.ok(during.attached&&during.hit&&Math.abs(during.top-down.top)<=1,'late results displaced a press');
     if(action==='more'){
       assert.equal(end.cards,lawCount);
       assert.equal(await card.count(),1);
       await expectHeading(count,6);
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
   await reportFailure(key,e,errors,()=>shot('failed'));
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
 const proof=[];
 for(const [width,touch] of [[320,true],[375,true],[375,false],[1280,false]]){
   for(const sourceId of [36,37]){
     const events=sourceId===36?['held','first24']:['held','first24','opened','closed','cancel','change'];
     for(const timing of events)proof.push({width,touch,prior:true,action:'source'+sourceId,timing,sourceId});
   }
 }
 assert.equal(proof.length,32);
 const keys=[];
 for(const width of [320,1280]){
   for(const sourceId of [36,37]){
     for(const timing of ['held','first24','closed','cancel']){
       keys.push({width,keyboard:true,prior:true,action:'source'+sourceId,timing,sourceId});
     }
   }
   for(const action of ['more','add']){
     for(const timing of ['early','late','cancel'])keys.push({width,keyboard:true,prior:true,action,timing});
   }
 }
 assert.equal(keys.length,28);
 const links=[];
 for(const [width,height] of [[320,640],[320,568],[360,740],[375,812],[1280,820]]){
   for(const location of ['inside','outside'])for(const fast of [2024,2025]){
     const paths=height===640?['read','away','closed']:['read'];
     for(const timing of paths)links.push({width,height,fast,timing,touch:width<1000,prior:true,action:location+fast});
   }
 }
 assert.equal(links.length,28);
 const departures=[];
 for(const [width,height]of [[320,568],[1280,820]])for(const action of ['add','more','source']){
   for(const timing of ['depart-wheel','depart-wheel-repeat','depart-home','depart-home-repeat']){
     departures.push({width,height,keyboard:true,prior:true,action,timing});
   }
 }
 assert.equal(departures.length,24);
 const run=process.argv[2]==='--departures'?departures:process.argv[2]==='--source'?proof:process.argv[2]==='--keyboard'?keys:
   process.argv[2]==='--links'?links:cases.concat(proof,keys,links);
 assert.equal(run.length,process.argv[2]==='--departures'?24:process.argv[2]==='--source'?32:['--keyboard','--links'].includes(process.argv[2])?28:156);
 const browser=await chromium.launch({channel:'chrome'});
 try{for(const opts of run)await scenario(browser,opts)}
 finally{await browser.close()}
})()
