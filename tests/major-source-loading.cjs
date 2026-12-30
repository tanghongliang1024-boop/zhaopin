'use strict';
// Exercise late history on real plan rows. The clock and response order do not decide the test.
const assert=require('node:assert/strict');
const mobile=[320,568],desktop=[1280,820];
const cases=[];
function add([width,height],origin,first,action='close'){
 const label=['source-return',origin,first,action].join('-');
 cases.push([width,height,{},label,{origin,first,action}]);
}
for(const size of [mobile,[375,551],[640,360],desktop]){
 for(const origin of ['text','link','law'])for(const first of [2024,2025])add(size,origin,first);
}
for(const size of [mobile,desktop]){
 add(size,'law',2025,'retry');
 for(const action of ['note','away','leave','filter','switch','keyboard'])add(size,'text',2024,action);
}
assert.equal(cases.length,38);
assert.equal(new Set(cases.map(([w,,,key])=>w+'-'+key)).size,cases.length);

// An absent spinner is not proof that either year has arrived. The picker reports completion
// separately from the result cards. One school has no 2025 row, so counting years alone is unsafe.
// From the two archived reference lists (eol-155 and eol-230), Hunan physics 104.
// Industrial design appears in the first list. The aerospace program has no matching row.
const bit24={
 '工业设计':['658分','1494名'],
 '工科试验班（信息科学技术）':['658分','1494名'],
 '工科试验班（徐特立英才班）':['662分','1144名'],
 '工科试验班（拔尖计划）':['661分','1233名'],
 '工科试验班（智能制造与智能车辆菁英班）':['659分','1411名'],
 '工科试验班（电子信息实验班）':['658分','1494名'],
 '理科试验班（理学与材料菁英班）':['659分','1411名'],
 '经济管理试验班（含数字化管理方向）':['658分','1494名']
};
const complete=picker=>picker.locator('.md-history > span[aria-live="polite"]').filter({hasText:/^同省同科类.*无确切记录显示/});
async function loaded(picker,law){
 await complete(picker).waitFor();
 const status=picker.locator('.md-history');
 assert.doesNotMatch(await status.innerText(),/查询历年专业记录中|查询失败/);
 assert.equal(await status.getByRole('button').count(),0);
 for(const [year,count] of [[2024,law?4:8],[2025,law?4:0]]){
  assert.equal(await picker.locator('.md-year[data-year="'+year+'"]').count(),count,'history '+year);
 }
 if(!law){
  const rows=await picker.locator('.md-year[data-year="2024"]').evaluateAll(lines=>lines.map(n=>[
   n.closest('.md-card').querySelector('.md-name').innerText.trim(),
   [...n.querySelectorAll('span b')].slice(1,3).map(b=>b.innerText.trim())
  ]));
  assert.deepEqual(Object.fromEntries(rows),bit24);
 }
}
function pendingHistory({origin,first,action}){
 const gates=new Map([2024,2025].map(year=>[year,{...Promise.withResolvers(),requests:0}]));
 const law=origin==='law',retry=action==='retry';
 async function intercept(route){
  const match=new URL(route.request().url()).pathname.match(/\/province-43-admission-(202[45])-01\.json$/);
  if(!match)return false;
  const year=Number(match[1]),gate=gates.get(year);
  gate.requests++;
  if(retry&&year===2024&&gate.requests===1){await route.abort();return true}
  await gate.promise;
  return false;
 }
 async function pending(picker){
  const status=picker.locator('.md-history');
  if(retry){
   const button=status.getByRole('button',{name:'重试'});
   await button.waitFor();
   assert.match(await status.innerText(),/2024 年查询失败/);
   assert.equal(await complete(picker).count(),0);
   await button.click();
  }
  await status.filter({hasText:'查询历年专业记录中'}).waitFor();
  assert.equal(await complete(picker).count(),0);
  assert.equal(await picker.locator('.md-year:not([data-year="2026"])').count(),0);
 }
 async function release(picker,check){
  const status=picker.locator('.md-history > span[aria-live="polite"]');
  for(const year of [first,first===2025?2024:2025]){
   const gate=gates.get(year);
   assert.equal(gate.requests,year===2024&&retry?2:1,'withheld '+year);
   // Even when a year has no matched professional scores the live region is updated.
   const seen=await status.evaluateHandle(n=>{
    const signal={changed:false};
    const observer=new MutationObserver(()=>{observer.disconnect();signal.changed=true});
    observer.observe(n,{childList:true});
    return signal;
   });
   gate.resolve();
   try{await picker.page().waitForFunction(sig=>sig.changed,seen)}
   finally{await seen.dispose()}
   if(year===first){
    assert.match(await status.innerText(),/查询历年专业记录中/);
    assert.equal(await complete(picker).count(),0);
    assert.equal(await picker.locator('.md-year[data-year="'+year+'"]').count(),law?4:year===2024?8:0);
   }else await loaded(picker,law);
   await check(year);
  }
 }
 const index=row=>row.evaluate(n=>Array.from(n.parentElement.children).indexOf(n));
 async function intact(picker,row,control,point,shot){
  const top=(await control.boundingBox()).y;
  const focus=await control.page().evaluateHandle(()=>document.activeElement);
  const before=await index(row);
  assert.equal(before,law?3:7);
  const at=p=>control.evaluate((n,{x,y})=>n.contains(document.elementFromPoint(x,y)),p);
  assert.ok(await at(point),'target initially visible');
  try{
   await release(picker,async year=>{
    const now=(await control.boundingBox()).y;
    assert.ok(Math.abs(now-top)<1,year+' shifted '+origin+' from '+top+' to '+now);
    assert.ok(await at(point),'unchanged physical target '+year);
    assert.ok(await focus.evaluate(n=>document.activeElement===n),'same focus '+year);
    assert.equal(await row.locator('.md-proof details[open]').count(),1);
    assert.equal(await index(row),before);
   });
   if(law){
    for(const [y,rank]of [[2024,'1958名'],[2025,'2614名']]){
     assert.equal(await row.locator('.md-year[data-year="'+y+'"] span b').nth(2).innerText(),rank);
    }
   }else assert.match(await picker.locator('.md-history').innerText(),/结束当前操作后更新排序/);
   await shot('loaded');
  }finally{await focus.dispose()}
 }
 async function resumed(picker,row){
  const status=picker.locator('.md-history');
  await status.filter({hasNotText:'结束当前操作后更新排序'}).waitFor();
  assert.equal(await index(row),law?3:5);
  assert.equal(await picker.locator('.md-add[aria-pressed=true]').count(),0);
  assert.ok(await picker.getByRole('button',{name:'保存志愿',exact:true}).isDisabled());
  const gap=await picker.locator('.md-body').evaluate(n=>{
   const end=n.querySelector('.md-history').getBoundingClientRect().bottom-n.getBoundingClientRect().top+n.scrollTop;
   return n.scrollHeight-Math.max(n.clientHeight,end+parseFloat(getComputedStyle(n).paddingBottom));
  });
  assert.ok(Math.abs(gap)<=2,'extra scroll space '+gap);
 }
 async function reading(picker,row,touch,shot){
  const page=picker.page(),source=row.locator('.md-proof details'),summary=source.locator('summary');
  if(touch)await summary.tap();else await summary.click();
  await source.locator('.rec-subject-original').waitFor();
  const pane=picker.locator('.md-body');
  const away=async()=>{
   const b=await pane.boundingBox();
   await page.mouse.move(b.x+b.width/2,b.y+b.height/2);
   await page.mouse.wheel(0,-9000);
   await page.waitForFunction(()=>document.querySelector('.md-body').scrollTop===0);
   assert.ok((await summary.boundingBox()).y>b.y+b.height);
  };
  if(action==='away'){
   await away();
   await release(picker,async()=>assert.equal(await pane.evaluate(n=>n.scrollTop),0));
  }else{
   const note=action==='note';
   const target=note?source.locator('p').nth(2):summary;
   if(note){
    assert.equal((await target.innerText()).length,421);
    await target.evaluate(n=>n.scrollIntoView({block:'center',behavior:'instant'}));
    const header=await summary.boundingBox(),area=await pane.boundingBox();
    if(touch)assert.ok(header.y+header.height<area.y);
    else assert.ok(header.y>=area.y&&header.y+header.height<area.y+area.height);
   }
   const b=await target.boundingBox();
   await intact(picker,row,target,{x:b.x+b.width/2,y:b.y+b.height/2},shot);
   if(action==='keyboard'){
    assert.ok(await summary.evaluate(n=>document.activeElement===n));
    await page.keyboard.press('Enter');
    await row.locator('details:not([open])').waitFor();
   }else if(action==='filter'){
    const search=picker.getByRole('searchbox');
    await search.fill('工业设计');
    assert.equal(await picker.locator('.md-card').count(),1);
    assert.equal(await row.count(),0);
    await search.fill('');
    assert.equal(await pane.evaluate(n=>n.scrollTop),0);
   }else if(action==='switch'){
    const tab=group=>picker.locator('[role="tab"][data-group="'+group+'"]');
    assert.equal(await tab('104').getAttribute('aria-selected'),'true');
    await tab('103').click();
    assert.equal(await tab('103').getAttribute('aria-selected'),'true');
    assert.equal(await row.count(),0);
    assert.equal(await picker.locator('.md-card').count(),2);
    await picker.getByRole('button',{name:'工科试验班（卓越班）',exact:true}).waitFor();
    await tab('104').click();
    assert.equal(await tab('104').getAttribute('aria-selected'),'true');
    assert.equal(await pane.evaluate(n=>n.scrollTop),0);
   }else await away();
  }
  await resumed(picker,row);
  if(['away','leave','note'].includes(action))assert.equal(await pane.evaluate(n=>n.scrollTop),0);
  await shot('done');
 }
 return {intercept,pending,intact,resumed,reading,dispose:()=>{for(const g of gates.values())g.resolve()}};
}
module.exports={cases,loaded,pendingHistory};
