'use strict';
// Re-use the original viewport point. A locator click after each response could mask an accidental tap.
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const reportFailure=require('./report-admissions-failure.cjs');
const profile={province:'湖南',year:'2026',batch:'本科批',examType:'普通类',track:'新高考选科',
 subjects:['物理','化学','生物'],score:'600',rank:'18876',scoreMode:'estimate'};
const cases=[
 [375,778,2024,'clipTapAdd','csCollege'],[1280,605,2024,'clipTapSource','csCollege'],[1024,681,2024,'clipTapSource','csCollege'],
 ...[[375,812],[1280,700],[375,940],[1280,780]].flatMap(([w,h])=>
  ['Heading','Advantage','Charter','History'].map(op=>[w,h,2025,'detailTap'+op,'xu'])),
 ...[2024,2025].flatMap(y=>['campusSource','campusAdd'].flatMap(a=>[
  ...['seed','vet','horticulture'].map(k=>[375,940,y,a,k]),
  ...['facility','plant'].flatMap(k=>[a,a.replace('campus','campusWide')].map(op=>[1280,1080,y,op,k]))
 ])),
 [375,940,2024,'alongSource','math'],[375,940,2025,'alongSource','math'],
 [375,940,2024,'alongAdd','math'],[375,940,2025,'alongAdd','math'],
 [375,940,2024,'alongAdd','computer'],[375,940,2025,'alongAdd','computer'],
 [1280,1080,2024,'alongAdd','computer'],[1280,1080,2025,'alongAdd','computer'],
 [1280,1080,2024,'alongSource','computer'],[1280,1080,2025,'alongSource','computer'],
 [375,940,2024,'alongPair','hongyi'],[1280,1080,2024,'alongPair','hongyi'],
 [1280,1080,2025,'middlePair','xu'],[1280,820,2025,'middlePair','xu'],
 [375,812,2025,'middleTapPair','xu'],[320,900,2025,'middleTapPair','xu'],
 [768,1024,2025,'middleTapPair','xu'],[375,1250,2025,'middleTapPair','xu'],
 [375,900,2025,'middleTapPairSource','xu'],[1280,1080,2025,'middlePairSource','xu'],
 [375,900,2025,'middleUpperSource','industry'],[320,960,2025,'middleUpperSource','industry'],
 [768,1024,2025,'middleTapUpperSource','industry'],[1280,1080,2025,'middleSelectHover','xu'],
 [375,812,2025,'middleUpper','industry'],[320,900,2025,'middleUpper','industry'],
 [375,812,2025,'middleLower','xu'],[320,900,2025,'middleLower','xu'],
 [1280,1080,2025,'middleHoverEdge','xu'],[1280,1080,2025,'middleHover','xu'],
 [1280,1080,2025,'middleHoverSource','xu'],[1280,1080,2025,'middleFocus','xu'],
 [1280,1080,2025,'middleHold','xu'],[1280,1080,2025,'middle','xu'],
 [1280,820,2025,'middleEdge','xu'],[1280,1080,2025,'middleSource','xu'],
 [768,1280,2025,'middleTap','xu'],[375,1250,2025,'middleTap','xu'],
 [320,1250,2025,'middleTap','xu'],[768,1280,2025,'middleTapSource','xu'],
 [1280,820,2025,'away','talent'],[375,812,2024,'away','talent'],[1280,820,2024,'awaySource','talent'],
 [375,812,2025,'away','computer'],[320,568,2025,'awaySource','computer'],
 [1280,820,2025,'leaveHeader','talent'],[375,812,2024,'leaveHeader','talent'],
 [1280,820,2024,'leaveFooter','talent'],[375,812,2025,'leaveFooter','talent'],
 [1280,820,2024,'leaveTab','talent'],[375,812,2024,'leaveTab','talent'],
 [1280,820,2025,'toggle','talent'],[801,820,2024,'toggle','talent'],[375,812,2025,'toggle','talent'],
 [375,812,2024,'toggle','xu'],[375,812,2025,'toggle','science'],[375,812,2024,'toggle','computer'],
 [320,568,2025,'toggle','computer'],[375,812,2024,'toggle','civil'],
 [1280,820,2025,'add','talent'],[801,820,2025,'hover','talent'],[1101,820,2025,'hover','talent'],
 [1440,900,2024,'hover','talent'],[375,812,2024,'add','talent'],[375,812,2025,'edge','xu'],
 [375,812,2024,'add','xu'],[1280,820,2025,'hover','science'],[375,812,2025,'add','science'],
 [375,812,2024,'focusSource','science'],[1280,820,2025,'hoverSource','science'],
 [320,568,2025,'source','computer'],[1280,820,2024,'hoverSource','computer'],
 [375,812,2025,'focus','computer'],[375,812,2024,'add','computer'],
 [375,812,2025,'source','garden'],[375,812,2024,'add','garden'],[1280,820,2025,'source','garden'],
 [320,568,2024,'retry'],[1280,820,2025,'retry'],[320,568,2025,'retryWheel'],[1280,820,2024,'retryWheel'],
 [375,812,2025,'add'],[375,812,2024,'source'],[320,568,2024,'add'],[320,568,2025,'source'],
 [1280,820,2025,'add'],[1280,820,2024,'source'],[640,360,2025,'add'],[640,360,2024,'source'],
 [1280,820,2024,'hover'],[375,812,2024,'focus'],[1280,820,2025,'hold']
];
// 山东理工大学湖南物理类分专业表 2026 第 16 条、2025 第 12 条、2024 第 5 条。专业分以校方表为准。
const name='土木工程（建筑工程方向）',id='univ-4137010433-2026-18-9';
const rows={2026:['2人','509分','93013名','靠后74137名','509分','低91分'],
 2025:['2人','512分','77998名','靠后59122名','522分','低78分'],
 2024:['2人','539分','49746名','靠后30870名','552分','低48分']};
// 华工校方湖南 115 组、园林跨校区、北理 104 组的两条掌上高考 2024 年参考记录。
const empty=n=>[n+'人','—','—','—','—','—'];
const talent='工科试验班（卓越人才班）（含电气工程及其自动化（卓越班）、能源与动力工程（低碳与智慧能源卓越班）、软件工程（卓越班）、软件工程（工软卓越班）、电子科学与技术（卓越班）、食品科学与工程（未来食品卓越班））';
const samples={
 // 海南大学 121 组 2026 湖南物理类计划第 45、49、46、47、52 条，校方分数及分段表单独核对。
 seed:['海南大学','121','种子科学与工程','univ-4146010589-2026-18-45',{
  2026:['3人','595分','21396名','靠后2520名','595分','低5分'],
  2025:['—','579分','26282名','靠后7406名','586分','低14分'],
  2024:['—','571分','27855名','靠后8979名','583分','低17分']}],
 vet:['海南大学','121','动物医学','univ-4146010589-2026-18-49',{
  2026:['2人','597分','20422名','靠后1546名','597分','低3分'],
  2025:['—','578分','26844名','靠后7968名','585分','低15分'],
  2024:['—','573分','26731名','靠后7855名','585分','低15分']}],
 horticulture:['海南大学','121','园艺','univ-4146010589-2026-18-46',{
  2026:['2人','599分','19372名','靠后496名','599分','低1分'],
  2025:['—','589分','20981名','靠后2105名','595分','低5分'],
  2024:['—','566分','30738名','靠后11862名','578分','低22分']}],
 facility:['海南大学','121','设施农业科学与工程','univ-4146010589-2026-18-47',{
  2026:['3人','595分','21396名','靠后2520名','595分','低5分'],
  2025:['—','576分','27958名','靠后9082名','583分','低17分'],
  2024:['—','566分','30738名','靠后11862名','578分','低22分']}],
 plant:['海南大学','121','植物保护','univ-4146010589-2026-18-52',{
  2026:['3人','597分','20422名','靠后1546名','597分','低3分'],
  2025:['—','579分','26282名','靠后7406名','586分','低14分'],
  2024:['—','578分','24124名','靠后5248名','589分','低11分']}],
 math:['华南理工大学','115','数学类（含数学与应用数学、信息与计算科学、统计学）','scut-hn-26-046',{
  2026:empty(6),2025:['—','635分','4716名','靠前14160名','641分','高41分'],
  2024:['—','635分','4436名','靠前14440名','642分','高42分']}],
 // WHU 湖南物理 2024、2025 录取 list[16]、list[22]。2026 省表物理 659 分为 1818 至 1939 名。
 csCollege:['武汉大学','108','计算机类(计算机学院)','whu-whu-plan-18-2026-da39a3-23',{
  2026:empty(29),2025:['32人','653分','1888名','靠前16988名','659分','高59分'],
  2024:['35人','654分','1848名','靠前17028名','659分','高59分']}],
 hongyi:['武汉大学','108','计算机科学与技术(弘毅班)','whu-whu-plan-18-2026-da39a3-21',{
  2026:empty(1),2025:['1人','671分','497名','靠前18379名','676分','高76分']}],
 industry:['北京理工大学','104','工业设计','univ-4111010007-2026-18-1',{
  2026:empty(2),2024:['—','658分','1494名','靠前17382名','662分','高62分']}],
 civil:['山东理工大学','105',name,id,rows],
 talent:['华南理工大学','115',talent,'scut-hn-26-040',{
  2026:empty(6),2025:['—','647分','2614名','靠前16262名','653分','高53分']}],
 computer:['华南理工大学','115','计算机类（含计算机科学与技术、信息安全）','scut-hn-26-047',{
  2026:empty(8),2025:['—','639分','3975名','靠前14901名','645分','高45分'],
  2024:['—','645分','2862名','靠前16014名','651分','高51分']}],
 xu:['北京理工大学','104','工科试验班（徐特立英才班）','univ-4111010007-2026-18-4',{
  2026:empty(10),2024:['—','662分','1144名','靠前17732名','666分','高66分']}],
 science:['北京理工大学','104','理科试验班（理学与材料菁英班）','univ-4111010007-2026-18-10',{
  2026:empty(6),2024:['—','659分','1411名','靠前17465名','663分','高63分']}],
 garden:['海南大学','123','园林','univ-4146010589-2026-18-55',{
  2026:['2人','585分','26952名','靠后8076名','585分','低15分'],
  2025:['—','570分','31452名','靠后12576名','577分','低23分'],
  2024:['—','569分','29004名','靠后10128名','581分','低19分']}]
};
async function confirmSheet(page,picker,shot,expected,states){
 await picker.locator('.md-save').click();
 await picker.waitFor({state:'detached'});
 const sheet=page.locator('.vs-sheet');
 for(const stage of ['saved','reopened']){
  if(stage==='reopened')await page.reload({waitUntil:'domcontentloaded'});
  if(!await sheet.isVisible())await page.locator('.vs-nav').getByRole('button',{name:'志愿表(1)',exact:true}).click();
  await sheet.getByRole('radio',{name:'详细模式'}).check();
  const expand=sheet.getByRole('button',{name:'已填专业'+expected.length,exact:true});
  if(await expand.getAttribute('aria-expanded')!=='true')await expand.click();
  const titles=sheet.locator('.vs-main .vs-major-info h4');
  await titles.first().waitFor();
  const chosen=await page.evaluate(()=>{
   const {activeId,plans}=JSON.parse(localStorage.getItem('gaojiu:admissions-plans:1'));
   return Object.values(plans[activeId].entries).map(e=>[e.groupCode,e.planId,e.planMajor]);
  });
  const shown=await titles.allTextContents();
  states.push({stage,chosen,shown});await shot(stage);
  assert.deepEqual(chosen,expected);
  assert.deepEqual(shown,expected.map(v=>v[2]));
  for(let i=0;i<expected.length;i++){
   const title=titles.nth(i);
   const row=await title.evaluate(n=>{
    n.scrollIntoView({block:'center',behavior:'instant'});
    const box=n.getBoundingClientRect(),x=box.left+box.width/2,y=box.top+box.height/2;
    return {title:n.innerText,visible:n.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}),
     hit:n.contains(document.elementFromPoint(x,y)),x,y};
   });
   states.push({stage:stage+'-title',index:i,...row});
   await shot(stage+'-title-'+(i+1));
   assert(row.visible&&row.hit,'selected major title must be visible and unobscured');
   assert.equal(row.title,expected[i][2]);
  }
 }
}
async function run(browser,{site,output},[width,height,first,action,schoolCase='civil']){
 const [school,code,name,id,rows]=samples[schoolCase];
 const retry=action.startsWith('retry'),pair=action.includes('Pair');
 const neighbour=action.startsWith('along');
 const earlier=pair?[schoolCase==='hongyi'?[code,'whu-whu-plan-18-2026-da39a3-20','密码科学与技术(创新班)']:
  [code,samples.industry[3],samples.industry[2]]]:[];
 const base=site||'http://picker-late.test/',key=[ 'major',width,height,first,action,schoolCase].join('-');
 const campus=action.startsWith('campus');
 const topic={detailTapHeading:'专业详情',detailTapAdvantage:'专业优势',detailTapCharter:'章程解析',detailTapHistory:'历年录取'}[action];
 const clip=action.startsWith('clipTap');
 const middle=clip||!!topic||campus||neighbour||action.startsWith('middle'),mobile=width<760||action.includes('Tap');
 const hold=action==='hold'||action==='middleHold',order=[first,first===2024?2025:2024],states=[],errors=[];
 const gates=new Map(order.map(y=>[y,{...Promise.withResolvers(),count:0}]));
 const ctx=await browser.newContext({storageState:{cookies:[],origins:[{origin:new URL(base).origin,
  localStorage:[{name:'gaojiu:admissions-profile:1',value:JSON.stringify(profile)}]}]},
  hasTouch:mobile,isMobile:mobile,serviceWorkers:'block',reducedMotion:'reduce',viewport:{width,height}});
 const page=await ctx.newPage();
 page.setDefaultTimeout(site?45000:10000);
 const picker=page.getByRole('dialog',{name:'可填专业'}),card=picker.locator('.md-card').filter({hasText:name});
 const button=card.locator('.md-add'),summary=card.locator('.md-proof summary');
 const source=action.toLowerCase().endsWith('source'),target=topic
  ?topic==='专业详情'?card.locator('.md-name'):card.getByRole('button',{name:topic,exact:true})
  :source?summary:button;
 const shot=async suffix=>{if(output)await page.screenshot({path:path.join(output,key+'-'+suffix+'.png')})};
 async function sample(stage,point){
  const current=await target.evaluate((n,p)=>{
   const panel=n.closest('.md-body'),frame=panel.getBoundingClientRect();
   const r=n.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
   const hit=document.elementFromPoint(p?.x??x,p?.y??y);
   return {x,y,hit:n.contains(hit),at:hit?.localName,inside:r.top>=frame.top-1&&r.bottom<=frame.bottom+1,
    top:frame.top,bottom:frame.bottom,scroll:panel.scrollTop,outer:scrollY,focus:n===document.activeElement,
    events:window.__targetEvents,contacts:window.__clipEvents,position:n.closest('.md-card').querySelector('.md-name').innerText,
    under:hit?.closest('.md-card')?.querySelector('.md-name')?.innerText,
    selected:[...panel.querySelectorAll('.md-add[aria-pressed="true"]')].map(el=>el.closest('.md-card').querySelector('.md-name').innerText)};
  },point);
  states.push({stage,...current,...(clip&&point?{tap:point}:{})});await shot(stage);return current;
 }
 async function check(year){
  const row=card.locator('.md-year[data-year="'+year+'"]');
  if(!rows[year]){
   await card.getByText(year+' 年暂无可核资料',{exact:true}).waitFor();
   assert.equal(await row.count(),0);
   return;
  }
  await row.waitFor();
  if(neighbour&&code==='115'&&year!==2026){
   const original=schoolCase==='math'?'数学类':'计算机类';
   assert.match(await row.innerText(),new RegExp(year+' 年校方原名为“'+original+'”'));
  }
  if((campus||schoolCase==='garden')&&year!==2026)assert.match(await row.innerText(),/同名.*海甸校区.*儋州校区/s);
  assert.deepEqual(await row.locator('span b').allTextContents(),rows[year]);
 }
 try{
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{
   if(retry&&r.status()===503&&/province-43-admission-202[45]-01\.json$/.test(r.url()))return;
   if(r.status()>=400)errors.push([new URL(r.url()).pathname,r.status()])});
  await ctx.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());
   if(req.method()!=='GET'||!u.href.startsWith(base)){errors.push('unexpected request');return route.abort()}
   const matched=u.pathname.match(/province-43-admission-(202[45])-01\.json$/);
   if(matched){
    const gate=gates.get(Number(matched[1]));gate.count++;
    if(retry&&gate.count===1)return route.fulfill({status:503,body:'temporary error'});
    await gate.promise;
   }
   if(site)return route.continue();
   return route.fulfill({path:path.join(width===1280?'.':'dist',u.pathname.slice(new URL(base).pathname.length)||'index.html')});
  });
  await page.clock.setFixedTime(new Date('2026-12-29T02:00:00Z'));
  await page.goto(base+'#admissions/plans',{waitUntil:'domcontentloaded'});
  await page.locator('[data-rec-search]').fill(school);
  await page.locator('[data-band="全部"]').click();
  const group=page.locator('article.rec-card').filter({hasText:'['+code+' 组]'});
  if(schoolCase==='civil')assert.match((await group.innerText()).replace(/\s/g,''),/最低分517分/);
  if(schoolCase==='hongyi'||clip){
   await page.locator('.rec-card .rec-expand[data-group="213"]').click();
   await picker.getByRole('tab',{name:/108/}).click();
   assert.equal(await picker.getByRole('tab',{name:/108/}).getAttribute('aria-selected'),'true');
  }else await group.locator('.rec-expand').click();
  await check(2026);
  if(retry){
   const retryButton=picker.getByRole('button',{name:'重试',exact:true});
   await picker.locator('.md-history').filter({hasText:'2025、2024 年查询失败'}).waitFor();
   assert.deepEqual(await card.locator('.md-await').allTextContents(),[2025,2024].map(y=>y+' 年查询失败，可在列表末尾重试'));
   await retryButton.click();
   if(action==='retryWheel'){
    const pane=picker.locator('.md-body'),box=await pane.boundingBox();
    await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
    await page.mouse.wheel(0,-20000);
    await page.waitForFunction(()=>document.querySelector('.md-body').scrollTop===0);
   }
  }
  assert.deepEqual(await card.locator('.md-await').allTextContents(),['2025 年查询中…','2024 年查询中…']);
  if(schoolCase==='civil')assert.match(await card.innerText(),/专业.*低于.*首投.*517.*第一次征集.*509/s);
  await picker.locator('.md-history').filter({hasText:'查询历年专业记录中'}).waitFor();
  assert.equal(await card.locator('.md-year').count(),1);
  assert.equal(await button.getAttribute('aria-pressed'),'false');
  if(action.startsWith('away')){
   const pane=picker.locator('.md-body'),box=await pane.boundingBox();
   const end=schoolCase==='computer';
   const other=picker.locator('.md-card .md-proof details').nth(end?0:-1);
   await other.locator('summary').click();
   await other.locator('.rec-subject-original').waitFor();
   assert.equal(await other.evaluate(n=>n.open),true);
   await page.mouse.move(box.x+box.width-5,box.y+box.height/2);
   await page.mouse.wheel(0,end?20000:-20000);
   await page.waitForFunction(end=>{
    const n=document.querySelector('.md-body');
    return end?n.scrollTop+n.clientHeight>=n.scrollHeight-1:n.scrollTop===0;
   },end);
   assert(await other.evaluate(n=>{
    const r=n.getBoundingClientRect(),b=n.closest('.md-body').getBoundingClientRect();
    return n.open&&(r.top>=b.bottom||r.bottom<=b.top);
   }),'expanded source must be completely out of view');
  }
  if(clip){
   assert.equal(await picker.locator('.md-name').first().innerText(),'密码科学与技术(创新班)');
   assert.equal(await picker.locator('.md-body').evaluate(n=>n.scrollTop),0);
   assert.equal(gates.get(first).count,1);
   gates.get(first).resolve();
   await check(first);
   assert.equal(await card.evaluate(n=>[...n.parentElement.children].indexOf(n)),1);
   assert.equal(await picker.locator('.md-name').nth(2).innerText(),'密码科学与技术(创新班)');
  }else if(topic){
   const pane=picker.locator('.md-body'),box=await pane.boundingBox();
   assert.equal(gates.get(first).count,1);
   gates.get(first).resolve();
   await check(first);
   const titles=picker.locator('.md-card .md-name');
   assert.deepEqual((await titles.allInnerTexts()).slice(0,2),[samples.industry[2],name]);
   // The preceding card's add button is visible, the next card's add button is not.
   const r=await target.boundingBox();
   const travel=Math.max(0,Math.round(r.y+r.height/2-box.y-box.height+36));
   assert.equal(await pane.evaluate(n=>n.scrollTop),0);
   if(travel){
    await page.mouse.move(box.x+3,box.y+35);
    await page.mouse.wheel(0,travel);
    await page.waitForFunction(y=>Math.abs(document.querySelector('.md-body').scrollTop-y)<1,travel);
   }
   if(height===940||height===780)assert.equal(travel,0);
   const firstAdd=await picker.locator('.md-add').first().boundingBox(),secondAdd=await button.boundingBox();
   assert(firstAdd.y>=box.y&&firstAdd.y+firstAdd.height<=box.y+box.height);
   assert(secondAdd.y>=box.y+box.height);
   const aim=await target.boundingBox();
   assert(aim.y>=box.y&&aim.y+aim.height<=box.y+box.height);
  }else if(campus){
   // Scroll the first add button to the same panel offset both before
   // and after the first response. Aim only once for the second response.
   const pane=picker.locator('.md-body'),box=await pane.boundingBox();
   const offset=action.startsWith('campusWide')?148:52;
   const idx={seed:6,facility:6,vet:14,plant:14,horticulture:22}[schoolCase];
   const cards=picker.locator('.md-card');
   assert.equal(await cards.count(),39);
   const pairNames={6:['种子科学与工程','设施农业科学与工程'],14:['动物医学','植物保护'],22:['园艺','动物科学']}[idx];
   const firstSlot=cards.nth(idx).locator('.md-add');
   const align=async()=>{
    const a=await firstSlot.boundingBox();
    const diff=Math.round(a.y-box.y-offset);
    const wanted=await pane.evaluate(n=>n.scrollTop)+diff;
    if(diff){
     await page.mouse.move(box.x+3,box.y+20);
     await page.mouse.wheel(0,diff);
     await page.waitForFunction(t=>Math.abs(document.querySelector('.md-body').scrollTop-t)<1,wanted);
    }
    const shown=await picker.locator('.md-add').evaluateAll(nodes=>nodes.filter(n=>{
     const r=n.getBoundingClientRect(),p=n.closest('.md-body').getBoundingClientRect();
     return r.top>=p.top&&r.bottom<=p.bottom;
    }).map(n=>n.closest('.md-card').querySelector('.md-name').innerText));
    assert.deepEqual(shown.slice(0,2),pairNames);
    assert.equal(name,pairNames[mobile?0:1]);
    assert(Math.abs((await firstSlot.boundingBox()).y-box.y-offset)<1);
   };
   await align();
   assert.equal(gates.get(first).count,1);
   gates.get(first).resolve();
   await check(first);
   await align();
   assert.equal(await card.locator('.md-year .rec-comparison').count(),1);
  }else if(neighbour){
   const pane=picker.locator('.md-body'),b=await pane.boundingBox();
   const origin=picker.locator('.md-card').filter({hasText:schoolCase==='hongyi'?earlier[0][2]:samples.math[2]});
   const aim=await origin.locator('summary').boundingBox();
   const delta=schoolCase==='hongyi'?(mobile?385:129):
    width===1280?20000:Math.round(aim.y+aim.height/2-b.y-35);
   await page.mouse.move(b.x+b.width-7,b.y+b.height/2);
   await page.mouse.wheel(0,delta);
   await page.waitForFunction(d=>{
    const n=document.querySelector('.md-body');
    return Math.abs(n.scrollTop-Math.min(n.scrollHeight-n.clientHeight,d))<=1;
   },delta);
   assert.equal(gates.get(first).count,1);
   gates.get(first).resolve();
   await check(first);
   const both=await picker.locator('.md-add').evaluateAll(nodes=>nodes.filter(n=>{
    const r=n.getBoundingClientRect(),panel=n.closest('.md-body').getBoundingClientRect();
    return r.top>=panel.top&&r.bottom<=panel.bottom;
   }).map(n=>n.closest('.md-card').querySelector('.md-name').innerText));
   assert.deepEqual(both,schoolCase==='hongyi'?[earlier[0][2],'计算机类(国家网络安全学院)']:[samples.math[2],samples.computer[2]]);
  }else if(middle){
   assert.equal(gates.get(first).count,1);
   gates.get(first).resolve();
   await check(first);
   assert.equal(await card.evaluate(n=>[...n.parentNode.children].indexOf(n)),schoolCase==='industry'?0:1);
   // Reproduce the upper and lower tap on the same pair of onscreen actions.
   const pane=picker.locator('.md-body'),box=await pane.boundingBox();
   const firstRect=await picker.locator('.md-add').first().boundingBox();
   const secondRect=await picker.locator('.md-add').nth(1).boundingBox();
   const rect=await target.boundingBox();
   const shift=pair&&width===375&&height===812?418:pair&&width===1280&&height===1080?44:action.endsWith('UpperSource')
    ?Math.round(rect.y-box.y-25)
    :action.endsWith('Upper')||action.endsWith('Lower')
    ?Math.round(firstRect.y-box.y-12)
    :Math.max(0,Math.ceil(Math.max(rect.y+rect.height,secondRect.y+secondRect.height)-box.y-box.height));
   if(shift){
    await page.mouse.move(box.x+box.width-5,box.y+box.height/2);
    await page.mouse.wheel(0,shift);
    await page.waitForFunction(y=>Math.abs(document.querySelector('.md-body').scrollTop-y)<1,shift);
   }
   assert.equal(await pane.evaluate(n=>n.scrollTop),shift);
   const visible=await picker.locator('.md-add,.md-proof summary').evaluateAll(nodes=>new Set(nodes.filter(n=>{
    const panel=n.closest('.md-body').getBoundingClientRect(),r=n.getBoundingClientRect();
    return r.top>=panel.top&&r.bottom<=panel.bottom;
   }).map(n=>n.closest('.md-card'))).size);
   assert(visible>=2,'controls on both cards must be in view');
   if(!source)assert.equal(await picker.locator('.md-add').nth(1).evaluate(n=>n.getBoundingClientRect().bottom<=n.closest('.md-body').getBoundingClientRect().bottom),true);
  }
  if(pair){
   const previous=picker.locator('.md-card').filter({hasText:earlier[0][2]}).locator('.md-add');
   const first=await previous.boundingBox(),x=first.x+first.width/2,y=first.y+first.height/2;
   assert(await previous.evaluate((n,{x,y})=>n.contains(document.elementFromPoint(x,y)),{x,y}));
   if(mobile)await page.touchscreen.tap(x,y);else await page.mouse.click(x,y);
   assert.equal(await previous.getAttribute('aria-pressed'),'true');
   assert.equal(await picker.locator('.md-add[aria-pressed=true]').count(),1);
   assert.equal(await previous.evaluate(n=>n===document.activeElement),true);
   if(schoolCase==='hongyi'){
    const shown=await picker.locator('.md-add').evaluateAll(nodes=>nodes.filter(n=>{
     const r=n.getBoundingClientRect(),panel=n.closest('.md-body').getBoundingClientRect();
     return r.top>=panel.top&&r.bottom<=panel.bottom;
    }).map(n=>n.closest('.md-card').querySelector('.md-name').innerText));
    assert.deepEqual(shown,[earlier[0][2],name]);
   }
   await shot('first-added');
  }
  if(action.startsWith('focus')||action==='middleFocus')await target.focus();
  await target.evaluate((n,clip)=>{
   const frame=n.closest('.md-body').getBoundingClientRect(),r=n.getBoundingClientRect();
   if(!clip&&(r.top<frame.top||r.bottom>frame.bottom))n.scrollIntoView({block:'center',behavior:'instant'});
   window.__targetEvents=[];
   if(clip)window.__clipEvents=[];
   for(const type of ['pointerdown','pointerup','click'])document.addEventListener(type,e=>{
    window.__targetEvents.push([type,n.contains(e.target),e.isTrusted]);
    if(clip)window.__clipEvents.push([type,e.clientX,e.clientY]);
   },true);
  },clip);
  // An automatic scroll can reveal a small but live part of an adjacent action.
  const edge=clip?await target.evaluate(n=>{
   const b=n.closest('.md-body').getBoundingClientRect(),r=n.getBoundingClientRect();
   return {x:r.x+r.width/2,y:(b.top+r.bottom)/2,visible:r.bottom-b.top};
  }):undefined;
  const aim=await sample('aim',edge);
  if(clip){
   assert(aim.scroll>0&&!aim.inside&&aim.hit);
   assert(edge.visible>9&&edge.visible<15);
   assert(aim.top<edge.y&&edge.y<aim.bottom);
  }
  const point=edge||aim;
  if(middle&&height>=1250)assert.equal(point.scroll,0,'second action visible without scrolling');
  if(pair&&!source&&width===375&&height===812)assert(Math.abs(point.y-695)<1);
  if(pair&&!neighbour&&!source&&width===1280&&height===1080)assert(Math.abs(point.y-819)<1);
  if(action.toLowerCase().endsWith('edge')){
   point.y+=18;
   assert((await sample('edge',point)).hit);
  }
  assert(aim.hit&&aim.inside===!clip,'original control must be hittable');
  if((schoolCase==='civil'&&width===375||schoolCase==='talent'&&width>=801)&&action==='add')assert.equal(point.scroll,0,'keep the whole first action visible at 375 by 812');
  const selection=()=>page.evaluate(()=>getSelection().toString());
  if(action==='middleSelectHover'){
   const cell=card.locator('.md-year span').first();
   const b=await cell.boundingBox();
   await page.mouse.move(b.x+.1,b.y+b.height/2);await page.mouse.down();
   await page.mouse.move(b.x+26,b.y+b.height/2,{steps:5});await page.mouse.up();
   assert.equal(await selection(),'26年');
   await page.evaluate(()=>{window.__targetEvents=[]});
  }
  if(action.toLowerCase().includes('hover')||hold)await page.mouse.move(point.x,point.y);
  if(hold)await page.mouse.down();
  const start=states.length;
  for(const year of middle?order.slice(1):order){
   const gate=gates.get(year);
   assert.equal(gate.count,retry?2:1);
   gate.resolve();
   await check(year);
   if(year===first){
    assert.equal(await card.locator('.md-year[data-year="'+order[1]+'"]').count(),0);
    assert.deepEqual((await card.locator('.md-await').allTextContents()).filter(x=>x.endsWith('查询中…')),[order[1]+' 年查询中…']);
   }
   else await picker.locator('.md-history').filter({hasText:'历年校区'}).waitFor();
   await sample('year-'+year,point);
   if(action==='middleSelectHover')assert.equal(await selection(),'26年');
  }
  const arrivals=states.slice(start);
  assert.equal(arrivals.length,middle?1:2);
  assert.equal(await card.locator('.md-await').count(),order.filter(y=>!rows[y]).length);
  if(action.startsWith('leave')){
   for(const s of arrivals){
    assert(s.hit&&s.inside&&Math.abs(s.y-states[0].y)<=1);
   }
   const index=()=>card.evaluate(n=>[...n.parentElement.children].indexOf(n));
   if(action==='leaveHeader')await picker.getByRole('searchbox').click();
   if(action==='leaveFooter')await picker.locator('.md-count').click();
   if(action==='leaveTab'){
    await picker.locator('.md-body').focus();
    await page.keyboard.press('Shift+Tab');
    assert.equal(await picker.evaluate(n=>n.querySelector('.md-list').contains(document.activeElement)),false);
   }
   await sample('released');
   assert.equal(await index(),5,'resume the ranking once attention moves elsewhere');
   assert.doesNotMatch(await picker.locator('.md-history').innerText(),/结束当前操作后更新排序/);
   assert.equal(await picker.locator('.md-add[aria-pressed=true]').count(),0);
   assert.deepEqual(errors,[]);
   console.log('PASS',key,width);
   return;
  }
  if(hold)await page.mouse.up();
  else if(mobile)await page.touchscreen.tap(point.x,point.y);
  else await page.mouse.click(point.x,point.y);
  if(topic){
   const sub=page.locator('dialog.rec-popup[open]');
   const clicked=await page.evaluate(()=>({
    events:window.__targetEvents,selected:[...document.querySelectorAll('.md-add[aria-pressed=true]')].map(n=>n.innerText),
    topic:document.querySelector('dialog.rec-popup[open]')?.getAttribute('aria-label'),
    entry:document.querySelector('dialog.rec-popup[open] :is(p,h4)')?.innerText
   }));
   states.push({stage:'clicked',...clicked});await shot('clicked');
   assert.equal(clicked.topic,topic);
   assert.deepEqual(clicked.events,['pointerdown','pointerup','click'].map(t=>[t,true,true]));
   assert.deepEqual(clicked.selected,[]);
   if(topic==='历年录取'){
    assert.deepEqual(clicked.entry.split(' · ').slice(0,2),[school,name]);
    const old=sub.locator('.rec-year[data-year="2024"] span b');
    await old.first().waitFor();
    assert.deepEqual(await old.allTextContents(),['—','662 分','1144 名','靠前 17732 名','666 分','高 66 分']);
    assert.match(await sub.innerText(),/2025 年 · 暂无对应记录/);
   }else{
    assert.equal(clicked.entry,name);
    assert.equal(await sub.locator('h4').innerText(),name);
    assert.equal(await sub.locator('details[open]').count(),topic==='专业优势'?0:1);
   }
   await shot('child');
   assert(arrivals[0].hit&&arrivals[0].inside&&Math.abs(arrivals[0].y-point.y)<=1);
   assert.equal(arrivals[0].outer,point.outer);
   if(width===375)await sub.getByRole('button',{name:'关闭',exact:true}).click();
   else await page.keyboard.press('Escape');
   await sub.waitFor({state:'detached'});
   const back=await sample('back');
   assert(back.focus&&back.hit&&back.inside,'return to the same visible major control after dismissal');
   assert.equal(await card.evaluate(n=>[...n.parentElement.children].indexOf(n)),7);
   assert.doesNotMatch(await picker.locator('.md-history').innerText(),/结束当前操作后更新排序/);
   assert(await picker.locator('.md-save').isDisabled());
   await button.tap();
   assert.equal(await button.getAttribute('aria-pressed'),'true');
   await confirmSheet(page,picker,shot,[[code,id,name]],states);
   assert.deepEqual(errors,[]);
   console.log('PASS',key,width);
   return;
  }
  const after=await sample('clicked',point);
  if(clip){
   assert.deepEqual(after.contacts.map(c=>c[0]),['pointerdown','pointerup','click']);
   for(const [,x,y] of after.contacts)assert(Math.abs(x-point.x)<1&&Math.abs(y-point.y)<1&&y>aim.top);
  }
  // Record the actual selection even if a wrong button was activated.
  const pressed=await picker.locator('.md-add[aria-pressed=true]').count();
  const open=await summary.evaluate(n=>n.parentElement.open);
  const selected=await button.getAttribute('aria-pressed');
  const count=await picker.locator('.md-count').innerText();
  if(action==='toggle'){
   assert(after.hit,'selected major must remain at the same touch point');
   assert.equal(selected,'true');
   const tap=async stage=>{
    if(mobile)await page.touchscreen.tap(point.x,point.y);
    else await page.mouse.click(point.x,point.y);
    const s=await sample(stage,point);
    assert.deepEqual(s.events.slice(-3),['pointerdown','pointerup','click'].map(t=>[t,true,true]));
    return s;
   };
   const undone=await tap('undo');
   assert.deepEqual(undone.selected,[]);
   assert(undone.hit&&await picker.locator('.md-save').isDisabled());
   const added=await tap('redo');
   assert.equal(added.events.length,9);
   assert(added.hit);
   assert.deepEqual(added.selected,[name]);
   const choose=picker.getByRole('combobox',{name:'排序',exact:true});
   await choose.selectOption('招生人数');
   const counts=await picker.locator('.md-card .md-figures span:first-child b').allTextContents();
   const numbers=counts.map(t=>Number.parseInt(t,10));
   assert(numbers.length>=2&&numbers.every(Number.isInteger));
   assert.deepEqual(numbers,[...numbers].sort((a,b)=>b-a));
   assert.equal(await button.getAttribute('aria-pressed'),'true');
   assert.doesNotMatch(await picker.locator('.md-history').innerText(),/结束当前操作后更新排序/);
   await shot('intentional-sort');
  }
  if(!source&&pressed){
   assert(await picker.locator('.md-save').isEnabled());
   await confirmSheet(page,picker,shot,[...earlier,[code,id,name]],states);
  }
  assert.equal(open,source);
  assert.equal(selected,String(!source));
  if(pair)assert.match(count,source?/已选 1 \/ 6 个专业/:/已选 2 \/ 6 个专业/);
  else if(!source)assert.match(count,/已选 1 \/ 6 个专业/);
  assert.deepEqual(after.events,['pointerdown','pointerup','click'].map(t=>[t,true,true]),'one trusted click at the original point');
  for(const s of arrivals){
   assert(s.hit&&s.inside===!clip&&Math.abs(s.y-states[0].y)<=1,'stationary through '+s.stage);
   assert.equal(s.outer,aim.outer);
   if(action.startsWith('focus')||action==='middleFocus')assert.equal(s.focus,true);
  }
  assert.equal(pressed,earlier.length+(source?0:1));
  assert.deepEqual(after.selected.slice().sort(),[...earlier.map(e=>e[2]),...source?[]:[name]].sort());
  if(source){
   assert.equal(await summary.evaluate(n=>n.parentElement.open),true);
   assert.match(await card.locator('details').innerText(),/选科原文/);
   assert.equal(await picker.locator('.md-save').isDisabled(),!pair);
   if(pair)await confirmSheet(page,picker,shot,earlier,states);
  }
  assert.deepEqual(errors,[]);
  console.log('PASS',key,width);
 }catch(e){await reportFailure(key,e,states,()=>shot('failed'))}
 finally{
  for(const gate of gates.values())gate.resolve();
  if(output)fs.writeFileSync(path.join(output,key+'.json'),JSON.stringify({base,key,states,errors}));
  await ctx.close();
 }
}
module.exports=async function latePicker(browser,{site,output}={}){
 if(site)assert(['https://139.199.78.12/zhaopin/','https://tanghongliang1024-boop.github.io/zhaopin/'].includes(site));
 if(output)fs.mkdirSync(output,{recursive:true});
 assert.equal(cases.length,139);
 for(const c of cases)await run(browser,{site,output},c);
};
if(require.main===module){
 const {chromium}=require('playwright');
 (async()=>{
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||(process.platform==='win32'?'chrome':undefined)});
  try{await module.exports(browser,{site:process.env.MAJOR_LATE_SITE,output:process.env.MAJOR_LATE_EVIDENCE})}
  finally{await browser.close()}
 })().catch(e=>{console.error(e);process.exitCode=1});
}
