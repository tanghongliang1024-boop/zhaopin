'use strict';
// A response may arrive while a finger is approaching the summary. Never
// locate it afresh for the tap that is expected to use the original coordinates.
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const reportFailure=require('./report-admissions-failure.cjs');
const law={id:'e1',order:0,schoolId:'whu',majorId:'',groupCode:'107',planId:'whu-whu-plan-18-2026-da39a3-15',
 planMajor:'法学',note:'',adjustment:'不服从',sheetPosition:1};
const profile={province:'湖南',year:'2026',batch:'本科批',examType:'普通类',track:'新高考选科',
 subjects:['物理','化学','生物'],score:'600',rank:'18876',scoreMode:'estimate'};
const plan={id:'a',name:'测试志愿',year:'2026',province:'湖南',entries:{e1:law},createdAt:'fixed',updatedAt:'fixed'};
const computing={...law,schoolId:'scut',groupCode:'115',planId:'scut-hn-26-047',planMajor:'计算机类（含计算机科学与技术、信息安全）'};
const cases=[
 [375,812,2024,'directMouse',300],
 [761,820,2024,'directTouch',220],[960,680,2024,'directMouse',200],
 [960,680,2025,'directTouch',200],[1041,820,2025,'directMouse',200],
 [1280,820,2024,'directMouse',210],[375,812,2025,'directTouch',300],
 [1041,300,2024,'directKeys',170],
 [960,680,2024,'plainPointer'],[960,680,2025,'plainTouch'],
 [1040,820,2025,'tablet'],[768,1024,2024,'tablet'],
 [375,812,2024,'edgeTouch'],[375,812,2025,'edgeTouch'],[375,812,2024,'edgeMouse'],[375,812,2025,'edgeMouse'],
 [375,812,2025,'edgeLinkTouch'],[375,812,2024,'edgeLinkMouse'],
 [320,568,2025,'noAnchor'],[375,812,2024,'noAnchor'],
 [320,568,2024,'wrapped'],[375,812,2025,'wrapped'],
 [1280,820,2025,'retry'],[1440,900,2024,'retryLaw'],[375,812,2025,'retry'],[320,568,2024,'retryLaw'],
 [1041,820,2025,'retryLaw'],[1180,820,2024,'retry'],[375,812,2024,'outside'],[320,568,2025,'outside'],[1280,820,2024,'outside'],
 [375,812,2025,'wheel'],[1280,820,2024,'wheel'],[375,812,2024,'blur'],[1280,820,2025,'blur'],
 [320,568,2024,'link'],[375,812,2025,'link'],[1280,820,2024,'link'],
 [1280,820,2025,'pointer'],[1041,820,2024,'pointer'],[375,812,2024,'longHold'],
 [320,568,2024,'remark'],[375,812,2025,'remark'],[1280,820,2024,'remark'],
 [320,568,2024,'hold'],[375,812,2025,'hold'],[1040,820,2024,'hold'],
 [760,500,2025,'tap'],[761,820,2024,'tap'],[1180,820,2025,'large'],[1280,820,2024,'large'],
 [320,568,2025,'unverified'],[375,812,2024,'unverified'],[320,568,2025,'large'],[375,812,2024,'large'],[768,1024,2025,'tap'],[1041,820,2025,'tap'],[375,812,2025,'tap'],[375,812,2024,'tap'],[320,568,2025,'tap'],[640,360,2024,'tap'],[1280,820,2025,'tap']
];
const annual={2025:['647分','2614名','靠前16262名','653分','高53分'],2024:['653分','1958名','靠前16918名','658分','高58分']};
const computerRows={2025:['639分','3975名','靠前14901名','645分','高45分'],2024:['645分','2862名','靠前16014名','651分','高51分']};
const gates=()=>Object.fromEntries([2025,2024].map(y=>{
 let release;
 const wait=new Promise(resolve=>{release=resolve});
 return [y,{release,wait,count:0}];
}));
async function pressEdge(page,locator,touch,link,shot){
 const data=await locator.evaluate((n,link)=>{
  const r=Array.from(n.getClientRects()).at(-1);
  if(link)n.addEventListener('click',e=>e.preventDefault(),{once:true});
  const seen=window.__edgeEvents=[];
  for(const type of ['pointerdown','pointerup','click','wheel']){
   document.addEventListener(type,e=>seen.push([type,n.contains(e.target),e.isTrusted,e.target.localName]),true);
  }
  return {x:Math.floor(r.left+r.width/2),y:r.top+r.height/2,end:r.bottom,scroll:scrollY};
 },link);
 const point={x:data.x,y:47},amount=Math.round(data.end-50);
 await page.mouse.move(data.x,data.y);
 await page.mouse.wheel(0,amount);
 await page.waitForFunction(y=>Math.abs(scrollY-y)<2,data.scroll+amount);
 const inspect=()=>locator.evaluate((n,p)=>{
  const r=Array.from(n.getClientRects()).at(-1);
  return {hit:n.contains(document.elementFromPoint(p.x,p.y)),atCenter:n.contains(document.elementFromPoint(p.x,r.top+r.height/2)),
    top:r.top,bottom:r.bottom,events:window.__edgeEvents};
 },point);
 const start=await inspect();
 assert(start.hit&&!start.atCenter&&start.events.some(e=>e[0]==='wheel'&&e[2]),'only edge is reachable');
 const client=touch?await page.context().newCDPSession(page):null;
 if(client)await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...point,id:1}]});
 else{await page.mouse.move(point.x,point.y);await page.mouse.down()}
 const down=await inspect();
 assert.deepEqual(down.events.at(-1).slice(0,3),['pointerdown',true,true]);
 await shot('down');
 return {point,down,inspect,async release(){
  if(client)await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  else await page.mouse.up();
  return inspect();
 }};
}
async function run(browser,{site,output},[width,height,first,action,aimY]){
 const name=['source',width,height,first,action].join('-'),base=site||'http://late-sheet.test/';
 const direct=action.startsWith('direct');
 const mobile=width<760||action==='tablet'||action==='plainTouch'||action==='directTouch';
 const pointer=action==='pointer'||action==='plainPointer';
 const failures=action.startsWith('retry'),waitAgain=gates();
 const pair=gates(),errors=[],states=[],order=[first,first===2024?2025:2024];
 const atEdge=action.startsWith('edge'),edgeLink=action.startsWith('edgeLink');
 const remark=atEdge||direct||pointer||['remark','tablet','plainTouch','wheel','blur','link','longHold','retry','outside','wrapped','noAnchor'].includes(action);
 const item=remark?computing:law;
 const book={...plan,entries:{e1:item}};
 const state={cookies:[],origins:[{origin:new URL(base).origin,localStorage:[
  {name:'gaojiu:admissions-profile:1',value:JSON.stringify(action==='large'?{...profile,rank:'221240',score:'400'}:action==='unverified'?{...profile,rank:'987654',score:'',manualRank:true}:profile)},
  {name:'gaojiu:admissions-plans:1',value:JSON.stringify({activeId:'a',plans:{a:book}})}
 ]}]};
 const ctx=await browser.newContext({storageState:state,viewport:{width,height},hasTouch:mobile,isMobile:mobile,serviceWorkers:'block',reducedMotion:'reduce'});
 const page=await ctx.newPage(),keyboard=page.keyboard;
 page.setDefaultTimeout(site?45000:9000);
 const shot=async suffix=>{if(output)await page.screenshot({path:path.join(output,name+'-'+suffix+'.png')})};
 const card=page.locator('.vs-main .vs-major-info').filter({hasText:item.planMajor});
 const info=card.locator('summary').filter({hasText:'查看计划与来源'});
 async function sampleAt(aim){
  return info.evaluate((n,aim)=>{
   const r=n.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
   const under=document.elementFromPoint(aim?.x??x,aim?.y??y);
   const size=[...n.closest('.vs-major-info').querySelector('.vs-history').children].map(el=>el.getBoundingClientRect().height);
   return {x,y,size,hit:n.contains(under),at:under?.localName,focus:document.activeElement===n,
    open:n.parentElement.open,scroll:scrollY,events:window.__sheetEvents};
  },aim);
 }
 async function observe(stage,aim){
  const sample=await sampleAt(aim);
  states.push({stage,...sample});await shot(stage);return sample;
 }
 async function settled(){
  await info.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
 }
 function stationary(aim,now,open){
  assert(now.open===open&&now.focus,'same disclosure and focus');
  assert(now.hit&&Math.abs(now.y-aim.y)<=1&&Math.abs(now.x-aim.x)<=1,
   'source must remain at original point after '+(open?'opening':'closing')+' '+JSON.stringify([aim.x,aim.y,now.x,now.y]));
 }
 function activation(aim,last,next,kind){
  const events=next.events.slice(last.events.length);
  const actual=events.filter(e=>['pointerdown','pointerup','click'].includes(e[0]));
  const names=kind==='keyboard'?['click']:['pointerdown','pointerup','click'];
  assert.deepEqual(actual.map(e=>[e[0],e[1],e[2],e[6]]),
   names.map(name=>[name,'summary',true,kind==='keyboard'?'':kind]),'trusted '+kind+' activation');
  if(kind==='keyboard'){
   const key=next.open?'Enter':' ';
   assert.deepEqual(events.filter(e=>e[0]==='keydown'||e[0]==='keyup').map(e=>[e[0],e[2],e[3]]),
    [['keydown',true,key],['keyup',true,key]]);
  }else for(const e of actual){
   assert(Math.abs(e[7]-aim.x)<=1&&Math.abs(e[8]-aim.y)<=1,'original activation coordinates');
  }
 }
 async function exerciseLoaded(expand){
  // Both years are already visible. No artificial font or scroll styles.
  for(const year of order){
   pair[year].release();
   const row=card.locator('.vs-year[data-year="'+year+'"]');
   await row.waitFor();
   assert.deepEqual((await row.locator('span b').allTextContents()).slice(1),computerRows[year]);
   await observe(String(year));
  }
  const keys=action==='directKeys';
  if(keys){
   await expand.focus();
   for(let i=0;i<10&&!await info.evaluate(n=>n===document.activeElement);i++)await keyboard.press('Tab');
   assert(await info.evaluate(n=>n===document.activeElement),'Tab reaches the source');
  }
  const original=await sampleAt();
  assert(!original.open);
  await page.mouse.move(width*.75,height*.6);
  await page.mouse.wheel(0,Math.round(original.y-aimY));
  await page.waitForFunction(({n,y})=>{
   const r=n.getBoundingClientRect();
   return Math.abs(r.y+r.height/2-y)<=1;
  },{n:await info.elementHandle(),y:aimY});
  await settled();
  const aim=await observe('aim');
  assert(aim.hit&&!aim.open&&Math.abs(aim.y-aimY)<=1);
  // Record an erroneous click but never follow a link or activate another button.
  await info.evaluate(n=>document.addEventListener('click',e=>{
   if(!n.contains(e.target)){e.preventDefault();e.stopImmediatePropagation()}
  },true));
  const samples=[];
  for(const open of [true,false]){
   if(keys)await keyboard.press(open?'Enter':'Space');
   else if(action==='directTouch')await page.touchscreen.tap(aim.x,aim.y);
   else await page.mouse.click(aim.x,aim.y);
   await settled();
   samples.push(await observe(open?'opened':'closed',aim));
  }
  const clicks=samples[1].events.filter(e=>e[0]==='click');
  assert.deepEqual(clicks.map(e=>e.slice(1,3)),[['summary',true],['summary',true]]);
  const kind=keys?'keyboard':action==='directTouch'?'touch':'mouse';
  activation(aim,aim,samples[0],kind);
  activation(aim,samples[0],samples[1],kind);
  stationary(aim,samples[0],true);
  stationary(aim,samples[1],false);
 }
 async function verifyPlan(){
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('gaojiu:admissions-plans:1')).plans.a),book);
  for(const year of order)assert.equal(pair[year].count,failures?2:1,'requests for '+year);
  assert.deepEqual(errors,[]);
  console.log('PASS',name,width);
 }
 try{
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(failures&&r.status()===503&&/province-43-admission-202[45]-01\.json$/.test(r.url()))return;
   if(r.status()>=400)errors.push([new URL(r.url()).pathname,r.status()])});
  await ctx.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());
   if(req.method()!=='GET'||!req.url().startsWith(base)){errors.push('unexpected request');return route.abort()}
   const held=u.pathname.match(/province-43-admission-(202[45])-01\.json$/);
   if(held){
    const year=held[1],gate=pair[year];gate.count++;await gate.wait;
    if(failures){
     if(gate.count===1)return route.fulfill({status:503,body:'temporary error'});
     await waitAgain[year].wait;
    }
   }
   if(site)return route.continue();
   return route.fulfill({path:path.join(width===1280?'.':'dist',u.pathname.slice(new URL(base).pathname.length)||'index.html')});
  });
  await page.clock.setFixedTime(new Date('2026-12-29T02:00:00Z'));
  await page.goto(base+'#admissions/plans?view=sheet',{waitUntil:'domcontentloaded'});
  // Keep a paired case without the browser's optional scroll anchoring.
  if(action==='noAnchor'||edgeLink)await page.addStyleTag({content:'html{overflow-anchor:none}'});
  const view=page.locator('.vs-sheet');
  await view.getByRole('radio',{name:'详细模式'}).check();
  const expand=view.getByRole('button',{name:'已填专业1',exact:true});
  if(await expand.getAttribute('aria-expanded')!=='true')await expand.click();
  assert.equal(await card.locator('h4').innerText(),item.planMajor);
  for(const year of order)await card.getByText(year+' 年查询中…',{exact:true}).waitFor();
  if(!direct){
   await info.focus();
   await keyboard.press('Enter');
   await settled();
  }
  await info.evaluate((n,direct)=>{
   window.__sheetEvents=[];
   for(const evt of ['pointerdown','pointerup','click','focusout','keydown','keyup','toggle']){
    document.addEventListener(evt,e=>{
     if(e.target===n||e.target===n.parentElement||evt==='pointerdown'||(direct&&evt==='click'))window.__sheetEvents.push(
      [evt,e.target.localName,e.isTrusted,e.key||'',n.parentElement.open,document.activeElement===n,
       e.pointerType??'',e.clientX??null,e.clientY??null]);
    },true);
   }
  },direct);
  if(direct){
   await exerciseLoaded(expand);
   await verifyPlan();
   return;
  }
  let before=await observe('aim');
  assert(before.hit&&before.open&&before.focus,'initially open and hittable');
  const holding=action==='hold'||action==='longHold';
  if(holding)await keyboard.down('Space');
  if(pointer){
   await page.mouse.move(before.x,before.y);await page.mouse.down();
  }
  const wrapped=action==='wrapped'||action==='noAnchor';
  const link=card.locator('details a[href]').nth(wrapped?1:0);
  if(action==='link'||wrapped){
   await keyboard.press('Tab');
   if(wrapped){
    await keyboard.press('Tab');
    assert.match(await link.innerText(),/第一次投档/);
    // Recreate an existing scroll offset where only the last line is visible.
    await link.evaluate(n=>{
     if(n.getClientRects().length<2)throw Error('expected multi-line source');
     for(let top=0;top<innerHeight/2;top+=4){
      scrollBy({top:n.getClientRects()[1].top-top,behavior:'instant'});
      const [first,second]=n.getClientRects();
      const hit=r=>n.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
      if(!hit(first)&&hit(second))return;
     }
     throw Error('fixture cannot expose the second line only');
    });
   }
   assert(await link.evaluate(n=>n===document.activeElement));
   const where=await link.evaluate((n,index)=>{
    const r=n.getClientRects()[index];
    n.addEventListener('click',e=>{e.preventDefault();window.__originalLink=e.isTrusted},{once:true});
    return {x:r.x+r.width/2,y:r.y+r.height/2};
   },wrapped?1:0);
   before.link=where;
   const state=await observe('link');
   state.point=where;
  }
  let released;
  if(action==='outside'){
   await view.getByRole('radio',{name:'详细模式'}).evaluate(n=>n.focus({preventScroll:true}));
   released=await observe('outside');
   assert(!released.focus);
  }
  if(action==='blur'){
   await info.evaluate(n=>n.blur());
   released=await observe('blur');
   assert(!released.focus);
  }
  if(action==='wheel'){
   await page.mouse.move(before.x,before.y);
   await page.mouse.wheel(0,36);
   await page.waitForFunction(y=>scrollY>y,before.scroll);
   released=await observe('wheel');
  }
  if(failures){
   for(const year of order){
    assert.equal(pair[year].count,1);
    pair[year].release();
    await card.getByRole('button',{name:year+' 年重试'}).waitFor();
    await observe('error-'+year,before);
   }
   if(mobile)await page.touchscreen.tap(before.x,before.y);else await page.mouse.click(before.x,before.y);
   const hit=await observe('after-errors',before);
   assert(!hit.open&&hit.focus,'tap after failures must not retry');
   for(const sample of states.slice(1,3)){
    assert(sample.open&&sample.focus&&sample.hit&&Math.abs(before.y-sample.y)<=1,'stationary through errors');
   }
   for(const year of order){
    assert.equal(pair[year].count,1,'no implicit retry');
    const button=card.getByRole('button',{name:year+' 年重试'});
    await button.click();
    assert.equal(await card.getByRole('button',{name:year+' 年查询中…'}).getAttribute('aria-disabled'),'true');
   }
   await info.focus();await keyboard.press('Enter');
   before=await observe('retry-aim');
   assert(before.open&&before.hit&&before.focus);
  }
  const edge=atEdge?await pressEdge(page,edgeLink?card.locator('details a[href]').nth(1):info,
   action.endsWith('Touch'),edgeLink,shot):null;
  if(edge)states.push({stage:'down',point:edge.point,edge:edge.down});
  // A known comparison now fits its reserved height. Enlarge only the
  // second incoming note to exercise real growth after focus or scroll
  // changes. The first year still renders with untouched production styles.
  const enlarge=remark&&action!=='remark'&&!action.startsWith('plain');
  if(enlarge)await page.addStyleTag({content:
   '.vs-major-info .vs-year[data-year="'+order[1]+'"] .rec-comparison{font-size:2.5em}'});
  const start=states.length;
  for(const year of order){
   const gate=failures?waitAgain[year]:pair[year];
   assert(pair[year].count>0,'held '+year);
   gate.release();
   const row=card.locator('.vs-year[data-year="'+year+'"]');
   await row.waitFor();
   const values=await row.locator('span b').allTextContents();
   const expected=(remark?computerRows:annual)[year].slice();
   if(remark&&year===2025)assert.match(await row.innerText(),/专业类参考.*计算机类.*所含专业/s);
   if(action==='unverified')expected.splice(2,3,'—',expected[3],'—');
   if(action==='large')expected.splice(2,3,year===2024?'靠前219282名':'靠前218626名',expected[3],year===2024?'高258分':'高253分');
   assert.deepEqual(values.slice(1),expected);
   if(first===year)assert((await card.innerText()).includes(order[1]+' 年查询中'));
   await observe(String(year),edge?.point??before);
   if(edge)states.at(-1).edge=await edge.inspect();
  }
  if(enlarge){
   const [natural,large]=states.slice(start);
   const height=s=>s.size.slice(-2).reduce((sum,h)=>sum+h,0);
   assert(Math.abs(height(natural)-height(before))<=1,'normal year fits before the tap');
   assert(height(large)>height(natural)+10,'enlarged note must actually wrap or grow');
   if(released){
    assert.equal(natural.scroll,released.scroll,'first year keeps the page in place');
    assert(Math.abs(natural.y-released.y)<=1,'normal year did not move the reading position');
   }else{
    assert(large.scroll>natural.scroll+10,'keep the active point through real text growth');
   }
  }
  if(edge){
   const finish=await edge.release();
   const result=await observe('released',edge.point);
   states.at(-1).edge=finish;
   assert.deepEqual(finish.events.filter(e=>e[0]!=='wheel').map(e=>e.slice(0,3)),
    ['pointerdown','pointerup','click'].map(t=>[t,true,true]),'one trusted edge click');
   assert.equal(result.open,edgeLink);
   for(const s of states.slice(start,start+2))assert(s.edge.hit&&Math.abs(s.edge.top-edge.down.top)<=1);
  }else if(released){
   const end=states.at(-1);
   assert.equal(end.scroll,released.scroll,'do not move the page after '+action);
   assert(end.open&&end.y>released.y+10,'new content flows normally');
   assert.equal(end.events.filter(e=>e[0]==='click').length,0);
  }else if(action==='link'||wrapped){
   const {x,y}=before.link;
   assert(await link.evaluate((n,{x,y})=>n.contains(document.elementFromPoint(x,y)),{x,y}));
   if(mobile)await page.touchscreen.tap(x,y);else await page.mouse.click(x,y);
   assert.equal(await page.evaluate(()=>window.__originalLink),true);
   assert((await observe('read')).open);
  }else{
   if(holding){
    await keyboard.up('Space');
    await page.waitForFunction(n=>n.isConnected&&!n.parentElement.open,await info.elementHandle());
    const held=await observe('released',before);
    assert(held.focus&&!held.open);
    await keyboard.press('Enter');
   }
   if(pointer)await page.mouse.up();
   else if(mobile)await page.touchscreen.tap(before.x,before.y);else await page.mouse.click(before.x,before.y);
   await settled();
   const after=await observe('tap',before);
   assert(!after.open&&after.focus,'one tap at the original point closes the same disclosure');
   stationary(before,after,false);
   for(const s of states.slice(start,start+2)){
    assert(s.hit&&s.open&&s.focus&&Math.abs(s.y-before.y)<=1,'stationary while loading '+s.stage);
   }
   assert.equal(after.events.filter(e=>e[0]==='click'&&e[1]==='summary'&&e[2]).length,failures||holding?3:1);
   await keyboard.press('Enter');
   await settled();
   stationary(before,await observe('again',before),true);
   await keyboard.down('Space');await keyboard.up('Space');
   await page.waitForFunction(n=>n.isConnected&&!n.parentElement.open,await info.elementHandle());
   await settled();
   const final=await observe('final',before);
   stationary(before,final,false);
   // Reuse the original viewport point. Focus alone can survive a scroll jump.
   const repeated=states.at(-1).repeated=[];
   let last=final;
   for(const open of [true,false]){
    if(mobile)await page.touchscreen.tap(before.x,before.y);else await page.mouse.click(before.x,before.y);
    await settled();
    const sample=await sampleAt(before);
    repeated.push(sample);
    const clicks=sample.events.slice(last.events.length).filter(e=>e[0]==='click');
    assert.equal(clicks.length,1);
    assert.equal(clicks[0][1],'summary');
    assert(clicks[0][2],'trusted repeat');
    activation(before,last,sample,mobile?'touch':'mouse');
    stationary(before,sample,open);
    last=sample;
   }
  }
  await verifyPlan();
 }catch(e){await reportFailure(name,e,states,()=>shot('failed'))}
 finally{
  for(const g of [...Object.values(pair),...Object.values(waitAgain)])g.release();
  if(output)fs.writeFileSync(path.join(output,name+'.json'),JSON.stringify({base,name,states,errors}));
  await ctx.close();
 }
}
module.exports=async function lateSheet(browser,{site,output}={}){
 if(site)assert(['https://139.199.78.12/zhaopin/','https://tanghongliang1024-boop.github.io/zhaopin/'].includes(site));
 if(output)fs.mkdirSync(output,{recursive:true});
 assert.equal(cases.length,62);
 for(const c of cases)await run(browser,{site,output},c);
};
if(require.main===module){
 const {chromium}=require('playwright');
 (async()=>{
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||(process.platform==='win32'?'chrome':undefined)});
  try{await module.exports(browser,{site:process.env.SHEET_SOURCE_SITE,output:process.env.SHEET_SOURCE_EVIDENCE})}
  finally{await browser.close()}
 })().catch(e=>{console.error(e);process.exitCode=1});
}
