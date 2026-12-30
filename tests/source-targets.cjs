'use strict';
// Approach the control before either response. Re-locating it to click afterwards
// would hide an accidental selection at the original screen position.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const reportFailure=require('./report-admissions-failure.cjs');
const {approach,measure,viewports}=require('./source-viewports.cjs');
const orders=[[2024,2025],[2025,2024]];
const picker=[
 [390,842,'add'],[390,844,'again'],[393,852,'again'],[390,844,'holdSource'],
 [390,842,'holdAdd'],[412,874,'law'],[412,915,'add']
];
const warned=[[300,640,'firstWarn'],[320,568,'firstWarn'],[390,844,'firstWarn'],[1440,1200,'firstWarn']];
const narrow=[[300,640],[312,600,'firstLow'],[320,568,'firstLow'],[761,820,'firstLow'],
 [280,640,'firstSix'],[300,640,'firstSix'],[320,640,'firstSix'],[390,844,'firstSix']];
const sheet=[[390,844],[375,812],[320,568],[760,820],[1041,1050],[1180,1050],[1366,1060],[1440,1200]];
const profile={province:'湖南',year:'2026',batch:'本科批',examType:'普通类',track:'新高考选科',
 subjects:['物理','化学','生物'],score:'600',rank:'18876',scoreMode:'estimate'};
const entry={id:'e1',order:0,schoolId:'scut',majorId:'',groupCode:'115',planId:'scut-hn-26-047',
 planMajor:'计算机类（含计算机科学与技术、信息安全）',note:'',adjustment:'不服从',sheetPosition:1};
const plan={id:'a',name:'测试志愿',year:'2026',province:'湖南',entries:{e1:entry},createdAt:'fixed',updatedAt:'fixed'};
// SCUT 115, plans 046, 040, 043, 044, 045 and 047 in the Hunan 2026 table.
// Use the real order in this synthetic sheet and verify the last, not the first, source.
const multiple=[
 ['046','数学类（含数学与应用数学、信息与计算科学、统计学）'],
 ['040','工科试验班（卓越人才班）（含电气工程及其自动化（卓越班）、能源与动力工程（低碳与智慧能源卓越班）、软件工程（卓越班）、软件工程（工软卓越班）、电子科学与技术（卓越班）、食品科学与工程（未来食品卓越班））'],
 ['043','工科试验班（智能装备与先进制造）（含机械工程、机械电子工程、智能车辆工程、工业设计）'],
 ['044','工科试验班（生命科学与健康工程）（含食品科学与工程、食品质量与安全、生物工程、生物制药、生物技术）'],
 ['045','工科试验班（院士特色班）（含机械类（院士特色班）、材料类（院士特色班）、建筑类（院士特色班）、智能建造（院士特色班））'],
 ['047',entry.planMajor]
].map(([number,planMajor],order)=>({...entry,id:'e'+(order+1),planMajor,planId:'scut-hn-26-'+number,order}));
// GUET 107, local vs national bonus scopes disagree in 2024. Keep
// the score and its warning, with no derived rank or equivalent score.
const guet={...entry,schoolId:'school-4145010595',groupCode:'107',planId:'hn26-near-guet-0-r8',planMajor:'计算机科学与技术'};
const conflict={...plan,entries:{e1:guet}};
const legal={...entry,schoolId:'whu',majorId:'major-030101K',groupCode:'107',planId:'whu-whu-plan-18-2026-da39a3-15',planMajor:'法学'};
const lawBook={...plan,entries:{e1:legal}};
const six={...plan,entries:Object.fromEntries(multiple.map(row=>[row.id,row]))};
const entries=page=>page.evaluate(()=>{
 const book=JSON.parse(localStorage.getItem('gaojiu:admissions-plans:1'));
 return book?Object.values(book.plans[book.activeId].entries).map(e=>[e.groupCode,e.planId,e.planMajor,e.schoolId]):[];
});
const frames=page=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
const figures=async row=>(await row.locator(':scope > span b').allTextContents()).map(s=>s.trim());
const centre=(locator,aim)=>locator.evaluate((node,aim)=>{
 const r=node.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
 const hit=document.elementFromPoint(aim?.x??x,aim?.y??y);
 return {x,y,hit:node.contains(hit),at:hit?.localName,focus:document.activeElement===node,scroll:scrollY,
  panel:node.closest('.md-body')?.scrollTop,selected:document.querySelectorAll('.md-add[aria-pressed=true]').length,
  opened:node.closest('details')?.open,events:window.__targetLog};
},aim);
// Narrative and comparison use the same six fields at group and major level.
// Measure the saved group itself, including a backup outside the main list.
async function groupChecks(host,stage,checks,pharmacy=false){
 const rows=host.locator('.vs-year[data-level=group]');
 const years=await rows.evaluateAll(nodes=>nodes.map(n=>n.dataset.year));
 assert.equal(years.filter(y=>y==='2026').length,1,'current group score row');
 assert.equal(new Set(years).size,years.length);
 for(const [i,year] of years.entries()){
  const row=rows.nth(i),values=await figures(row),size=await measure(row);
  assert(await row.isVisible());
  assert.equal(values.length,6);
  if(pharmacy&&year==='2026')assert.deepEqual(values,['2人','606分','16047名','靠前2829名','606分','高6分']);
  checks.push({stage,values,...size});
  assert(size.width>0&&size.overflow===0,'group score width '+stage+' '+year);
  assert.deepEqual(size.brokenAmounts,[],'keep group digits and unit on one line '+stage+' '+year);
  assert.deepEqual([size.escaped,size.split],[[],[]],'keep each group value with its unit '+stage+' '+year);
 }
}
async function detail(page,title,all=false,finger=false){
 const view=page.locator('.vs-sheet');
 if(!await view.isVisible())await page.locator('.vs-nav').getByRole('button',{name:'志愿表(1)',exact:true}).click();
 const radio=view.getByRole('radio',{name:'详细模式'});
 if(finger)await radio.tap();else await radio.check();
 const expand=view.getByRole('button',{name:all?'已填专业6':'已填专业1',exact:true});
 if(await expand.getAttribute('aria-expanded')!=='true'){
  if(finger)await expand.tap();else await expand.click();
 }
 const card=view.locator('.vs-main .vs-major-info');
 await card.last().locator('h4').waitFor();
 assert.deepEqual(await card.locator('h4').allTextContents(),all?multiple.map(m=>m.planMajor):[title]);
 return card.last();
}
async function openPicker(page,law,blank){
 if(blank){
  const form=page.locator('.exam-dialog[open]');
  await form.locator('[name=province]').selectOption('湖南');
  for(const subject of profile.subjects)await form.locator('input[value="'+subject+'"]').check();
  await form.locator('[name=year]').selectOption('2029');
  await form.locator('[name=score]').pressSequentially('600');
  await form.locator('.exam-range').filter({hasText:'2026 年物理类同分位次 18384–18876'}).waitFor();
  assert.equal(await form.locator('[name=rank]').inputValue(),'18876');
  await form.locator('[name=year]').selectOption('2026');
  await form.locator('.exam-start').tap();
 }
 await page.locator('[data-rec-search]').fill('武汉大学');
 const group=page.locator('article.rec-card').filter({hasText:'213 组'}).filter({hasText:'武汉大学'});
 const metrics=group.locator('.rec-year[data-level=group][data-year="2026"]');
 await metrics.waitFor();
 assert.deepEqual(await figures(metrics),['2 人','606 分','16047 名','靠前 2829 名','606 分','高 6 分']);
 const picker=page.locator('dialog.md-picker[open]');
 await group.locator('.rec-expand').tap();await picker.waitFor();
 if(law){
  await picker.getByRole('tab',{name:/107/}).tap();
 }
 return picker;
}
// The backup list has its own ten positions. A hidden section still has
// ten rows in the DOM, so check its accessible region and the actual taps.
async function spareFlow(page,slot,touch,states,shot,requests,gates,order,groups){
 const populated=slot===10;
 const mode=text=>page.getByRole('radio',{name:text,exact:true}).check();
 const sheet=page.locator('.vs-sheet');
 const spare=sheet.getByRole('region',{name:'备选志愿',exact:true});
 const row=spare.locator('.vs-row[data-index="'+slot+'"]');
 const button=(host,name)=>host.getByRole('button',{name,exact:true});
 const nav=button(page.locator('.vs-nav'),populated?'志愿表(1)':'志愿表');
 const snapshot=()=>page.evaluate(()=>{
  const data=JSON.parse(localStorage.getItem('gaojiu:admissions-plans:1'));
  return Object.values(data.plans[data.activeId].entries).filter(Boolean)
   .map(e=>[e.planId,e.planMajor,!!e.reserve,e.sheetPosition,e.schoolId,e.groupCode]).sort();
 });
 const original=populated?[[entry.planId,entry.planMajor,false,1,'scut','115']]:[];
 const chosen=[...original,['whu-whu-plan-18-2026-da39a3-74','药学(中外合作办学)',true,slot,'whu','213']].sort();
 async function region(table=false){
  assert.equal(await spare.count(),1,'one accessible backup section');
  assert.equal(await sheet.locator('.vs-reserve').count(),1,'no placeholder may claim the backup class');
  assert(await spare.getByRole('heading',{name:'备选志愿',exact:true}).isVisible());
  assert.equal(await spare.locator('.vs-row').count(),table?0:10);
  assert.equal(await sheet.locator('.vs-main .vs-row').count(),table?0:45);
  assert(await nav.isVisible(),'backup selections do not count towards the main list');
 }
 async function aimAt(target,stage){
  await target.evaluate(n=>n.scrollIntoView({behavior:'instant',block:'center'}));
  await frames(page);
  const point=await centre(target);
  assert(point.hit,'visible '+stage);
  states.push({stage,...point});await shot(stage);
  return point;
 }
 async function tapAt(target,point,stage){
  await target.evaluate(n=>{
   window.__targetLog=[];
   for(const k of ['pointerdown','pointerup','click'])document.addEventListener(k,e=>{
    window.__targetLog.push([k,e.isTrusted,n.contains(e.target)]);
   },{once:true,capture:true});
  });
  if(touch)await page.touchscreen.tap(point.x,point.y);else await page.mouse.click(point.x,point.y);
  await frames(page);
  const events=await page.evaluate(()=>window.__targetLog);
  states.push({stage,events});
  assert.deepEqual(events,['pointerdown','pointerup','click'].map(k=>[k,true,true]));
 }
 await sheet.locator('.vs-summary').waitFor();
 await mode('精简模式');await region();
 const add=button(row,'添加');
 await aimAt(add,'compact');await mode('详细模式');
 if(populated){
  const owner=await detail(page,entry.planMajor);
  await groupChecks(sheet.locator('.vs-main'),'detail',groups);
  for(const y of order)await owner.getByText(y+' 年查询中…',{exact:true}).waitFor();
 }
 await region();
 const point=await aimAt(add,'detail');
 for(const y of order){
  gates.get(y).resolve();
  if(populated){
   const annual=sheet.locator('.vs-main .vs-major-info .vs-year[data-year="'+y+'"]');
   await annual.waitFor();
   assert.equal((await figures(annual))[1],y===2024?'645分':'639分');
   await frames(page);
   const current=await centre(add,point);
   states.push({stage:String(y),...current});
   assert(current.hit&&Math.abs(current.y-point.y)<=1,'late history must keep the backup slot reachable');
  }
 }
 if(populated)assert.deepEqual([...requests].sort(),[2024,2025]);
 await tapAt(add,point,'add');
 await page.locator('.vs-place').filter({hasText:'正为备选'+slot+'选择院校专业组'}).waitFor();
 await page.locator('[data-rec-search]').fill('武汉大学');
 await page.locator('.rec-expand[data-group="213"]').click();
 const picker=page.locator('dialog.md-picker[open]');
 await picker.waitFor();assert.equal(await picker.locator('.md-add[aria-pressed=true]').count(),0);
 await button(picker,'加入志愿表').click();
 assert.deepEqual(await snapshot(),original,'selection must remain a draft until save');
 await button(picker,'保存志愿').click();await picker.waitFor({state:'detached'});
 await button(page,'备选'+slot+'·已选1').waitFor();
 await nav.click();
 for(const stage of ['saved','reopened']){
  if(stage==='reopened')await page.reload({waitUntil:'domcontentloaded'});
  await mode('精简模式');await region();
  assert.deepEqual(await snapshot(),chosen);
  await mode('详细模式');await region();
  const expand=button(row,'已填专业1');
  if(await expand.getAttribute('aria-expanded')!=='true'){
   const dest=await aimAt(expand,stage+'-button');
   await tapAt(expand,dest,stage+'-expand');
  }
  await row.locator('.vs-major-info h4').waitFor();
  await groupChecks(row,stage,groups,true);
  assert.equal(await row.locator('.vs-major-info h4').innerText(),'药学(中外合作办学)');
  await mode('表格模式');await region(true);
  const title=spare.getByRole('cell',{name:'药学(中外合作办学)',exact:true});
  await aimAt(title,stage+'-table');
  const result=await snapshot();
  states.push({stage,rows:result});assert.deepEqual(result,chosen);
 }
}
async function run(browser,{site,output,minimum=false},[width,height,action='first',input,y],order){
 const name=['target',width,height,order[0],action].join('-')+(minimum?'-min16':input?'-'+input+y:''),base=site||'http://targets.test/';
 const slot=action==='spare1'?1:action==='spare10'?10:0;
 const finger=input==='finger',touch=input?finger:width<=760,first=action.startsWith('first'),blank=action==='add'&&width===390;
 const all=action==='firstSix',low=all||action==='firstLow';
 const warning=action==='firstWarn';
 const book=action==='firstLaw'?lawBook:warning?conflict:all?six:slot===1?{...plan,entries:{}}:plan;
 const law=action==='law'||action==='firstLaw',source=first||action==='again'||action==='holdSource',held=action.startsWith('hold');
 const title=warning?guet.planMajor:law?'法学':first?entry.planMajor:'药学(中外合作办学)';
 const gestures=[],layout=[],groups=[],errors=[],states=[],requests=[],gates=new Map(order.map(y=>[y,Promise.withResolvers()]));
 const store=blank?[]:[{name:'gaojiu:admissions-profile:1',value:JSON.stringify(low?{...profile,score:'400',rank:'221240'}:profile)}];
 if(first||slot)store.push({name:'gaojiu:admissions-plans:1',value:JSON.stringify({activeId:'a',plans:{a:book}})});
 const ctx=await browser.newContext({viewport:{width,height},isMobile:touch,hasTouch:touch,serviceWorkers:'block',
  reducedMotion:'reduce',storageState:{cookies:[],origins:[{origin:new URL(base).origin,localStorage:store}]}});
 const page=await ctx.newPage();
 page.setDefaultTimeout(site?45000:10000);
 const shot=async stage=>{if(output)await page.screenshot({path:path.join(output,name+'-'+stage+'.png')})};
 const press=({x,y})=>touch?page.touchscreen.tap(x,y):page.mouse.click(x,y);
 const record=async(stage,target,aim)=>{
  await frames(page);
  const view=await centre(target,aim);
  states.push({stage,...view});await shot(stage);
  return view;
 };
 try{
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400)errors.push([new URL(r.url()).pathname,r.status()])});
  await ctx.route('**/*',async route=>{
   const request=route.request(),url=new URL(request.url());
   if(request.method()!=='GET'||!url.href.startsWith(base)){errors.push('unexpected request');return route.abort()}
   const year=url.pathname.match(/province-43-admission-(202[45])-01\.json$/);
   if(year){const y=Number(year[1]);requests.push(y);await gates.get(y).promise}
   if(site)return route.continue();
   return route.fulfill({path:path.join('dist',url.pathname.slice(1)||'index.html')});
  });
  await page.clock.setFixedTime(new Date('2026-12-31T02:00:00Z'));
  await page.goto(base+'#admissions/'+(blank?'profile':first||slot?'plans?view=sheet':'plans'),{waitUntil:'domcontentloaded'});
  if(slot){
   await spareFlow(page,slot,touch,states,shot,requests,gates,order,groups);
   assert.deepEqual(errors,[]);console.log('PASS',name);return;
  }
  const dialog=first?null:await openPicker(page,law,blank);
  const card=first?await detail(page,title,all,finger):dialog.locator('.md-card').filter({hasText:title});
  const summary=card.locator('summary').filter({hasText:'查看计划与来源'}),add=card.locator('.md-add');
  for(const y of order)await card.getByText(y+' 年查询中…',{exact:true}).waitFor();
  await frames(page);
  if(first){
   await groupChecks(page.locator('.vs-main'),'detail',groups);
   if(warning){
    assert.equal(await card.locator('.vs-year .rec-warning').count(),0);
    assert.doesNotMatch(await card.innerText(),/591分|593分|暂停换算/);
   }
   const pos=await centre(summary);
   if(!minimum&&width>=1366)assert(pos.hit,'first source in desktop viewport');
   if(finger)gestures.push(...await approach(page,summary,y));
   else if(input||!pos.hit){
    const dy=Math.round(pos.y-(y??height*.47));
    await page.mouse.move(width-23,height/2);
    await page.mouse.wheel(0,dy);
    await page.waitForFunction(top=>Math.abs(scrollY-Math.min(document.scrollingElement.scrollHeight-innerHeight,Math.max(0,top)))<2,pos.scroll+dy);
   }
  }else{
   assert.deepEqual(await figures(card.locator('.md-year[data-year="2026"]')),['2人','—','—','—','—','—']);
   for(const open of [true,false]){
    const at=await centre(summary);
    if(!at.hit)await summary.tap();else await press(at);
    await frames(page);
    assert.equal((await centre(summary)).opened,open);
    assert(await dialog.locator('.md-save').isDisabled());
    assert.deepEqual(await entries(page),[]);
   }
  }
  const control=source?summary:add;
  await control.evaluate(node=>{
   window.__targetLog=[];
   for(const type of ['pointerdown','pointerup','click'])document.addEventListener(type,event=>{
    window.__targetLog.push([type,event.isTrusted,node.contains(event.target),event.target.localName]);
   },true);
  });
  if(law&&!first)await control.evaluate(n=>n.scrollIntoView({block:'center',behavior:'instant'}));
  const aim=await record('before',control);
  assert(aim.hit&&!aim.selected,'initial hit');
  if(input)assert(Math.abs(aim.y-y)<6,'source reached without focus');
  if(first)assert(!aim.focus&&!aim.opened,'first approach must not have opened or focused the source');
  const session=held?await ctx.newCDPSession(page):null;
  if(held)await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x:aim.x,y:aim.y}]});
  for(const year of order){
   assert.equal(requests.filter(y=>y===year).length,1);
   gates.get(year).resolve();
   if(first||law){
    const row=card.locator((first?'.vs-year':'.md-year')+'[data-year="'+year+'"]');
    await row.waitFor();
    const values=warning?{2025:['593分','19030名','靠后154名','599分','低1分'],2024:['591分','—','—','—','—']}:
     low?{2025:['639分','3975名','靠前217265名','645分','高245分'],2024:['645分','2862名','靠前218378名','651分','高251分']}:
     law?{2025:['647分','2614名','靠前16262名','653分','高53分'],2024:['653分','1958名','靠前16918名','658分','高58分']}:
     {2025:['639分','3975名','靠前14901名','645分','高45分'],2024:['645分','2862名','靠前16014名','651分','高51分']};
    assert.deepEqual((await figures(row)).slice(1),values[year]);
    if(first){
     const size=await measure(row);
     if(minimum||input)layout.push(size);
     assert.deepEqual(size.brokenAmounts,[],'keep major digits and unit on one line '+year);
     if(minimum)assert(size.font>=16,'browser text minimum must be effective');
     if(input==='wheel')assert(size.scrollbar>0,'use a real scrollbar');
     assert.equal(size.overflow,0,'no score or notice crosses the edge of its column');
     assert.deepEqual([size.escaped,size.split],[[],[]],'fit the tab labels and keep values with their units');
    }
    if(warning){
     const alert='2024 年位次与适用的分段口径不符，暂停换算。';
     const pending=year===2025&&year===order[0];
     assert.deepEqual(await card.locator('.vs-year .rec-warning').allInnerTexts(),pending?[]:[alert]);
     if(year===2024)assert(await row.getByText(alert,{exact:true}).isVisible());
    }else if(first&&!law&&year===2025)assert.match(await row.innerText(),/专业类参考.*计算机类.*所含专业/s);
   }else{
    await card.getByText(year+' 年暂无可核资料',{exact:true}).waitFor();
    assert.equal(await card.locator('.md-year[data-year="'+year+'"]').count(),0);
   }
   if(year===order[0])await card.getByText(order[1]+' 年查询中…',{exact:true}).waitFor();
   const point=await record(String(year),control,aim);
   assert.equal(point.selected,0);
   if(!first)assert.deepEqual(await entries(page),[]);
  }
  if(held)await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  else await press(aim);
  const actual=await record('clicked',control,aim);
  assert.equal(actual.selected,source?0:1,'only an intentional add may select a major');
  if(source)assert(actual.opened,'source must open');
  assert.deepEqual(actual.events.map(e=>e.slice(0,3)),['pointerdown','pointerup','click'].map(k=>[k,true,true]));
  for(const point of states.slice(1,3)){
   assert(point.hit&&Math.abs(point.y-aim.y)<=1&&Math.abs(point.x-aim.x)<=1,'original coordinate through '+point.stage);
   assert.equal(point.scroll,aim.scroll,'no document jump');
   if(first)assert(!point.focus&&!point.opened);
  }
  assert.deepEqual([...requests].sort(),[2024,2025]);
  if(first){
   assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('gaojiu:admissions-plans:1')).plans),{a:book});
   assert.equal(await page.locator('.vs-main .vs-major-info details[open]').count(),1);
  }else{
   assert.deepEqual(await entries(page),[]);
   assert.equal(await dialog.locator('.md-save').isDisabled(),source);
   if(!source){
    assert.equal(await add.getAttribute('aria-pressed'),'true');
    await dialog.locator('.md-save').tap();await dialog.waitFor({state:'detached'});
    for(const stage of ['saved','reopened']){
     if(stage==='reopened')await page.reload({waitUntil:'domcontentloaded'});
     await detail(page,title);
     await groupChecks(page.locator('.vs-main'),stage,groups,!law);
     const rows=await entries(page);
     assert.deepEqual(rows,[[law?'107':'213','whu-whu-plan-18-2026-da39a3-'+(law?'15':'74'),title,'whu']]);
     states.push({stage,rows});await shot(stage);
    }
   }
  }
  assert.deepEqual(errors,[]);
  console.log('PASS',name);
 }catch(e){await reportFailure(name,e,states,()=>shot('failed'))}
 finally{
  for(const gate of gates.values())gate.resolve();
  if(output)fs.writeFileSync(path.join(output,name+'.json'),JSON.stringify({base,name,states,errors,requests,layout,gestures,groups}));
  await ctx.close();
 }
}
module.exports=async function sourceTargets(browser,{site,output}={}){
 if(site)assert(['https://139.199.78.12/zhaopin/','https://tanghongliang1024-boop.github.io/zhaopin/'].includes(site));
 if(output)fs.mkdirSync(output,{recursive:true});
 assert.equal(picker.length,7);assert.equal(sheet.length,8);assert.equal(orders.length,2);
 for(const [w,h] of [[390,844],[320,568],[1280,820]]){
  await run(browser,{site,output},[w,h,'spare1'],orders[0]);
  await run(browser,{site,output},[w,h,'spare10'],orders[w===320?0:1]);
 }
 assert.equal(narrow.length,8);assert.equal(warned.length,4);
 for(const order of orders)for(const spec of [...warned,...narrow,...picker,...sheet])await run(browser,{site,output},spec,order);
 await viewports(run,orders,{site,output});
};
module.exports.viewports=async output=>{
 fs.mkdirSync(output,{recursive:true});
 await viewports(run,orders,{output});
};
if(require.main===module){
 const {chromium}=require('playwright');
 (async()=>{
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||(process.platform==='win32'?'chrome':undefined)});
  try{await module.exports(browser,{site:process.env.TARGET_SITE,output:process.env.TARGET_EVIDENCE})}
  finally{await browser.close()}
 })().catch(e=>{console.error(e);process.exitCode=1});
}
