'use strict';
// Measure changes to actual result cards. Do not substitute a wall-clock threshold for retained UI state.
const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const dest=process.env.PAGE_EVIDENCE;
const base='http://result-pages.test/';
const profile={province:'湖南',year:'2026',batch:'本科批',examType:'普通类',track:'新高考选科',
 subjects:['物理','化学','生物'],score:'600',rank:'18876',scoreMode:'estimate'};
const selector='.rec-results > article.rec-card';
const button=(root,name)=>root.getByRole('button',{name,exact:true});

async function scenario(browser,width,mode,deep,late){
 const holdMore=typeof late==='string'&&late.startsWith('more-');
 const label=width+'-'+mode+(deep?'-all':holdMore?'-'+late:late==='both'?'-both':late?'-late':'');
 const touch=width<500;
 const ctx=await browser.newContext({viewport:{width,height:840},isMobile:touch,hasTouch:touch,serviceWorkers:'block',reducedMotion:'reduce'});
 const page=await ctx.newPage(),trace=[],errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.setDefaultTimeout(14000);
 let release;
 const gate=new Promise(resolve=>{release=resolve});
 if(!late)release();
 await page.route('**/*',async r=>{
   const req=r.request(),u=new URL(req.url());
   if(req.method()!=='GET'||!u.href.startsWith(base)){errors.push(req.method()+' '+u.origin);return r.abort()}
   const file=path.join(width===1280?'.':'dist',u.pathname.slice(1)||'index.html');
   if(!fs.existsSync(file)||!fs.statSync(file).isFile()){errors.push(file);return r.abort()}
   if(/province-43-admission-2025-01\.json$/.test(u.pathname))await gate;
   return r.fulfill({path:file});
 });
 await page.addInitScript(p=>{const k='gaojiu:admissions-profile:1';if(!localStorage.getItem(k))localStorage.setItem(k,JSON.stringify(p))},profile);
 const shot=async name=>{if(dest)await page.screenshot({path:path.join(dest,label+'-'+name+'.png')})};
 const act=el=>touch?el.tap():el.click();
 const more=page.locator('.rec-results > button'),cards=page.locator(selector);
 try{
   await page.goto(base+'#admissions/plans',{waitUntil:'domcontentloaded'});
   const priority=page.getByRole('combobox',{name:'推荐模式',exact:true});
   await priority.waitFor();
   if(await priority.inputValue()!==mode)await priority.selectOption(mode);
   assert.equal(await cards.count(),6);
   const before=await page.locator('.rec-total').innerText();
   const count=Number(before.match(/(\d+) 条计划$/)[1]);
   assert.ok(count>600);
   const rank36='univ-4153010673-2026-18-36',rank37='univ-4153010673-2026-18-37';
   const first=late?cards.nth(7):cards.first();
   if(late){
     await page.getByRole('combobox',{name:'排序',exact:true}).selectOption('优先去年同位次可录取');
     await page.locator('.rf-rank-status[data-state=loading]').waitFor();
     await act(more);
     assert.equal(await first.getAttribute('data-plan'),rank37);
     const summary=first.locator('summary').filter({hasText:'查看计划与来源'});
     const other=cards.nth(9),message='收起来源后按上年位次更新排序。';
     if(holdMore){
       await act(summary);
       assert.equal(await cards.locator('details[open]').count(),1);
     }else if(late==='both'){
       assert.equal(await other.getAttribute('data-plan'),'univ-4153010673-2026-18-39');
       await act(other.locator('summary').filter({hasText:'查看计划与来源'}));
       await act(summary);
       assert.equal(await cards.locator('details[open]').count(),2);
     }else{
       await summary.focus();
       await page.keyboard.down('Space');
       assert.ok(await summary.evaluate(el=>el===document.activeElement&&el.matches(':active')));
     }
     if(!holdMore){
       release();
       await page.locator('.rf-rank-status[data-state=done]').waitFor();
     }
     if(late==='both'){
       assert.equal(await cards.locator('details[open]').count(),2,'both pending sources preserved');
       assert.equal(await cards.getByText(message,{exact:true}).count(),2);
       await act(other.locator('details[open] summary'));
       await other.getByText(message,{exact:true}).waitFor({state:'detached'});
       assert.equal(await cards.locator('details[open]').count(),1);
       assert.equal(await first.getAttribute('data-plan'),rank37);
     }else if(!holdMore)await page.keyboard.up('Space');
     if(!holdMore)await first.locator('details[open]').filter({hasText:message}).waitFor();
   }
   if(mode==='专业'&&!late){
     await act(first.locator('summary').filter({hasText:'查看计划与来源'}));
     assert.equal(await first.locator('details[open]').count(),1);
   }
   const tracking=await page.evaluateHandle(({mode,selector,late})=>{
     const list=document.querySelector('.rec-results');
     const prefix=[...document.querySelectorAll(selector)];
     const saved=prefix[late?7:0].querySelector(mode==='专业'?'details[open]':'.rec-expand');
     const state={prefix,saved,list,removed:0,added:0,clicks:0,bubbled:0,removedAtClick:0};
     const observer=new MutationObserver(records=>{
       for(const record of records){
         state.removed+=[...record.removedNodes].filter(n=>n.matches?.('.rec-card')).length;
         state.added+=[...record.addedNodes].filter(n=>n.matches?.('.rec-card')).length;
       }
     });
     observer.observe(list,{childList:true});
     const more=list.querySelector(':scope > button');
     list.addEventListener('click',e=>{
       if(e.isTrusted&&e.target===more&&more.parentElement===list&&more.textContent==='显示更多')state.clicks++;
     },true);
     list.addEventListener('click',e=>{
       if(e.isTrusted&&e.target===more&&e.composedPath()[1]===list){
         state.bubbled++;
         if(!more.isConnected)state.removedAtClick++;
       }
     });
     return state;
   },{mode,selector,late});
   await shot('before');
   const initial=late?18:6;
   const pages=deep?Math.ceil((count-6)/12):2;
   for(let i=0;i<pages;i++){
     const start=initial+12*i;
     const expected=deep?Math.min(start+12,count):start+12;
     assert.equal(await more.count(),1);
     if(holdMore&&i===0){
       await more.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));
       const point=await more.evaluate(e=>{
         const r=e.getBoundingClientRect();
         return {x:r.left+r.width/2,y:r.top+r.height/2};
       });
       const cdp=touch?await ctx.newCDPSession(page):null;
       if(cdp)await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
       else if(late==='more-space'){await more.focus();await page.keyboard.down('Space')}
       else{await page.mouse.move(point.x,point.y);await page.mouse.down()}
       assert.equal(await page.locator('.rf-rank-status[data-state=loading]').count(),1);
       release();
       await page.locator('.rf-rank-status[data-state=done]').waitFor();
       assert.equal(await cards.count(),18);
       if(cdp)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
       else if(late==='more-space')await page.keyboard.up('Space');
       else await page.mouse.up();
       await page.waitForFunction(t=>t.bubbled===1,tracking);
     }else if(!touch&&i===1){
       await more.focus();
       await page.keyboard.press('Space');
     }else await act(more);
     const row=await tracking.evaluate((s,{start,mode})=>{
       const current=s.list.getElementsByClassName('rec-card');
       const heading=current[start]?.querySelector('h3');
       const r=heading?.getBoundingClientRect();
       const visible=!!r&&r.height>0&&[r.top+2,r.top+r.height/2,r.bottom-2].every(y=>heading.contains(document.elementFromPoint(r.left+r.width/2,y)));
       return {length:current.length,firstVisible:visible&&document.activeElement===heading,
         same:s.prefix.every((node,k)=>current[k]===node)&&s.saved.isConnected,
         open:mode==='专业'?s.saved.isConnected&&s.saved.open:!s.saved.disabled,
         clicks:s.clicks,bubbled:s.bubbled,removedAtClick:s.removedAtClick,added:s.added,removed:s.removed};
     },{start,mode});
     trace.push(row);
     if(holdMore){
       // China Agricultural University rows 42–45, then the five plans below and
       // Guangxi University rows 1–15, in the same order as before ranking.
       const expectedIds=[
         ...[42,43,44,45].map(n=>'univ-4111010019-2026-18-'+n),
         ...[26,27,34,39,53].map(n=>'invschool-7eb980c3700ede71-'+n),
         ...Array.from({length:15},(_,j)=>'invschool-ad1776bca89fc2ad-'+(j+1))
       ];
       const added=await cards.evaluateAll(els=>els.slice(18).map(e=>e.dataset.plan));
       trace.push({added});
       assert.deepEqual(added,expectedIds.slice(0,(i+1)*12),'no skipped page while a disclosure delays ranking');
       assert.equal(await first.locator('details[open]').count(),1);
     }
     if(i===0||i===pages-1)await shot('after-'+(i+1));
     assert.deepEqual(row,{length:expected,firstVisible:true,same:true,open:true,clicks:i+1,bubbled:i+1,removedAtClick:deep&&expected===count?1:0,added:expected-initial,removed:0},label+' page '+(i+1));
   }
   if(late){
     assert.equal(await first.getAttribute('data-plan'),rank37);
     await act(first.locator('details[open] summary'));
     await page.waitForFunction(({selector,id})=>document.querySelectorAll(selector)[3]?.dataset.plan===id,{selector,id:rank36});
     assert.equal(await cards.locator('details[open]').count(),0);
     assert.equal(await cards.getByText('收起来源后按上年位次更新排序。',{exact:true}).count(),0);
     const annotations=await cards.evaluateAll(nodes=>nodes.map(e=>[...e.querySelectorAll(':scope > .rec-basis')].filter(p=>p.textContent.startsWith('上年位次')).length));
     assert.ok(annotations.length===42&&annotations.every(n=>n===1),'one rank summary per retained or newly ranked card');
   }
   const ids=await cards.evaluateAll(nodes=>nodes.map(e=>e.dataset.plan));
   assert.ok(ids.every(id=>id));
   assert.equal(new Set(ids).size,ids.length);
   assert.equal(await page.locator('.rec-total').innerText(),before);
   if(deep){assert.equal(ids.length,count);assert.equal(await more.count(),0)}
   trace.push({ids});
   if(deep){
     const selected=cards.last(),id=ids.at(-1);
     const name=await selected.locator('.rec-major > strong').innerText();
     const title=await selected.locator('h3').innerText();
     trace.push({id,name,title});
     await act(button(selected,'加入志愿表'));
     const picker=page.locator('dialog.md-picker[open]');
     const chosen=picker.locator('.md-card').filter({has:page.locator('.md-add[aria-pressed=true]')});
     await chosen.first().waitFor();
     assert.equal(await chosen.count(),1);
     assert.equal(await chosen.locator('.md-name strong').innerText(),name);
     await shot('last-selected');
     await act(button(picker,'保存志愿'));
     const notice=page.locator('.rec-saved');
     await notice.waitFor();
     assert.equal(await notice.count(),1);
     assert.equal(await cards.last().getAttribute('data-plan'),id);
     assert.equal(await cards.last().locator('.rec-saved').count(),1);
     await act(button(notice,'查看志愿表'));
     await page.locator('.vs-sheet').waitFor();
     assert.equal(await tracking.evaluate(s=>s.saved.isConnected),false);
     await page.reload({waitUntil:'domcontentloaded'});
     const sheet=page.locator('.vs-sheet');
     await sheet.getByRole('radio',{name:'详细模式'}).check();
     const expand=button(sheet,'已填专业1');
     await expand.waitFor();
     if(await expand.getAttribute('aria-expanded')!=='true')await expand.click();
     const details=sheet.locator('.vs-major-info');
     await details.first().waitFor();
     assert.equal(await details.count(),1);
     assert.equal((await details.locator('h4').innerText()).trim(),name);
     const saved=await page.evaluate(()=>{
       const book=JSON.parse(localStorage.getItem('gaojiu:admissions-plans:1'));
       return Object.values(book.plans[book.activeId].entries).filter(Boolean).map(r=>[r.planId,r.planMajor]);
     });
     assert.deepEqual(saved,[[id,name]]);
     trace.push({saved});
     await shot('saved-reload');
     await act(button(page.locator('.vs-nav'),'模拟填报'));
     await page.locator('[data-rec-search]').waitFor();
   }
   await page.getByRole('combobox',{name:'搜索范围',exact:true}).selectOption('院校');
   await page.locator('[data-rec-search]').fill('武汉大学 213');
   assert.equal(await cards.count(),1);
   assert.match(await cards.first().innerText(),/武汉大学.*213/);
   if(!deep)assert.equal(await tracking.evaluate(s=>s.saved.isConnected),false);
   await page.locator('[data-rec-search]').fill('');
   assert.equal(await cards.count(),6);
   assert.equal(await cards.locator('details[open]').count(),0);
   assert.deepEqual(errors,[]);
   console.log('PASS',label,pages,'more actions',ids.length,'distinct cards, focus, preserve, reset');
 }catch(e){await shot('failed').catch(()=>{});throw e}
 finally{
   release();
   if(dest)fs.writeFileSync(path.join(dest,label+'.json'),JSON.stringify({trace,errors}));
   await ctx.close();
 }
}

(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 if(dest)fs.mkdirSync(dest,{recursive:true});
 const deep=process.argv.includes('--deep');
 const cases=deep?[[1280,'专业']]:[[1280,'专业'],[375,'院校'],[375,'专业'],[1280,'院校'],[1280,'专业',true],[375,'专业',true],[1280,'专业','both'],[375,'专业','both'],
   [1280,'专业','more-space'],[1280,'专业','more-mouse'],[375,'专业','more-touch']];
 try{
   for(const [w,mode,late=false] of cases){
     try{await scenario(browser,w,mode,deep,late)}
     catch(e){console.error('FAIL',w,mode,late,e);process.exitCode=1}
   }
 }finally{await browser.close()}
})();
