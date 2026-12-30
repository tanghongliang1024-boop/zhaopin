'use strict';
const delayed=require('./major-source-loading.cjs');
const titles=require('./major-title-layout.cjs');
const ui431=require('./recommendation-controls.cjs');
// Independent UI expectations from the public filing, college and rank tables in score-metrics-430.md.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const evidence=process.env.METRICS_EVIDENCE,site=process.env.METRICS_SITE;
if(site)assert.ok(['https://139.199.78.12/zhaopin/','https://tanghongliang1024-boop.github.io/zhaopin/'].includes(site));
const base=site||'http://metrics.test/';
const profile={province:'湖南',year:'2026',batch:'本科批',examType:'普通类',track:'新高考选科',subjects:['物理','化学','生物'],score:'600',rank:'18876',scoreMode:'estimate'};
const btn=(p,name)=>p.getByRole('button',{name,exact:true});
const blank=['—','—','—','—','—'];
const whu=['606分','16047名','靠前2829名','606分','高6分'];
const law25=['647分','2614名','靠前16262名','653分','高53分'];
const law24=['653分','1958名','靠前16918名','658分','高58分'];
async function check(host,level,year,seats,values){
 const row=host.locator('.score-year[data-level="'+level+'"][data-year="'+year+'"]');
 await row.waitFor();
 await row.evaluate(el=>el.scrollIntoView({block:'center'}));
 const result=await row.evaluate(el=>{
   const cells=[...el.children],boxes=cells.map(c=>c.getBoundingClientRect());
   const texts=cells.map(c=>c.innerText.replace(/\s/g,''));
   const visible=cells.every((cell,i)=>{
     const b=boxes[i],value=cell.querySelector('b');
     return b.width>0&&b.height>0&&b.x>=0&&b.right<=innerWidth+.5&&cell.scrollWidth<=cell.clientWidth+1&&value&&
       getComputedStyle(cell).visibility==='visible'&&getComputedStyle(value).display!=='none'&&
       !boxes.slice(i+1).some(o=>Math.min(o.bottom,b.bottom)-Math.max(o.top,b.top)>1&&Math.min(o.right,b.right)-Math.max(o.left,b.left)>1);
   });
   return {texts,visible,overflow:document.documentElement.scrollWidth-innerWidth};
 });
 const labels=[String(year).slice(2)+'年招生','最低分','最低位次','比我位次','等效分','等效分差'];
 const expected=[seats,...values].map((v,i)=>labels[i]+v);
 assert.deepEqual(result,{texts:expected,visible:true,overflow:0},level+' '+year+' '+JSON.stringify(result));
}
async function subject(field,short,description){
 assert.equal(await field.count(),1,description);
 assert.ok(await field.isVisible(),description);
 assert.equal((await field.innerText()).replace(/\s/g,''),'选科要求'+short);
 assert.equal(await field.getAttribute('title'),description);
 assert.equal(await field.getAttribute('aria-label'),description);
}
// Return from the text or first source link, then close at the original physical coordinate.
// A second locator click could follow a moving control and mask a lost first press.
async function closeReturned(disclosure,touch,origin,edge,record){
 const page=disclosure.page(),summary=disclosure.locator('summary');
 const press=async({x,y})=>touch?page.touchscreen.tap(x,y):page.mouse.click(x,y);
 const background=await page.evaluate(()=>scrollY);
 const point=locator=>locator.evaluate(n=>{
   const r=n.getClientRects()[0],x=r.left+r.width/2,y=r.top+r.height/2;
   if(!n.contains(document.elementFromPoint(x,y)))throw Error('unreachable '+n.tagName);
   return {x,y};
 });
 const source=disclosure.locator('a[href]').first();
 if(origin==='text')await press(await point(disclosure.locator('.rec-subject-original')));
 if(!edge||origin==='link'){
   await source.evaluate(n=>n.scrollIntoView({block:'center',behavior:'instant'}));
   const at=await point(source);
   if(origin==='link'){
     // Exercise a real press without navigating to an external site.
     const hit=await source.evaluateHandle(n=>{
       const state={ok:false};
       n.addEventListener('click',e=>{e.preventDefault();state.ok=e.isTrusted&&e.target===n},{once:true});
       return state;
     });
     try{
       await press(at);
       assert.equal((await hit.jsonValue()).ok,true);
       assert.ok(await source.evaluate(n=>n===document.activeElement));
     }finally{await hit.dispose()}
   }
 }
 const at=await summary.evaluate((n,edge)=>{
   if(n===document.activeElement)throw Error('summary did not lose focus');
   const panel=n.closest('.md-body'),frame=panel.getBoundingClientRect(),r=n.getBoundingClientRect();
   const y=edge?frame.bottom-6-r.height/2:(frame.top+frame.bottom)/2;
   panel.scrollBy({top:r.top+r.height/2-y,behavior:'instant'});
   const box=n.getBoundingClientRect(),x=box.left+box.width/2,mid=box.top+box.height/2;
   return {x,y:mid,hit:n.contains(document.elementFromPoint(x,mid)),error:Math.abs(y-mid)};
 },edge);
 assert.ok(at.hit&&at.error<1,JSON.stringify(at));
 await record(summary,at);
 const events=await summary.evaluateHandle(n=>{
   const seen=[];
   for(const name of ['pointerdown','mousedown','mouseup','click']){
     document.addEventListener(name,e=>{
       seen.push([e.type,e.isTrusted&&n.contains(e.target),n.getBoundingClientRect().top]);
     },{capture:true,once:true});
   }
   return seen;
 });
 try{
   await press(at);
   const seen=await events.jsonValue();
   assert.deepEqual(seen.map(([name,hit])=>[name,hit]),['pointerdown','mousedown','mouseup','click'].map(name=>[name,true]),JSON.stringify(seen));
   assert.ok(seen.every(([, ,y])=>Math.abs(y-seen[0][2])<1),JSON.stringify(seen));
   assert.equal(await page.evaluate(()=>scrollY),background);
 }finally{await events.dispose()}
}
async function readRequirement(root,description,raw,touch,record,bottom=false,close){
 const disclosure=root.locator('details').filter({has:root.page().getByText('查看计划与来源',{exact:true})});
 const link=disclosure.locator('summary');
 const toggle=()=>touch?link.tap():link.click();
 // The open attribute is set before the browser dispatches toggle and repositions a disclosure.
 const arm=open=>disclosure.evaluateHandle((n,expected)=>{
   if(n.open===expected)throw Error('计划来源初始状态不符');
   const state={ready:false};
   const complete=event=>{
     if(event.target!==n||n.open!==expected||event.newState!==(expected?'open':'closed'))return;
     n.removeEventListener('toggle',complete);
     requestAnimationFrame(()=>{state.ready=n.open===expected});
   };
   n.addEventListener('toggle',complete);
   return state;
 },open);
 const finish=async state=>{
   try{await link.page().waitForFunction(s=>s.ready,state)}
   finally{await state.dispose()}
 };
 const opened=await arm(true);
 if(bottom){
   const edge=await link.evaluate(n=>{
     const target=innerHeight-65;
     window.scrollBy({top:n.getBoundingClientRect().bottom-target,behavior:'instant'});
     const rect=n.getBoundingClientRect(),x=rect.left+rect.width/2,y=rect.top+rect.height/2;
     return {x,y,diff:Math.abs(rect.bottom-target),hit:n.contains(document.elementFromPoint(x,y))};
   });
   assert.ok(touch&&edge.hit&&edge.diff<1,JSON.stringify(edge));
   await link.page().touchscreen.tap(edge.x,edge.y);
 }else await toggle();
 await finish(opened);
 const text=disclosure.getByText(description,{exact:true});
 await text.waitFor();
 const source=disclosure.getByText('选科原文 '+raw,{exact:true});
 await source.waitFor();
 for(const line of [link,text,source]){
   const result=await line.evaluate(n=>{
     const range=document.createRange();range.selectNodeContents(n);
     const boxes=Array.from(range.getClientRects()).filter(r=>r.width>0);
     const hit=boxes.length>0&&boxes.every(box=>[box.left+1,box.left+box.width/2,box.right-1].every(x=>n.contains(document.elementFromPoint(x,box.top+box.height/2))));
     return {hit,visible:n.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}),over:n.scrollWidth>n.clientWidth+1||document.documentElement.scrollWidth>innerWidth+1};
   });
   assert.deepEqual(result,{hit:true,visible:true,over:false},description+' '+await line.innerText()+' '+JSON.stringify(result));
 }
 await record();
 const closed=await arm(false);
 if(close)await close(disclosure);else await toggle();
 await finish(closed);
 assert.equal(await disclosure.getAttribute('open'),null);
}
async function schoolSubjects(page,dlg,title,rows,summary,touch,record){
 const press=control=>touch?control.tap():control.click();
 await press(btn(dlg,title));
 const school=page.getByRole('dialog',{name:title,exact:true});
 await school.waitFor();
 const header=school.locator(':scope > p');
 const info=(await header.allInnerTexts()).join(' ');
 if(rows.length>1)assert.doesNotMatch(info,/首选物理，再选不限|首选物理，再选化学/,title+' 不能借首个专业的要求');
 assert.ok(info.includes('选科要求 '+summary),title+' '+info);
 const parts=school.locator('section').filter({has:page.getByText('查看计划与来源',{exact:true})});
 assert.equal(await parts.count(),rows.length);
 await record('scope');
 for(const [name,count,full,raw,source] of rows){
   const part=parts.filter({has:page.getByText(name,{exact:true})});
   assert.equal(await part.count(),1,title+' '+name);
   assert.ok(await part.getByText(full+' · 计划 '+count+' 人',{exact:true}).isVisible());
   const control=part.locator('summary');
   assert.equal(await control.count(),1);
   assert.equal(await control.getAttribute('aria-label'),'查看'+name+'的计划与来源');
   await readRequirement(part,full,raw,touch,async()=>{
     assert.match(await part.locator('details').innerText(),source);
     await record(name);
   });
 }
 await press(btn(school,'关闭'));await school.waitFor({state:'detached'});
 assert.ok(await dlg.isVisible());
}
async function run(browser,width,height,patch={},scenario='standard',delay){
 const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:delay?.scale,hasTouch:width<760,isMobile:delay?.action.startsWith('swipe-')===true||delay?.action==='end-finger',reducedMotion:'reduce',serviceWorkers:'block'});
 const page=await ctx.newPage(),errors=[],attempts=[],p={...profile,...patch};
 page.setDefaultTimeout(site?50000:6000);
 page.on('pageerror',e=>errors.push(e.message));
 page.on('response',r=>{if(r.status()>=400)errors.push([new URL(r.url()).pathname,r.status()])});
 const held=delay&&delayed.pendingHistory(delay);
 await page.route('**/*',async r=>{
   const req=r.request(),u=new URL(req.url());
   if(!u.href.startsWith(base)||!['GET','HEAD'].includes(req.method())){attempts.push(req.method()+' '+u.origin);return r.abort()}
   if(held&&await held.intercept(r))return;
   if(site)return r.continue();
   const file=path.join(width===1280?'.':'dist',u.pathname.slice(1)||'index.html');
   return fs.existsSync(file)&&fs.statSync(file).isFile()?r.fulfill({path:file}):r.abort();
 });
 const shot=async label=>{
   if(evidence){fs.mkdirSync(evidence,{recursive:true});await page.screenshot({path:path.join(evidence,width+'-'+p.year+'-'+p.rank+'-'+(scenario==='standard'?'':scenario+'-')+label+'.png')})}
 };
 await page.addInitScript(data=>localStorage.setItem('gaojiu:admissions-profile:1',JSON.stringify(data)),p);
 try{
   await page.goto(base+'#admissions/plans',{waitUntil:'domcontentloaded'});
   if(p.year!=='2026')await btn(page,'查看 2026 年历史演练').click();
   const field=page.locator('[data-rec-search]'),cards=page.locator('article.rec-card');
   const search=async q=>{await field.fill(q);await page.locator('[data-band="全部"]').click()};
   const savedTable=async(program,year,pair,expectations)=>{
     const modal=page.locator('dialog.md-picker[open]');
     await btn(program,'加入志愿表').click();
     await btn(modal,'保存志愿').click();await modal.waitFor({state:'detached'});
     const verify=async()=>{
       const sheet=page.locator('.vs-sheet');
       if(!await sheet.isVisible())await btn(page.locator('.vs-nav'),'志愿表(1)').click();
       await sheet.getByRole('radio',{name:'表格模式'}).check();
       const table=sheet.getByRole('table');
       const headers=await table.getByRole('columnheader').allInnerTexts();
       const column=headers.findIndex(h=>h.includes(String(year)));
       assert.ok(column>=10);
       const cell=table.locator('tbody tr').first().locator('td').nth(column);
       await cell.filter({hasText:pair}).waitFor();
       await cell.scrollIntoViewIfNeeded();
       const shown=(await cell.innerText()).replace(/\s/g,'');
       for(const exp of expectations)assert.match(shown,exp);
       assert.equal(await cell.evaluate(e=>e.scrollWidth<=e.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1),true);
       assert.doesNotMatch(await sheet.innerText(),/仅展示已核专业录取数据/);
     };
     await verify();await shot('table');await page.reload();await verify();await shot('reloaded');
   };
   if(scenario.startsWith('title-band-')){
     await page.getByRole('combobox',{name:'搜索范围',exact:true}).selectOption('院校');
     await search('4201 213');
     await cards.locator('.rec-expand[data-group="213"]').tap();
     const picker=page.getByRole('dialog',{name:'可填专业'});
     await picker.locator('.md-history > span[aria-live="polite"]').filter({hasText:/^同省同科类.*无确切记录显示/}).waitFor();
     await titles.examine(picker,false,true,shot,scenario.split('-').at(-1));
     return;
   }
   if(scenario.startsWith('source-return')){
     const law=scenario==='source-return-law'||scenario==='source-return-names-law'||delay?.origin==='law',touch=width<760;
     await page.getByRole('combobox',{name:'搜索范围',exact:true}).selectOption('院校');
     const change=delay?.action==='switch'||delay?.action.endsWith('-switch');
     await search(law?'4201 107':change?'北京理工大学':'1108 104');
     const card=cards.filter({hasText:law?'武汉大学':'北京理工大学'})
       .filter({has:page.locator('.rec-expand[data-group="'+(law?'107':'104')+'"]')});
     await card.waitFor();
     assert.equal(await card.count(),1);
     const open=card.locator('.rec-expand');
     if(touch)await open.tap();else await open.click();
     const picker=page.getByRole('dialog',{name:'可填专业'});
     const row=picker.locator('.md-card').filter({hasText:law?'法学':'理科试验班（理学与材料菁英班）'});
     await row.waitFor();
     if(held){
       if(delay.scale){
         const actual=await page.evaluate(()=>[devicePixelRatio,innerWidth,innerHeight]);
         assert.ok(Math.abs(actual[0]-delay.scale)<.001,JSON.stringify(actual));
         assert.equal(actual[1],width);assert.equal(actual[2],height);
       }
       await held.pending(picker);
       if(!['close','retry'].includes(delay.action)){
         await held.reading(picker,row,touch,shot);
         return;
       }
     }else await delayed.loaded(picker,law);
     if(scenario.startsWith('source-return-names')){await titles.examine(picker,law,touch,shot);return}
     const raw=law?'物理':'物理,化学(2门科目考生均须选考方可报考)';
     for(const origin of law?['text']:delay?[delay.origin]:['text','link']){
       const edge=law||width>=760||origin==='link';
       await readRequirement(row,law?'首选物理，再选不限':'首选物理，再选化学',raw,touch,async()=>{
         if(!law)assert.equal((await row.locator('details[open] p').nth(2).innerText()).length,421);
       },false,d=>closeReturned(d,touch,origin,edge,async(summary,at)=>{
         await shot(origin+'-before');
         if(held)await held.intact(picker,row,summary,at,shot);
       }));
       if(held)await held.resumed(picker,row);
       assert.ok(await picker.isVisible());
       await shot(origin+'-closed');
     }
     return;
   }
   if(scenario==='subject-note'){
     await ui431.priority(page,'专业');
     await page.getByRole('combobox',{name:'搜索范围',exact:true}).selectOption('院校');
     await search('1108 104');
     const more=btn(page,'显示更多');
     await more.waitFor();
     assert.equal(await cards.count(),6);await more.tap();
     assert.equal(await cards.count(),9);
     const major=cards.filter({hasText:'北京理工大学'}).filter({hasText:'理科试验班（理学与材料菁英班）'});
     assert.equal(await major.getAttribute('data-plan'),'univ-4111010007-2026-18-10');
     await readRequirement(major,'首选物理，再选化学','物理,化学(2门科目考生均须选考方可报考)',true,async()=>{
       assert.equal((await major.locator('details[open] p').nth(2).innerText()).length,421);
       await shot('long-text');
     },true);
     return;
   }
   if(scenario==='subject-edge'){
     await search('绥化学院');
     const school=cards.filter({hasText:'绥化学院'});
     await btn(school,'可填专业(5)').tap();
     const picker=page.getByRole('dialog',{name:'可填专业'});
     const name='数学与应用数学（师范类）';
     const math=picker.locator('.md-card').filter({hasText:name});
     await btn(math,'加入志愿表').tap();
     await ui431.savePick(page,1);
     await btn(page.locator('.vs-nav'),'志愿表(1)').tap();
     const first=page.locator('.vs-main .vs-row[data-index="1"]');
     const expand=btn(first,'已填专业1');
     if(await expand.getAttribute('aria-expanded')!=='true')await expand.tap();
     const major=first.locator('.vs-major').filter({hasText:name});
     await readRequirement(major,'首选物理，再选化学','物理,化学(2门科目考生均须选考方可报考)',true,()=>shot('bottom-long'),true);
     return;
   }
   if(scenario==='closest'){
     await ui431.priority(page,'专业');
     await page.locator('[data-band="全部"]').click();
     const order=page.getByLabel('排序',{exact:true});
     await order.selectOption('位次最接近');
     const rows=cards.locator('.score-year[data-level="major"][data-year="2026"]');
     await rows.first().waitFor();
     const read=async index=>(await rows.evaluateAll((els,i)=>els.map(e=>e.querySelectorAll('b')[i].textContent.replace(/\s/g,'')),index));
     const gaps=await read(3);
     assert.equal(gaps[0],'同位次');
     assert.ok(gaps.length>=6);
     await btn(page,'显示更多').click();
     const shown=await read(3);
     assert.ok(shown.length>gaps.length);
     const values=shown.map(s=>s==='同位次'?0:Number(/^靠[前后](\d+)名$/.exec(s)?.[1]));
     assert.ok(values.every(Number.isFinite));
     assert.deepEqual(values,[...values].sort((a,b)=>a-b));
     await shot('rank');
     for(const [sort,dir] of [['组线从高到低',-1],['组线从低到高',1]]){
       await order.selectOption(sort);
       const scores=(await read(1)).map(s=>Number(/^(\d+)分$/.exec(s)?.[1]));
       assert.ok(scores.length>=6&&scores.every(Number.isFinite));
       assert.deepEqual(scores,[...scores].sort((a,b)=>(a-b)*dir));
       assert.match(await order.locator('option:checked').innerText(),/专业/);
     }
     await order.selectOption('位次最接近');
     const query=p.province==='江西'?'网络空间安全':'数字媒体技术';
     await search(query);
     const sortedGaps=await read(3);
     const missing=sortedGaps.indexOf('—');
     assert.ok(missing>=2);
     assert.ok(sortedGaps.slice(missing).every(s=>s==='—'));
     for(const [sort,dir] of [['组线从高到低',-1],['组线从低到高',1]]){
       await order.selectOption(sort);
       const shown=await read(1);
       assert.equal(shown.indexOf('—'),missing);
       assert.ok(shown.slice(missing).every(s=>s==='—'));
       const values=shown.slice(0,missing).map(s=>Number.parseInt(s));
       assert.ok(values.every(Number.isFinite));
       assert.deepEqual(values,[...values].sort((a,b)=>(a-b)*dir));
     }
     await order.selectOption('位次最接近');
     await ui431.priority(page,'院校');
     assert.match(await order.locator('option:checked').innerText(),/组线.*位次/);
     if(p.province==='湖南'){
       const first=cards.first().locator('.score-year[data-level="group"][data-year="2026"]');
       assert.equal(await first.locator('b').nth(3).innerText(),'同位次');
     }
     return;
   }
   const queryLine=async(school,code,seats,values)=>{
     await btn(page,'投档线查询').click();
     const query=page.getByRole('dialog',{name:'投档线查询'});
     await query.getByLabel('院校名称或代号').fill(school);
     const row=query.locator('li').filter({hasText:'第'+code+'组'});
     await check(row,'group',2026,seats,values);
     await shot('lookup-'+code);
     await btn(query,'关闭').click();
   };
   if(scenario==='blcu-groups'){
     await search('北京语言大学');
     const groups=cards.filter({hasText:'北京语言大学'}).locator('.rec-school-line').filter({hasText:'校方分组录取'});
     assert.equal(await groups.count(),3);
     for(const [tag,values] of [
       ['不限组',['559分','28888名','靠后13866名','571分','低29分']],
       ['思政组',['558分','29536名','靠后14514名','570分','低30分']],
       ['物化组',['552分','33664名','靠后18642名','564分','低36分']]]){
       const row=groups.filter({hasText:tag});
       assert.equal(await row.locator('a').count(),1);
       await check(row,'school',2025,'—',values);
       await shot(tag);
     }
     return;
   }
   if(scenario==='blcu'){
     const hist=p.subjects[0]==='历史';
     await search('北京语言大学');
     const card=cards.filter({hasText:'北京语言大学'}).filter({hasText:hist?/589\s*分/:/518\s*分/});
     await card.waitFor();
     assert.equal(await card.count(),1);
     const label=await card.locator('.rec-school-line').filter({hasText:hist?/589\s*分/:/518\s*分/}).innerText();
     for(const name of hist?['国际政治','外交学']:['听力与言语康复学(中外合作办学)']){
       await ui431.filter(page,'意向',name,'意向专业');
       await search('北京语言大学');
       const filtered=cards.filter({hasText:'北京语言大学'});
       assert.equal(await filtered.count(),1);
       assert.equal(await filtered.locator('.rec-school-line').count(),0);
       await shot('limited-'+name.slice(0,2));
     }
     assert.match(label,/不限组/);
     return;
   }
   if(scenario==='bua'){
     await search('北京农学院');
     const rows=cards.filter({hasText:'北京农学院'}).locator('.rec-school-line');
     assert.equal(await rows.count(),1);
     await check(rows,'school',2025,'—',['464分','118056名','靠后94448名','483分','低117分']);
     await shot('rank');return;
   }
   if(scenario==='nefu'){
     await search('东北林业大学');
     const nefu=cards.filter({hasText:'中外合作'}).filter({hasText:'东北林业大学'});
     const years=nefu.locator('.rec-school-line').filter({hasText:'组E'});
     const verify=async()=>{
       assert.equal(await years.count(),1);
       assert.equal(await years.locator('a').count(),1);
       await check(years,'school',2026,'—',['591分','29231名','靠后5623名','591分','低9分']);
     };
     await verify();
     assert.match(await years.innerText(),/计算机科学与技术.*生物技术.*化学\(中外/s);
     await shot('all');
     await ui431.filter(page,'意向','生物技术(中外合作办学)','意向专业');
     await verify();
     assert.match(await years.innerText(),/生物技术/);
     assert.doesNotMatch(await years.innerText(),/计算机科学与技术/);
     assert.equal(await nefu.locator('.rec-school-line').filter({hasText:/组D|组F/}).count(),0);
     await shot('filtered');return;
   }
   if(scenario==='school-lines'){
     const jx=p.province==='江西',his=p.subjects[0]==='历史';
     await search('长沙理工大学');
     const ordinary=cards.filter({hasText:/长沙理工大学\s*· 未列组号/});
     const source=label=>ordinary.locator('.rec-school-line').filter({hasText:label});
     if(his){
       await check(source('历史类'),'school',2026,'—',jx?['572分','6142名','靠后4042名','572分','低28分']:
         ['577分','7246名','靠后3971名','577分','低23分']);
     }else{
       const chemistry=source('物理+化学');
       await check(chemistry,'school',2026,'—',jx?['568分','31230名','靠后16208名','568分','低32分']:
         ['584分','33955名','靠后10347名','584分','低16分']);
       await check(chemistry,'school',2025,'—',jx?['567分','23925名','靠后8903名','580分','低20分']:
         ['564分','34198名','靠后10590名','583分','低17分']);
       await check(source('物理+不限'),'school',2026,'—',jx?['557分','38462名','靠后23440名','557分','低43分']:
         ['574分','41187名','靠后17579名','574分','低26分']);
       assert.match(await chemistry.innerText(),/校方投档线/);
       assert.ok(await chemistry.locator('a[href$="2674.htm"]').count());
       assert.equal(await cards.filter({hasText:'中外合作办学'}).locator('.rec-school-line').filter({hasText:'校方投档线'}).count(),0);
     }
     await shot('filing');
     if(!his&&jx){
       await search('北京物资学院');
       const bwu=cards.locator('.rec-school-line').filter({hasText:'校方录取'});
       await check(bwu,'school',2026,'—',['529分','60572名','靠后45550名','529分','低71分']);
       await check(bwu,'school',2025,'—',['522分','59715名','靠后44693名','529分','低71分']);
       assert.match(await bwu.innerText(),/普通类/);
       await shot('overview');
       await search('中国矿业大学');
       assert.equal(await cards.locator('.rec-school-line').count(),0);
       assert.equal(await cards.locator('.rec-major-sample').count(),0);
     }
     return;
   }
   if(scenario==='school-source'){
     await search('中国地质大学（北京）');
     const rows=cards.locator('.rec-school-line');
     assert.equal(await rows.count(),2);
     await check(rows.filter({hasText:'物理2'}),'school',2026,'—',['561分','43122名','靠后24246名','561分','低39分']);
     await check(rows.filter({hasText:'物理3'}),'school',2026,'—',['562分','42398名','靠后23522名','562分','低38分']);
     assert.match(await rows.first().innerText(),/校方分组/);
     assert.doesNotMatch(await cards.first().innerText(),/第20[56]组|参考 20[56] 组/);
     await shot('cugb');return;
   }
   if(scenario==='hntou'){
     await search('海南热带海洋学院');
     const school=cards.filter({hasText:'海南热带海洋学院'}).filter({hasText:'中外合作'});
     const low=['496分','33842名','靠后31742名','503分','低97分'];
     await check(school,'school',2024,'—',low);
     await school.locator('.rec-expand').click();
     const items=page.locator('dialog.md-picker[open] .md-card');
     await check(items.filter({hasText:'市场营销'}),'major',2024,'2人',low);
     for(const [name,seats] of [['市场营销','2人'],['旅游管理','3人']])
       await check(items.filter({hasText:name}),'major',2025,seats,['492分','43622名','靠后41522名','485分','低115分']);
     await check(items.filter({hasText:'旅游管理'}),'major',2024,'3人',['502分','30593名','靠后28493名','509分','低91分']);
     await shot('detail');return;
   }
   if(scenario==='blank-first'){
     await queryLine('武汉大学','213','2人',whu);
     await queryLine('北京语言大学','111','—',['572分','35225名','靠后16349名','572分','低28分']);
     await search('吉林建筑大学');
     const group=cards.filter({hasText:'[209 组]'});
     await group.waitFor();
     assert.match(await group.innerText(),/首投表未列分数/);
     const sample=group.locator('.rec-major-sample');
     assert.match(await sample.innerText(),/专业录取.*建筑环境与能源应用工程/);
     await check(sample,'major',2026,'8人',['381分','237353名','靠后218477名','381分','低219分']);
     await check(group,'group',2026,'8人',blank);
     assert.doesNotMatch(await group.innerText(),/最低分\s*0\s*分/);
     await shot('first');
     const summary=group.getByText('选科要求 化',{exact:true});
     assert.equal(await summary.count(),1);
     assert.equal(await summary.getAttribute('title'),'首选物理，再选化学');
     await group.locator('.rec-expand').click();
     const modal=page.locator('dialog.md-picker[open] .md-meta');
     assert.match(await modal.innerText(),/选科要求 化(?![（(])/);
     assert.equal(await modal.getByText('选科要求 化',{exact:true}).getAttribute('aria-label'),'首选物理，再选化学');
     await shot('detail');return;
   }
   if(scenario==='cugb'){
     await search('中国地质大学（北京）');
     const ungrouped=cards.filter({hasText:/中国地质大学（北京）(?:中外合作)?\s*· 未列组号/});
     const ordinary=ungrouped.filter({hasText:'本科批（普通） / 普通类'});
     assert.match(await ordinary.innerText(),/匹配计划合计\s*35 人/);
     await check(ordinary,'group',2026,'—',blank);
     const school=ungrouped.filter({hasText:'本科批（普通） / 中外合作办学'});
     const summary=school.locator('details.rec-unavailable summary');
     assert.match(await summary.innerText(),/暂无唯一匹配/);
     await summary.click();
     await check(school,'group',2026,'—',blank);
     await school.locator('.rec-expand').click();
     const modal=page.locator('dialog.md-picker[open]');
     const digital=modal.locator('.md-card').filter({hasText:'数字经济'});
     await check(digital,'major',2026,'5人',['561分','43122名','靠后24246名','561分','低39分']);
     const data=modal.locator('.md-card').filter({hasText:'大数据管理与应用'});
     await check(data,'major',2026,'6人',['562分','42398名','靠后23522名','562分','低38分']);
     await digital.locator('.md-name').click();
     const detail=page.getByRole('dialog',{name:'专业详情'});
     await detail.getByRole('link',{name:/专业录取/}).waitFor();
     assert.equal(await detail.getByRole('link',{name:/专业录取/}).getAttribute('href'),'https://zhsh.cugb.edu.cn/zsw/lnfs.html');
     assert.match(await detail.innerText(),/2026.*中外合作办学.*第.*2.*条/s);await shot('proof');return;
   }
   if(scenario==='hn-history'){
     await search('山东师范大学');
     const main=cards.filter({hasText:'参考 101 组'}),arts=cards.filter({hasText:'参考 Y02 组'});
     await check(main,'group',2026,'—',['536分','13532名','靠后11393名','536分','低64分']);
     await check(arts,'group',2026,'—',['519分','18983名','靠后16844名','519分','低81分']);
     assert.match(await arts.innerText(),/艺术.*不组织专业考试|不组织专业考试.*艺术/);
     assert.doesNotMatch(await main.innerText(),/广播电视编导/);
     await arts.locator('.rec-expand').click();
     const modal=page.locator('dialog.md-picker[open]');
     assert.equal(await modal.locator('.md-card').count(),1);
     const tv=modal.locator('.md-card').filter({hasText:'广播电视编导'});
     await tv.locator('.md-name').click();
     const info=page.getByRole('dialog',{name:'专业详情'});
     assert.equal(await info.locator('a[href*="34029633"]').count(),1);
     assert.match(await info.innerText(),/辅助.*Y02.*组/);
     await btn(info,'关闭').click();
     await modal.getByRole('tab',{name:/101/}).click();
     assert.equal(await modal.locator('.md-card').count(),6);
     assert.equal(await modal.locator('.md-card').filter({hasText:'广播电视编导'}).count(),0);
     await btn(modal,'关闭').click();await shot('groups');
     await queryLine('山东师范大学','101','—',['536分','13532名','靠后11393名','536分','低64分']);
     if(p.subjects.includes('思想政治')){
       await check(cards.filter({hasText:'参考 103 组'}),'group',2026,'—',['566分','6642名','靠后4503名','566分','低34分']);
     }else assert.equal(await cards.filter({hasText:'参考 103 组'}).count(),0);
     await ui431.priority(page,'专业');await search('中国共产党历史');
     const xtu=cards.filter({hasText:'湘潭大学'});
     if(p.subjects.includes('思想政治')){
       await subject(xtu.locator('.rec-metrics span').filter({hasText:'选科要求'}),'政','首选历史，再选思想政治');
       await readRequirement(xtu,'首选历史，再选思想政治','思想政治必选',width<760,()=>shot('subject-politics'));
     }else assert.equal(await xtu.count(),0);
     return;
   }
   if(scenario==='sheet-ref'){
     const modal=page.locator('dialog.md-picker[open]');
     for(const [code,major] of [['Y02','广播电视编导'],['101','汉语言'],['103','思想政治教育（师范类）']]){
       await search('山东师范大学');
       await cards.filter({hasText:'参考 '+code+' 组'}).locator('.rec-expand').click();
       const section=modal.locator('.md-card').filter({has:page.getByText(major,{exact:true})});
       await btn(section,'加入志愿表').click();
       await btn(modal,'保存志愿').click();await modal.waitFor({state:'detached'});
     }
     await btn(page.locator('.vs-nav'),'志愿表(3)').click();
     const sheet=page.locator('.vs-sheet');
     const checkSheet=async()=>{
       for(const mode of ['精简模式','表格模式']){
         await sheet.getByRole('radio',{name:mode}).check();
         const panel=mode==='表格模式'?sheet.locator('table'):sheet.locator('.vs-main');
         const description=await panel.innerText();
         for(const code of ['Y02','101','103'])assert.ok(description.includes('参考 '+code+' 组'));
         assert.match(description,/不组织专业考试/);
       }
       await sheet.getByRole('radio',{name:'详细模式'}).check();
       for(const [code,values] of [
         ['Y02',['519分','18983名','靠后16844名','519分','低81分']],
         ['101',['536分','13532名','靠后11393名','536分','低64分']],
         ['103',['566分','6642名','靠后4503名','566分','低34分']]]){
         const list=sheet.locator('.vs-main .vs-row').filter({hasText:'山东师范大学'});
         assert.equal(await list.count(),3);
         const row=list.filter({has:page.locator('.vs-school h3').filter({hasText:'参考 '+code+' 组'})});
         assert.equal(await row.count(),1,'保存后须保留辅助组 '+code+' 的提示');
         const s=await row.locator('.vs-school').innerText();
         assert.match(s,/辅助/);assert.doesNotMatch(s,/已匹配计划合计/);
         if(code==='Y02')assert.match(s,/不组织专业考试/);
         await check(row,'group',2026,'—',values);
       }
     };
     await checkSheet();await page.reload();await checkSheet();await shot('reloaded');return;
   }
   if(scenario==='curriculum'){
     await search('华南理工大学');
     const more=btn(page,'显示更多');
     for(let i=0;i<5&&await more.isVisible();i++)await more.click();
     await cards.filter({hasText:'[115 组]'}).locator('.rec-expand').click();
     const program=page.locator('dialog.md-picker[open] .md-card').filter({hasText:'计算机类（含计算机科学与技术、信息安全）'});
     const past=program.locator('.md-year[data-year="2025"]');
     await past.waitFor();
     assert.deepEqual(await past.locator('b').allInnerTexts(),['—','639分','3975名','靠前14901名','645分','高45分']);
     assert.match(await past.innerText(),/专业类参考.*计算机类.*所含专业/s);
     await past.scrollIntoViewIfNeeded();await shot('history');
     await savedTable(program,2025,'639 / 3975',[/专业类参考.*计算机类.*所含专业/,/比我位次靠前14901名/,/等效分645分/,/等效分差高45分/]);
     return;
   }
   if(scenario==='batch-label'){
     await search('兰州大学');
     const more=btn(page,'显示更多');
     for(let i=0;i<5&&await more.isVisible();i++)await more.click();
     await cards.filter({hasText:'[116 组]'}).locator('.rec-expand').click();
     const item=page.locator('dialog.md-picker[open] .md-card').filter({hasText:'数学与应用数学'}).filter({hasText:'基地班'});
     await btn(item,'历年录取').click();
     const past=page.getByRole('dialog',{name:'历年录取'});
     await past.locator('[data-year="2025"]').waitFor();
     const content=await past.innerText();
     assert.match(content,/2025.*普通批.*数学与应用数学/s);
     assert.doesNotMatch(content,/批次未提供.*普通批/s);
     await shot('formal-source');return;
   }
   if(scenario==='hn-physics'){
     const geography=p.subjects.includes('地理');
     await search(geography?'吉林建筑大学':'北京语言大学');
     const ref=cards.filter({hasText:geography?'参考 110 组':'参考 111 组'});
     await check(ref,'group',2026,'—',geography?
       ['447分','170028名','靠后151152名','447分','低153分']:['572分','35225名','靠后16349名','572分','低28分']);
     assert.match(await ref.innerText(),geography?/风景园林/:/国际政治|外交学/);
     await shot('auxiliary');
     await queryLine('北京语言大学','111','—',['572分','35225名','靠后16349名','572分','低28分']);
     await queryLine('吉林建筑大学','110','—',['447分','170028名','靠后151152名','447分','低153分']);
     return;
   }
   if(scenario==='campus'){
     await search('海南大学');
     await cards.filter({hasText:'[123 组]'}).locator('.rec-expand').click();
     const item=page.locator('dialog.md-picker[open] .md-card').filter({hasText:'园林'});
     const year=item.locator('.md-year[data-year="2025"]');
     await year.waitFor();
     assert.equal(await year.locator('b').nth(1).innerText(),'570分');
     assert.match(await year.innerText(),/同名.*海甸校区.*儋州校区/s);
     assert.ok(await year.evaluate(e=>e.scrollWidth<=e.clientWidth+1&&e.getBoundingClientRect().right<=innerWidth+.5));
     await year.scrollIntoViewIfNeeded();await shot('note');
     await btn(item,'历年录取').click();
     const past=page.getByRole('dialog',{name:'历年录取'});
     await past.locator('[data-year="2025"]').waitFor();
     assert.match(await past.innerText(),/海甸校区.*儋州校区/s);
     return;
   }
   if(scenario==='direction'){
     await search('太原理工大学');
     const open=cards.filter({hasText:'[110 组]'}).locator('.rec-expand');
     await open.click();
     const modal=page.locator('dialog.md-picker[open]');
     const it=modal.locator('.md-card').filter({hasText:'计算机科学与技术'});
     await check(it,'major',2026,'4人',['612分','13537名','靠前5339名','612分','高12分']);
     await modal.getByRole('tab',{name:/107/}).click();
     await check(it,'major',2026,'2人',['613分','13137名','靠前5739名','613分','高13分']);
     assert.match(await it.innerText(),/试验班/);await shot('two-majors');return;
   }
   if(scenario==='conflict'){
     await search('桂林电子科技大学');
     await cards.filter({hasText:'[107 组]'}).locator('.rec-expand').click();
     const modal=page.locator('dialog.md-picker[open]');
     const it=modal.locator('.md-card').filter({hasText:'计算机科学与技术'});
     const old=it.locator('.md-year[data-year="2024"]');
     await old.waitFor();
     assert.deepEqual(await old.locator('b').allInnerTexts().then(v=>v.slice(1)),['591分','—','—','—','—']);
     assert.match(await it.innerText(),/2024.*位次.*口径/);
     await btn(it,'历年录取').click();
     const past=page.getByRole('dialog',{name:'历年录取'});
     assert.match(await past.innerText(),/2024.*位次.*口径/s);
     assert.doesNotMatch(await past.innerText(),/位次 17928/);await shot('disagreement');
     await btn(past,'关闭').click();
     await savedTable(it,2024,'591 / —',[/位次.*口径.*暂停换算/]);
     return;
   }
   if(scenario==='rounds'){
     await search('山东理工大学');
     const group=cards.filter({hasText:'[105 组]'});
     assert.match((await group.innerText()).replace(/\s/g,''),/最低分517分/);
     await group.locator('.rec-expand').click();
     const civil=page.locator('dialog.md-picker[open] .md-card').filter({hasText:'土木工程（建筑工程方向）'});
     await check(civil,'major',2026,'2人',['509分','93013名','靠后74137名','509分','低91分']);
     assert.match(await civil.innerText(),/校方.*专业.*低于.*首投.*517.*分/);
     assert.match(await civil.innerText(),/第一次征集.*509.*分/);
     await shot('rounds');return;
   }
   if(scenario==='qau'){
     const values=['472分','138685名','靠后119809名','472分','低128分'];
     await search('青岛农业大学');
     const school=cards.filter({hasText:'[101 组]'});
     await check(school,'group',2026,'30人',['468分','143760名','靠后124884名','468分','低132分']);
     await school.locator('.rec-expand').click();
     const dlg=page.getByRole('dialog',{name:'可填专业'});
     const plant=dlg.locator('.md-card').filter({hasText:'园艺（含创新实验班）'});
     await check(plant,'major',2026,'2人',values);await shot('picker');
     await btn(plant,'加入志愿表').click();await btn(dlg,'保存志愿').click();
     await dlg.waitFor({state:'detached'});
     await btn(page.locator('.vs-nav'),'志愿表(1)').click();
     const sheet=page.locator('.vs-sheet');
     const readSheet=async()=>{
       await sheet.getByRole('radio',{name:'详细模式'}).check();
       const row=sheet.locator('.vs-main .vs-row[data-index="1"]');
       const x=btn(row,'已填专业1');
       if(await x.getAttribute('aria-expanded')!=='true')await x.click();
       await check(row.locator('.vs-major').filter({hasText:'园艺（含创新实验班）'}),'major',2026,'2人',values);
     };
     await readSheet();await page.reload();await readSheet();await shot('saved');return;
   }
   if(p.province==='湖北'){
     await search('武汉大学');
     const hist=p.subjects[0]==='历史';
     const group=cards.filter({hasText:hist?'[05 组]':'[15 组]'});
     await check(group,'group',2026,hist?'373人':'4人',hist?
       ['628分','849名','靠前2426名','628分','高28分']:
       ['618分','14518名','靠前9090名','618分','高18分']);
     await shot(hist?'hubei-history':'hubei-physics');
     if(!hist){
       await btn(page,'投档线查询').click();
       const lookup=page.getByRole('dialog',{name:'投档线查询'});
       await lookup.getByLabel('院校名称或代号').fill('北京科技大学');
       const special=lookup.locator('li').filter({hasText:'北京科技大学第10组'});
       await check(special,'group',2026,'—',['606分','20256名','靠前3352名','606分','高6分']);
       assert.match(await special.innerText(),/国家专项计划/);
       assert.doesNotMatch(await lookup.locator('li').filter({hasText:'北京科技大学第08组'}).innerText(),/国家专项计划/);
       await shot('hubei-special');
     }
     return;
   }
   if(p.province==='江西'){
     await search('中国矿业大学');
     const mining=cards.filter({hasText:/中国矿业大学\s*· 未列组号/});
     await check(mining,'group',2026,'—',blank);
     assert.match(await mining.innerText(),/暂无唯一匹配的专业组投档线/);
     await mining.locator('.rec-expand').click();
     const geo=page.locator('dialog[open] .md-card').filter({hasText:'地球物理学'}).first();
     // The public university view displays averages only (#272).
     await check(geo,'major',2026,'2人',blank);
     await btn(page.locator('dialog.md-picker[open]'),'关闭').click();
     await search('长沙理工大学');
     const csust=cards.filter({hasText:/长沙理工大学\s*· 未列组号/});
     await csust.locator('.rec-expand').click();
     const traffic=page.locator('dialog[open] .md-card').filter({hasText:'交通工程'}).first();
     await check(traffic,'major',2026,'2人',['581分','23766名','靠后8744名','581分','低19分']);
     await shot('ungrouped');return;
   }
   await search('武汉大学');
   const allMajors=async term=>{
     await search(term);
     const more=btn(page,'显示更多');
     const initial=await cards.count();
     const total=Number((await page.locator('.rec-total').innerText()).match(/(\d+) 条计划/)?.[1]);
     assert.ok(Number.isSafeInteger(total)&&total>=initial&&initial>0);
     if(term==='法学')assert.ok(total>initial,'法学案例必须跨页');
     for(let n=initial;n<total;n+=12){
       await more.click();
       assert.equal(await cards.count(),Math.min(total,n+12));
     }
     assert.equal(await more.count(),0);
     assert.equal(await cards.locator('.score-year[data-level="major"][data-year="2026"]').count(),total);
   };
   const card=cards.filter({hasText:'213 组]'});
   await card.waitFor();
   assert.match((await card.innerText()).replace(/\s/g,''),/最低分606分最低位次16047名比我位次/, '213 组缺少五项数据或顺序有误');
   if(p.year!=='2026'){
     await check(card,'group',2026,'2人',whu);
     assert.equal(await btn(card,'可填专业(1)').count(),0);
     assert.equal(await btn(card,'查看专业(1)').count(),1);
     await shot('past');return;
   }
   if(p.rank==='18500'){
     await check(card,'group',2026,'2人',['606分','16047名','靠前2453名','606分','高6分']);return;
   }
   if(p.score==='610'){
     await check(card,'group',2026,'2人',['606分','16047名','靠后1692名','606分','低4分']);return;
   }
   if(p.score==='606'){
     await check(card,'group',2026,'2人',['606分','16047名','同位次','606分','同分']);return;
   }
   await check(card,'group',2026,'2人',whu);
   const requirements=container=>container.filter({hasText:'选科要求'});
   await subject(requirements(card.locator('.rec-group-facts b')),'化','首选物理，再选化学');
   await subject(requirements(cards.filter({hasText:'107 组]'}).locator('.rec-group-facts b')),'不限','首选物理，再选不限');
   await shot('group');
   const n=await cards.count();assert.ok(n>1);
   assert.equal(await cards.locator('.score-year[data-level="group"][data-year="2026"]').count(),n);
   await btn(card,'可填专业(1)').click();
   const dlg=page.getByRole('dialog',{name:'可填专业'});
   await check(dlg.locator('.md-card').filter({hasText:'药学'}),'major',2026,'2人',blank);
   await subject(requirements(dlg.locator('.md-meta span')),'化','首选物理，再选化学');
   await schoolSubjects(page,dlg,'院校详情',[
     ['药学(中外合作办学)',2,'首选物理，再选化学','物理+化学',/武汉大学/]
   ],'首选物理，再选化学',width<760,name=>shot('school-213-'+name));
   await dlg.getByRole('tab',{name:/107/}).click();
   const law=dlg.locator('.md-card').filter({hasText:'法学'});
   await check(law,'major',2026,'2人',blank);
   await check(law,'major',2025,'5人',law25);
   await check(law,'major',2024,'5人',law24);
   await subject(requirements(dlg.locator('.md-meta span')),'不限','首选物理，再选不限');
   await shot('law');
   const econ=dlg.locator('.md-card').filter({hasText:'数智经济'});
   await check(econ,'major',2024,'2人',['648分','2511名','靠前16365名','654分','高54分']);
   const big=dlg.locator('.md-card').filter({hasText:'大数据管理'});
   await check(big,'major',2025,'5人',['644分','3097名','靠前15779名','650分','高50分']);
   await check(big,'major',2024,'5人',['646分','2730名','靠前16146名','652分','高52分']);
   await btn(law,'历年录取').click();
   const past=page.getByRole('dialog',{name:'历年录取'});
   await check(past,'major',2025,'5人',law25);await check(past,'major',2024,'5人',law24);
   await btn(past,'关闭').click();await btn(dlg,'关闭').click();
   await search('绥化学院');
   const mixed=cards.filter({hasText:'绥化学院'});
   await btn(mixed,'可填专业(5)').click();
   assert.match(await dlg.locator('.md-meta').innerText(),/选科要求\s*详见各专业/);
   const chem='物理,化学(2门科目考生均须选考方可报考)';
   const rows=[
     ['财务管理',2,'首选物理，再选不限','不提科目要求',/校方专业代码 120204.*第 4 条/s],
     ['数学与应用数学（师范类）',3,'首选物理，再选化学',chem,/校方专业代码 070101.*第 5 条/s],
     ['电气工程及其自动化',3,'首选物理，再选化学',chem,/校方专业代码 080601.*第 6 条/s],
     ['电子信息工程',3,'首选物理，再选化学',chem,/校方专业代码 080701.*第 7 条/s],
     ['计算机科学与技术',3,'首选物理，再选化学',chem,/校方专业代码 080901.*第 8 条/s]
   ];
   for(const title of ['院校详情','院校分析'])
     await schoolSubjects(page,dlg,title,rows,'详见各专业',width<760,name=>shot('mixed-'+title+'-'+name));
   await btn(dlg,'关闭').click();
   await search('华南理工大学');
   await check(cards.filter({hasText:'216 组]'}),'group',2026,'5人',whu);
   await btn(page,'投档线查询').click();
   const lookup=page.getByRole('dialog',{name:'投档线查询'});
   await lookup.getByLabel('院校名称或代号').fill('中南大学');
   const special=lookup.locator('li').filter({hasText:'第319组'});
   await check(special,'group',2026,'15人',['610分','14355名','靠前4521名','610分','高10分']);
   await check(special,'group',2025,'17人',['605分','13804名','靠前5072名','611分','高11分']);
   await check(special,'group',2024,'6人',['605分','12426名','靠前6450名','614分','高14分']);await shot('special');
   await subject(special.locator('.rec-qualification'),'化且生','首选物理，再选化学且生物');
   await btn(special,'查看计划（5）').click();
   const psych=special.locator('.rec-special-major').filter({hasText:'精神医学'});
   await check(psych,'major',2026,'2人',blank);
   assert.match(await psych.locator('strong').first().innerText(),/精神医学.*首选物理，再选化学且生物/);
   await check(psych,'major',2025,'2人',['618分','9205名','靠前9671名','624分','高24分']);
   await check(psych,'major',2024,'2人',['606分','12053名','靠前6823名','615分','高15分']);
   assert.equal(await btn(special,'加入志愿表').count(),0);
   await btn(lookup,'关闭').click();
   await ui431.priority(page,'专业');await allMajors('法学');
   const major=cards.filter({hasText:'武汉大学'}).filter({hasText:'107 组]'});
   await check(major,'major',2025,'5人',law25);
   await check(major,'major',2024,'5人',law24);
   await check(major,'major',2026,'2人',blank);await shot('major');
   const lawRequirement='首选物理，再选不限',chemistry='首选物理，再选化学';
   await subject(major.locator('.rec-metrics span').filter({hasText:'选科要求'}),'不限',lawRequirement);
   assert.ok(await major.getByText(lawRequirement+' · 计划 2 人',{exact:true}).isVisible());
   await readRequirement(major,lawRequirement,'物理',width<760,()=>shot('subject-major'));
   if(width<760)await readRequirement(major,lawRequirement,'物理',true,()=>shot('subject-major-bottom'),true);
   await major.locator('.rf-add').click();
   await subject(dlg.locator('.md-meta span').filter({hasText:'选科要求'}),'不限',lawRequirement);
   await readRequirement(dlg.locator('.md-card').filter({hasText:'法学'}),lawRequirement,'物理',width<760,()=>shot('subject-picker'));
   await ui431.savePick(page,1);
   await btn(page.locator('.vs-nav'),'志愿表(1)').click();
   const filled=page.locator('.vs-main .vs-row[data-index="1"]');
   await btn(filled,'已填专业1').waitFor();
   assert.match(await filled.innerText(),/武汉大学.*107/s);
   await subject(filled.locator('.vs-facts span').filter({hasText:'选科要求'}),'不限',lawRequirement);
   const expand=btn(filled,'已填专业1');
   if(await expand.getAttribute('aria-expanded')!=='true')await expand.click();
   await readRequirement(filled.locator('.vs-major').filter({hasText:'法学'}),lawRequirement,'物理',width<760,()=>shot('subject-sheet'));
   if(width<760)await readRequirement(filled.locator('.vs-major').filter({hasText:'法学'}),lawRequirement,'物理',true,()=>shot('subject-sheet-bottom'),true);
   await shot('subject-saved');
   await btn(page.locator('.vs-nav'),'模拟填报').click();await field.waitFor();
   await ui431.priority(page,'专业');
   await allMajors('软件工程');
   const software=cards.filter({hasText:'中南大学'}).filter({hasText:'107 组]'});
   await check(software,'major',2025,'27人',['635分','4716名','靠前14160名','641分','高41分']);
   await check(software,'major',2024,'27人',['638分','3912名','靠前14964名','645分','高45分']);
   await subject(software.locator('.rec-metrics span').filter({hasText:'选科要求'}),'化',chemistry);
   await readRequirement(software,chemistry,'物理+化学',width<760,()=>shot('subject-software'));
   await shot('software');
 }catch(e){await shot('failure');throw e}
 finally{held?.dispose();await ctx.close();assert.deepEqual(errors,[]);assert.deepEqual(attempts,[])}
}
async function scaledReadings(failed,channel){
 // Host scaling affects Chromium's scroll grid independently of the emulated screen.
 for(const scale of [1,1.25,1.4,1.45]){
   const browser=await chromium.launch({channel,args:['--force-device-scale-factor='+scale]});
   try{
     const check=async(width,height,first,action,moveAfterFirst=false)=>{
       const name='source-return-law-'+first+'-scale-'+Math.round(scale*100)+
         (action==='wheel-prior'?'-wheel-prior':moveAfterFirst?'-move':'');
       try{
         await run(browser,width,height,{},name,{origin:'law',first,action,scale,moveAfterFirst});
         console.log('PASS',base,width,{},name);
       }catch(e){failed.push(e);console.error('FAIL',base,width,{},name,e)}
     };
     if(scale===1.25||scale===1.45){
       await check(320,568,2024,'wheel-prior');
       await check(1280,820,2025,'wheel-prior');
     }
     if(scale!==1.25)for(const first of [2024,2025]){
       await check(375,812,first,'swipe-chosen');
       if(scale===1)await check(375,812,first,'swipe-chosen',true);
     }
   }finally{await browser.close()}
 }
}
(async()=>{
 const channel=process.env.BROWSER_CHANNEL||(process.platform==='win32'?'chrome':undefined);
 const browser=await chromium.launch({channel});
 const failed=[];
 try{
  for(const [width,height,patch,scenario,delay] of [
    ...delayed.cases,...titles.cases,
    [320,568,{},'source-return'],[375,551,{},'source-return'],[640,360,{},'source-return'],
    [375,812,{},'source-return-tall'],[1280,820,{},'source-return'],
    [320,568,{},'source-return-law'],[375,812,{},'source-return-law'],[640,360,{},'source-return-law'],[1280,820,{},'source-return-law'],
    [320,568,{},'subject-note'],[375,551,{},'subject-note'],[640,360,{},'subject-note'],
    [320,568,{},'subject-edge'],[375,812,{},'subject-edge'],[640,360,{},'subject-edge'],
    [375,812,{subjects:['历史','化学','生物'],rank:''},'hn-history'],
    [1280,820,{subjects:['历史','思想政治','地理'],rank:''},'hn-history'],
    [375,812,{subjects:['历史','思想政治','地理'],rank:''},'sheet-ref'],[320,640,{},'campus'],[375,812,{province:'江西',rank:'',subjects:['历史','思想政治','地理']},'blcu'],
    [320,690,{province:'江西',rank:'',subjects:['物理','化学','思想政治']},'blcu-groups'],
    [375,812,{province:'江西',rank:''},'blcu'],[375,812,{province:'湖北',rank:''},'bua'],
    [320,720,{province:'湖北',rank:''},'nefu'],[1280,820,{province:'湖北',rank:''},'nefu'],[375,812,{},'curriculum'],[1280,820,{},'curriculum'],
    [375,812,{},'closest'],[1280,820,{province:'江西',rank:''},'closest'],[320,680,{province:'湖北',rank:''},'closest'],
    [375,812,{province:'江西',rank:'',subjects:['历史','化学','生物']},'hntou'],
    [320,690,{province:'江西',rank:''},'school-lines'],[1280,800,{province:'湖北',rank:''},'school-lines'],
    [375,812,{province:'江西',rank:'',subjects:['历史','化学','生物']},'school-lines'],
    [375,812,{province:'湖北',rank:'',subjects:['历史','化学','生物']},'school-lines'],
    [375,812,{},'school-source'],[375,812,{},'blank-first'],[375,812,{},'batch-label'],
    [375,812,{subjects:['物理','化学','思想政治']},'hn-physics'],[1280,800,{subjects:['物理','生物','地理']},'hn-physics'],[375,812,{},'direction'],[320,640,{},'conflict'],[375,812,{},'rounds'],[375,812,{},'cugb'],[1280,820,{},'qau'],[320,640,{},'qau'],[1280,820,{}],[375,812,{}],[320,640,{}],[1280,820,{rank:'18500'}],
    [375,812,{score:'606',rank:'16047'}],[320,640,{score:'610',rank:'14355'}],[375,812,{year:'2029',rank:''}],[375,812,{province:'江西',rank:''}],
    [375,812,{province:'湖北',rank:''}],[1280,820,{province:'湖北',subjects:['历史','化学','生物'],rank:''}]]){
    try{await run(browser,width,height,patch,scenario,delay);console.log('PASS',base,width,patch,scenario||'standard')}
    catch(e){failed.push(e);console.error('FAIL',base,width,patch,scenario||'standard',e)}
  }
 }finally{await browser.close()}
 await scaledReadings(failed,channel);
 assert.equal(failed.length,0);
})().catch(e=>{console.error(e);process.exitCode=1});
