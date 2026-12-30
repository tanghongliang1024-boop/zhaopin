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
for(const size of [mobile,[375,812],[640,360],desktop]){
 for(const origin of ['text','law']){
  add(size,origin,2024,'wheel-other');
  add(size,origin,2025,'wheel-chosen');
 }
}
for(const size of [mobile,[375,812]]){
 add(size,'law',2025,'swipe-other');
 add(size,'law',2024,'swipe-chosen');
}
for(const origin of ['text','law'])add(desktop,origin,2024,'wheel-selection');
for(const size of [mobile,[375,812],[640,360]]){
 for(const origin of ['text','law'])add(size,origin,2025,'swipe-near');
}
const ranges=require('./major-source-ranges.cjs');
cases.push(...ranges.cases);
for(const size of [[320,640],[375,690]]){
 add(size,'law',2024,'end-park');
 add(size,'law',2025,'end-revisit');
 add(size,'law',2024,'end-repeat-wheel');
 add(size,'law',2025,'end-repeat-key');
 add(size,'law',2025,'end-finger');
}
add(mobile,'law',2024,'wheel-prior');
add(desktop,'law',2025,'wheel-prior');
add([1240,605],'text',2024,'away');
assert.equal(cases.length,120);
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
function pendingHistory({origin,first,action,visible,selected:word,scale,moveAfterFirst}){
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
  let top=(await control.boundingBox()).y;
  const focus=await control.page().evaluateHandle(()=>document.activeElement);
  const before=await index(row);
  assert.equal(before,law?3:7);
  const at=p=>control.evaluate((n,{x,y})=>n.contains(document.elementFromPoint(x,y)),p);
  assert.ok(await at(point),'target initially visible');
  try{
   await release(picker,async year=>{
    const now=(await control.boundingBox()).y;
    assert.ok(Math.abs(now-top)<1,year+' shifted '+origin+' from '+top+' to '+now);
    // A stationary reader should see at most the nearest physical pixel rounding.
    if(scale)assert.ok(Math.abs(now-top)*scale<=.52,year+' accumulated offset at '+scale+' from '+top+' to '+now);
    assert.ok(await at(point),'unchanged physical target '+year);
    assert.ok(await focus.evaluate(n=>document.activeElement===n),'same focus '+year);
    assert.equal(await row.locator('.md-proof details[open]').count(),1);
    assert.equal(await index(row),before);
    if(year===first&&moveAfterFirst){
     // A deliberate scroll between the two arrivals must take priority over the old location.
     const moved=await control.evaluate(n=>{
      const pane=n.closest('.md-body');
      pane.scrollBy(0,-1);
      return n.getBoundingClientRect().top;
     });
     assert.equal(moved,now+1);
     top=moved;
    }
   });
   if(law){
    for(const [y,rank]of [[2024,'1958名'],[2025,'2614名']]){
     assert.equal(await row.locator('.md-year[data-year="'+y+'"] span b').nth(2).innerText(),rank);
    }
   }else assert.match(await picker.locator('.md-history').innerText(),/结束当前操作后更新排序/);
   await shot('loaded');
  }finally{await focus.dispose()}
 }
 async function resumed(picker,row,picked=false){
  const status=picker.locator('.md-history');
  await status.filter({hasNotText:'结束当前操作后更新排序'}).waitFor();
  assert.equal(await index(row),law?3:5);
  assert.equal(await picker.locator('.md-add[aria-pressed=true]').count(),picked?1:0);
  assert.equal(await picker.getByRole('button',{name:'保存志愿',exact:true}).isEnabled(),picked);
  const gap=await picker.locator('.md-body').evaluate(n=>{
   const end=n.querySelector('.md-history').getBoundingClientRect().bottom-n.getBoundingClientRect().top+n.scrollTop;
   return n.scrollHeight-Math.max(n.clientHeight,end+parseFloat(getComputedStyle(n).paddingBottom));
  });
  assert.ok(Math.abs(gap)<=2,'extra scroll space '+gap);
 }
 async function revisit(picker,row,touch,shot){
  const page=picker.page(),pane=picker.locator('.md-body'),summary=row.locator('.md-proof summary');
  const otherName=law?'经济学类':'工业设计';
  const other=picker.locator('.md-card').filter({has:picker.page().getByRole('button',{name:otherName,exact:true})});
  const pick=action.endsWith('chosen'),finger=action.startsWith('swipe');
  const next=other.locator(pick?'.md-add':'.md-proof summary');
  await ranges.openSource(summary,touch);
  await row.locator('.rec-subject-original').waitFor();
  if(!pick)await ranges.openSource(next,touch);
  else if(touch)await next.tap();else await next.click();
  await other.locator(pick?'.md-add[aria-pressed=true]':'.md-proof details[open]').waitFor();
  assert.equal(await picker.locator('.md-proof details[open]').count(),pick?1:2);
  assert.ok(await next.evaluate(n=>n===document.activeElement));
  const excerpt=other.locator('.rec-subject-original');
  let selected;
  if(action==='wheel-selection'){
   const position=await excerpt.evaluate(n=>{
    const text=n.firstChild,i=text.textContent.indexOf('物理'),range=new Range();
    range.setStart(text,i);range.setEnd(text,i+1);
    const r=range.getBoundingClientRect(),b=n.getBoundingClientRect();
    return {x:r.left+r.width/2-b.left,y:r.top+r.height/2-b.top};
   });
   await excerpt.dblclick({position});
   selected=await excerpt.evaluate(n=>{
    const s=getSelection();
    return n.contains(s.anchorNode)&&n.contains(s.focusNode)?s.toString():'';
   });
   assert.ok(selected.includes('物'),'selected part of a different plan');
  }
  const bg=await page.evaluate(()=>scrollY);
  const b=await pane.boundingBox(),mid=b.y+b.height/2,x=Math.floor(b.x+b.width-(finger?13:5));
  const distance=()=>summary.evaluate((n,y)=>{
   const r=n.getBoundingClientRect();return Math.round(r.top+r.height/2-y);
  },mid);
  let delta=await distance();
  assert.ok(delta>75,'second action left the original reading area');
  // Return only by scrolling. A locator click here would focus and reveal the first source.
  const events=await pane.evaluateHandle(n=>{
   const state={types:[],done:false};
   let input=null,scrolled=false;
   for(const type of ['wheel','touchstart','touchmove','touchend','pointercancel','scroll','scrollend']){
    n.addEventListener(type,e=>{
     if(!e.isTrusted)return;
     if(!state.types.includes(e.type))state.types.push(e.type);
     if(e.type==='wheel'||e.type==='touchstart'){
       input=e;scrolled=false;state.done=false;
     }
     if(!input||e.target!==n||e.timeStamp<input.timeStamp)return;
     if(e.type==='scroll'){scrolled=true;state.done=false}
     if(e.type==='scrollend'&&scrolled&&
        (input.type==='wheel'||state.types.includes('touchend')))state.done=true;
    },{capture:true,passive:true});
   }
   return state;
  });
  try{
   if(action==='wheel-prior'){
    // A scroll left over from opening the other card can end before the new wheel input.
    const previous=await pane.evaluate(n=>{
     const y=n.scrollTop;
     // The top is exactly reachable even when ten CSS pixels land between device pixels.
     n.scrollTo(0,0);
     return {y,top:n.scrollTop};
    });
    assert.ok(previous.y>10,'programmatic return must travel more than ten pixels');
    assert.equal(previous.top,0);
    await page.waitForFunction(s=>s.types.includes('scroll')&&s.types.includes('scrollend'),events);
    const prior=await events.jsonValue();
    assert.ok(!prior.types.includes('wheel'));
    assert.equal(prior.done,false,'a prior programmatic scroll cannot complete this wheel gesture');
    delta=await distance();
   }
   if(finger){
    const cdp=await page.context().newCDPSession(page);
    try{
     const move=(type,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:y?[{x,y}]:[]});
     const start=Math.floor(b.y+b.height-12);
     // Lift after easing to a stop. Keep every touch point inside the panel.
     for(let stroke=0;stroke<12;stroke++){
      const current=await summary.boundingBox(),remaining=current.y+current.height/2-mid;
      if(Math.abs(remaining)<30)break;
      assert.ok(remaining>0,'swipe overshot the source '+remaining);
      const travel=Math.round(Math.min(remaining+14,b.height-24)),steps=Math.max(9,Math.ceil(travel/18));
      await events.evaluate(s=>{s.done=false;s.types=[]});
      await move('touchStart',start);
      for(let i=1;i<=steps;i++)await move('touchMove',start-travel*(1-(1-i/steps)**2));
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
      await move('touchEnd');
      await page.waitForFunction(s=>s.done&&s.types.includes('touchmove'),events);
     }
    }finally{await cdp.detach()}
   }else{
    await page.mouse.move(x,mid);
    await page.mouse.wheel(0,delta);
   }
   await page.waitForFunction(s=>s.done&&s.types.includes('scroll'),events);
   const state=await events.jsonValue();
   for(const name of finger?['touchstart','touchmove','touchend','pointercancel']:['wheel']){
    assert.ok(state.types.includes(name),JSON.stringify(state));
   }
  }finally{await events.dispose()}
  const rect=await summary.boundingBox();
  const point={x:rect.x+rect.width/2,y:rect.y+rect.height/2};
  assert.ok(Math.abs(point.y-mid)<(finger?32:2),JSON.stringify({point,mid,delta}));
  assert.ok(!await summary.evaluate(n=>n===document.activeElement));
  const offscreen=async()=>{
   if(!selected)return;
   const data=await excerpt.evaluate(n=>{
    const s=getSelection(),frame=n.closest('.md-body').getBoundingClientRect();
    return [n.contains(s.anchorNode),n.contains(s.focusNode),s.toString(),n.getBoundingClientRect().bottom<=frame.top];
   });
   assert.deepEqual(data,[true,true,selected,true],'other selection stays outside the viewport');
  };
  await offscreen();
  await shot('returned');
  await intact(picker,row,summary,point,shot);
  await offscreen();
  const signal=await summary.evaluateHandle(n=>{
   const state={events:[]};
   for(const type of ['pointerdown','click'])document.addEventListener(type,e=>{
    state.events.push([e.type,e.isTrusted&&n.contains(e.target),e.pointerType]);
   },{capture:true,once:true});
   return state;
  });
  try{
   if(touch)await page.touchscreen.tap(point.x,point.y);else await page.mouse.click(point.x,point.y);
   const type=touch?'touch':'mouse';
   assert.deepEqual((await signal.jsonValue()).events,[['pointerdown',true,type],['click',true,type]]);
  }finally{await signal.dispose()}
  await row.locator('details:not([open])').waitFor();
  await resumed(picker,row,pick);
  assert.equal(await other.locator('.md-proof details[open]').count(),pick?0:1);
  assert.equal(await other.locator('.md-add').getAttribute('aria-pressed'),String(pick));
  assert.equal(await page.evaluate(()=>scrollY),bg);
  await shot('closed');
 }
 async function nudge(picker,row,shot){
  const page=picker.page(),summary=row.locator('.md-proof summary');
  const pane=picker.locator('.md-body'),bg=await page.evaluate(()=>scrollY);
  const state=await row.evaluateHandle(card=>{
   const pane=card.closest('.md-body'),data={opened:false,ended:false,cancelled:false,clicked:false};
   card.querySelector('details').addEventListener('toggle',()=>requestAnimationFrame(()=>{data.opened=true}),{once:true});
   pane.addEventListener('touchmove',()=>{
    pane.addEventListener('scrollend',e=>{data.ended=e.isTrusted},{once:true});
   },{once:true,passive:true});
   pane.addEventListener('pointercancel',e=>{data.cancelled=e.isTrusted},{once:true});
   pane.addEventListener('click',()=>{if(data.opened)data.clicked=true});
   return data;
  });
  try{
   await summary.tap();
   await page.waitForFunction(s=>s.opened,state);
   const frame=await pane.boundingBox(),before=await summary.boundingBox();
   const x=Math.floor(frame.x+frame.width-36),y=Math.floor(before.y-22);
   assert.ok(await row.evaluate((n,p)=>{
    const hit=document.elementFromPoint(p.x,p.y);
    return n.contains(hit)&&!hit.closest('button,a,details');
   },{x,y}),'swipe starts on the same card outside its source');
   const cdp=await page.context().newCDPSession(page);
   try{
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    for(const step of [7,14,21,28,33,36,38,39]){
     await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y+step}]});
    }
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   }finally{await cdp.detach()}
   await page.waitForFunction(s=>s.ended,state);
   assert.deepEqual(await state.jsonValue(),{opened:true,ended:true,cancelled:true,clicked:false});
   const r=await summary.boundingBox(),point={x:r.x+r.width/2,y:r.y+r.height/2};
   assert.ok(r.y>before.y&&await summary.evaluate(n=>document.activeElement===n));
   await shot('returned');
   await intact(picker,row,summary,point,shot);
   await page.touchscreen.tap(point.x,point.y);
   await row.locator('details:not([open])').waitFor();
   assert.equal((await state.jsonValue()).clicked,true);
  }finally{await state.dispose()}
  await resumed(picker,row);
  assert.equal(await page.evaluate(()=>scrollY),bg);
  await shot('closed');
 }
 async function endOfList(picker,row,shot){
  const page=picker.page(),pane=picker.locator('.md-body'),summary=row.locator('.md-proof summary');
  await ranges.openSource(summary,true);
  await row.locator('.rec-subject-original').waitFor();
  const bg=await page.evaluate(()=>scrollY),b=await pane.boundingBox(),mid=b.y+b.height/2;
  await page.mouse.move(b.x+b.width-5,mid);
  const key=action.endsWith('-key');
  async function move(delta,keyboard=false,repeat=false){
   const turn=await pane.evaluateHandle((n,useKey)=>{
    const v={input:false,moved:false,end:false};
    n.addEventListener(useKey?'keydown':'wheel',e=>{
     v.input=e.isTrusted&&(useKey?e.key==='End':e.deltaY!==0);
    },{once:true,passive:true});
    n.addEventListener('scroll',e=>{v.moved=e.isTrusted},{once:true});
    n.addEventListener('scrollend',e=>{v.end=v.input&&e.isTrusted},{once:true});
    return v;
   },keyboard);
   try{
    if(keyboard)await page.keyboard.press('End');else await page.mouse.wheel(0,delta);
    await page.waitForFunction((v)=>v.input,turn);
    if(repeat){
     await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
     assert.equal((await turn.jsonValue()).moved,false,'repeat at list end must not change scrollTop');
    }else await page.waitForFunction(v=>v.moved&&v.end,turn);
   }finally{await turn.dispose()}
  }
  if(action==='end-finger')await ranges.swipeToEnd(pane);else await move(9000,key);
  const parked=await pane.evaluate(n=>({
   y:n.scrollTop,max:n.scrollHeight-n.clientHeight,
   gap:n.querySelector('.md-history').getBoundingClientRect().bottom+
     parseFloat(getComputedStyle(n).paddingBottom)-n.getBoundingClientRect().bottom
  }));
  assert.ok(parked.y>0&&Math.abs(parked.gap)<1&&Math.abs(parked.max-parked.y)<=1,JSON.stringify(parked));
  const header=await summary.boundingBox();
  assert.ok(header.y+header.height<b.y,'title already scrolled off the top');
  assert.ok(await row.locator('details').evaluate(n=>
   n.getBoundingClientRect().bottom>n.closest('.md-body').getBoundingClientRect().top
  ),'the trailing part of this source is still visible');
  await shot('bottom');
  if(action.startsWith('end-repeat-')){
   await move(9000,key,true);
   assert.equal(await pane.evaluate(n=>n.scrollTop),parked.y);
  }
  if(action!=='end-revisit'){
   await release(picker,async year=>{
    assert.equal(await pane.evaluate(n=>n.scrollTop),parked.y,'respect user scroll '+year);
    assert.equal(await row.locator('.md-proof details[open]').count(),1);
   });
   await shot('loaded');
  }
  const current=await summary.boundingBox();
  await move(Math.round(current.y+current.height/2-mid));
  const rect=await summary.boundingBox(),point={x:rect.x+rect.width/2,y:rect.y+rect.height/2};
  assert.ok(Math.abs(point.y-mid)<1);
  if(action==='end-revisit')await intact(picker,row,summary,point,shot);
  await page.touchscreen.tap(point.x,point.y);
  await row.locator('details:not([open])').waitFor();
  await resumed(picker,row);
  assert.equal(await page.evaluate(()=>scrollY),bg);
  await shot('done');
 }
 async function reading(picker,row,touch,shot){
  if(action.startsWith('end-'))return endOfList(picker,row,shot);
  if(action.startsWith('range-span-'))return ranges.spanCards({picker,row,shot,release,resumed,action});
  if(action.startsWith('range-bottom-'))return ranges.atFooter({picker,row,shot,release,resumed,visible,selected:word,action});
  if(action.startsWith('range-'))return ranges.test({picker,row,action,shot,release,resumed});
  if(action==='swipe-near')return nudge(picker,row,shot);
  if(action.startsWith('wheel-')||action.startsWith('swipe-'))return revisit(picker,row,touch,shot);
  const page=picker.page(),source=row.locator('.md-proof details'),summary=source.locator('summary');
  await ranges.openSource(summary,touch);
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
   const title='工科试验班（徐特立英才班）';
   const target=picker.getByRole('button',{name:title,exact:true});
   const t=await target.boundingBox(),point={x:t.x+t.width/2,y:t.y+t.height/2};
   const hit=()=>target.evaluate((n,p)=>n.contains(document.elementFromPoint(p.x,p.y)),point);
   const two=page.viewportSize().width===1280;
   assert.equal(await hit(),two);
   const first=picker.locator('.md-card').first().locator('.md-name');
   assert.equal(await first.innerText(),'工业设计');
   await release(picker,async()=>{
    assert.equal(await pane.evaluate(n=>n.scrollTop),0);
    if(two)assert.ok(await hit(),'second heading stays tappable when a different source is left open');
   });
   if(two){
    assert.equal(await index(row),7);
    assert.match(await picker.locator('.md-history').innerText(),/结束当前操作后更新排序/);
    await shot('before-details');
    await page.mouse.click(point.x,point.y);
    const view=page.getByRole('dialog',{name:'专业详情',exact:true});
    assert.equal(await view.locator('h4').innerText(),title);
    await shot('details');
    assert.equal(await page.locator('.md-picker .md-body').evaluate(n=>n.scrollTop),0);
    await page.keyboard.press('Escape');
    await view.waitFor({state:'detached'});
    assert.ok(await target.evaluate(n=>{
     const r=n.getBoundingClientRect();
     return document.activeElement===n&&n.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    }),'return to the same title after reordering');
    await shot('back');
    await away();
   }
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
