'use strict';
const assert=require('node:assert/strict');

// Beijing Institute of Technology group 104. Two adjacent sources can appear in the same panel.
// The start of the 421-character note can leave the screen while the end is still visible.
const cases=[];
for(const [width,height] of [[1280,820],[1440,900]]){
 for(const kind of ['plain','first','last','forward','backward','wrap','shift-forward','shift-backward']){
  const action='range-'+kind;
  cases.push([width,height,{},'source-return-text-2025-'+action,{origin:'text',first:2025,action}]);
 }
}

// Visibility alone does not mean the dialog has positioned this disclosure.
// Arm before the trusted click, then let the same disclosure finish its toggle listeners.
async function openSource(summary,touch=false){
 const state=await summary.evaluateHandle(n=>{
  const d=n.closest('details');
  if(!d||d.open)throw Error('expected a closed plan source');
  const result={ready:false};
  d.addEventListener('toggle',e=>{
   if(e.isTrusted&&e.target===d&&e.newState==='open')
    requestAnimationFrame(()=>{result.ready=d.open&&d.isConnected});
  },{once:true});
  return result;
 });
 try{
  if(touch)await summary.tap();else await summary.click();
  await summary.page().waitForFunction(s=>s.ready,state);
 }finally{await state.dispose()}
}
async function letter(paragraph,word,offset=0){
 return paragraph.evaluate((p,{word,offset})=>{
  const n=p.firstChild,i=n.textContent.indexOf(word);
  if(i<0)throw Error('word not found '+word);
  const r=new Range();
  r.setStart(n,i+offset);r.setEnd(n,i+offset+1);
  const b=r.getBoundingClientRect(),x=b.x+b.width*.45,y=b.y+b.height/2;
  if(!p.contains(document.elementFromPoint(x,y)))throw Error('letter not visible '+word);
  return {x,y};
 },{word,offset});
}

async function test({picker,row,action,shot,release,resumed}){
 const pane=picker.locator('.md-body'),page=picker.page(),mouse=page.mouse;
 const economy=picker.locator('.md-card').filter({has:page.getByRole('button',{name:'经济管理试验班（含数字化管理方向）',exact:true})});
 const target=economy.locator('.md-proof summary');
 await openSource(target);
 const source=row.locator('.md-proof details');
 await openSource(source.locator('summary'));
 const previous=source.locator('.rec-subject-original'),note=source.locator('p').nth(2);
 assert.equal((await note.innerText()).length,421);
 await note.evaluate(p=>p.scrollIntoView({block:'center',behavior:'instant'}));
 const first=await letter(note,'物理'),last=await letter(note,'00700',2);
 const shift=action.startsWith('range-shift-'),kind=action.split('-').at(-1);
 const visible=['last','forward','backward'].includes(kind);
 if(['forward','backward','wrap'].includes(kind)){
  const top=await letter(previous,'物理');
  let from=top,to=last;
  if(kind==='backward')[from,to]=[last,top];
  if(kind==='wrap'){from=await letter(note,'材料成型');to=first}
  if(shift){
   await mouse.click(from.x,from.y);
   await page.keyboard.down('Shift');
   try{await mouse.click(to.x,to.y)}finally{await page.keyboard.up('Shift')}
  }else{
   await mouse.move(from.x,from.y);
   await mouse.down();
   await mouse.move(from.x+(kind==='forward'?12:-12),from.y,{steps:3});
   await mouse.move(to.x,to.y,{steps:8});
   await mouse.up();
  }
 }else if(kind==='plain')await mouse.click(first.x,first.y);
 else{
  const point=kind==='last'?last:first;
  await mouse.dblclick(point.x,point.y);
 }
 const bg=await page.evaluate(()=>scrollY),frame=await pane.boundingBox(),p=await note.boundingBox();
 const dy=Math.round(p.y+p.height-frame.y-24);
 const stop=await pane.evaluateHandle(panel=>{
  const event={wheel:false,moved:false,ended:false};
  panel.addEventListener('wheel',e=>{event.wheel=e.isTrusted},{passive:true,once:true});
  panel.addEventListener('scroll',e=>{event.moved=e.isTrusted},{once:true});
  panel.addEventListener('scrollend',e=>{event.ended=e.isTrusted},{once:true});
  return event;
 });
 try{
  await mouse.move(frame.x+frame.width-5,frame.y+frame.height/2);
  await mouse.wheel(0,dy);
  await page.waitForFunction(s=>s.ended&&s.moved&&s.wheel,stop);
 }finally{await stop.dispose()}
 const snapshot=()=>note.evaluate(p=>{
  const viewport=p.closest('.md-body').getBoundingClientRect(),s=getSelection();
  const rects=s.isCollapsed?[]:[...s.getRangeAt(0).getClientRects()].filter(r=>r.height&&r.width);
  return {text:s.toString(),tail:p.getBoundingClientRect().bottom-viewport.top,
    bottom:rects.length?rects.at(-1).bottom-viewport.top:null,
    anchor:p.contains(s.anchorNode),focus:p.contains(s.focusNode)};
 });
 const before=await snapshot();
 assert.ok(Math.abs(before.tail-24)<1,JSON.stringify(before));
 if(kind==='plain')assert.equal(before.text,'');
 else{
  if(kind==='first')assert.ok(before.text.includes('物'));
  if(kind==='last')assert.ok(before.text.includes('7'));
  if(kind==='wrap')assert.ok(before.text.length>50&&before.anchor&&before.focus);
  if(kind==='forward'||kind==='backward'){
   assert.ok(before.text.length>400);
   assert.equal(before.anchor,kind==='backward');
   assert.equal(before.focus,kind==='forward');
  }
  assert.ok(visible?before.bottom>12:before.bottom<0,JSON.stringify(before));
 }
 const a=await target.boundingBox(),point={x:a.x+a.width/2,y:a.y+a.height/2};
 const hit=()=>target.evaluate((n,pt)=>n.contains(document.elementFromPoint(pt.x,pt.y)),point);
 assert.ok(await hit());
 assert.equal(await picker.locator('.md-proof details[open]').count(),2);
 const focus=await page.evaluateHandle(()=>document.activeElement);
 await shot('before');
 try{
  await release(picker,async year=>{
   const now=await snapshot(),top=(await target.boundingBox()).y;
   assert.equal(now.text,before.text,'same selected words');
   assert.deepEqual([now.anchor,now.focus],[before.anchor,before.focus]);
   assert.equal(await picker.locator('.md-proof details[open]').count(),2);
   assert.ok(await focus.evaluate(n=>n===document.activeElement));
   if(visible){
    assert.ok(Math.abs(now.bottom-before.bottom)<1,year+' selection '+before.bottom+' to '+now.bottom);
   }else{
    assert.ok(Math.abs(top-a.y)<1,year+' heading '+a.y+' to '+top);
    assert.ok(await hit(),'still over same heading');
   }
  });
 }finally{await focus.dispose()}
 await shot('loaded');
 assert.match(await picker.locator('.md-history').innerText(),/结束当前操作后更新排序/);
 if(visible){
  await mouse.wheel(0,-9000);
  await page.waitForFunction(()=>document.querySelector('.md-body').scrollTop===0);
 }else{
  await mouse.click(point.x,point.y);
  await economy.locator('details:not([open])').waitFor();
 }
 await resumed(picker,row);
 assert.equal(await source.getAttribute('open'),'');
 assert.equal(await page.evaluate(()=>scrollY),bg);
 await shot('done');
}
// Same final major, same gesture, with and without a selection. The actual selected
// glyphs can be above the panel even though a line in the paragraph remains visible.
const footerCases=[];
for(const [width,height,visible] of [[320,640,false],[375,640,false],[320,812,true],[375,740,true]]){
 for(const selected of [false,true]){
  const first=width===320?2025:2024;
  const action='range-bottom-'+(selected?'word':'plain')+'-'+height;
  footerCases.push([width,height,{},'source-return-text-'+first+'-'+action,
    {origin:'text',first,action,visible,selected}]);
 }
}
for(const width of [320,375])for(const via of ['key','finger']){
 const first=width===320?2024:2025,action='range-bottom-'+via;
 footerCases.push([width,640,{},'source-return-text-'+first+'-'+action,
   {origin:'text',first,action,visible:false,selected:true}]);
}
// With the summary at the lower edge, open can be true before toggle moves the first word into view.
for(const [width,height,first,visible] of [[320,812,2024,true],[375,640,2025,false]]){
 const action='range-bottom-edge';
 footerCases.push([width,height,{},'source-return-text-'+first+'-'+action,
   {origin:'text',first,action,visible,selected:true}]);
}
async function swipeToEnd(pane){
 const page=pane.page(),b=await pane.boundingBox();
 const cdp=await page.context().newCDPSession(page);
 try{
  const touch=(type,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:y?[{x:Math.floor(b.x+b.width-13),y}]:[]});
  for(let stroke=0;stroke<5;stroke++){
   const event=await pane.evaluateHandle(n=>{
    const state={swipe:false,cancel:false,end:false,lift:false};
    for(const [key,type] of [['swipe','touchmove'],['cancel','pointercancel'],['lift','touchend'],['end','scrollend']])
     n.addEventListener(type,e=>{state[key]=e.isTrusted},{once:true,passive:true});
    return state;
   });
   try{
    const start=b.y+b.height-12;
    await touch('touchStart',start);
    for(let i=1;i<=14;i++)await touch('touchMove',start-(b.height-24)*(1-(1-i/14)**2));
    await touch('touchEnd');
    await page.waitForFunction(s=>s.swipe&&s.cancel&&s.lift&&s.end,event);
   }finally{await event.dispose()}
   if(await pane.evaluate(n=>n.scrollTop>=n.scrollHeight-n.clientHeight-1))break;
  }
 }finally{await cdp.detach()}
}
async function atFooter({picker,row,shot,release,resumed,visible,selected,action}){
 const page=picker.page(),mouse=page.mouse,pane=picker.locator('.md-body');
 const last=picker.locator('.md-card').filter({has:page.getByRole('button',{name:'经济管理试验班（含数字化管理方向）',exact:true})});
 const source=last.locator('.md-proof details'),title=source.locator('summary'),note=source.locator('p').nth(2);
 const index=()=>last.evaluate(n=>Array.from(n.parentElement.children).indexOf(n));
 assert.equal(await index(),8);
 if(action==='range-bottom-edge'){
  const gap=await title.evaluate(n=>{
   const panel=n.closest('.md-body'),edge=panel.getBoundingClientRect().bottom-4;
   panel.scrollBy({top:n.getBoundingClientRect().bottom-edge,behavior:'instant'});
   return edge-n.getBoundingClientRect().bottom;
  });
  assert.ok(Math.abs(gap)<1,'place the source next to the fixed controls');
 }
 await openSource(title,true);
 await note.waitFor();
 const first=await letter(note,'物理');
 if(selected)await mouse.dblclick(first.x,first.y);else await mouse.click(first.x,first.y);
 const checkText=()=>note.evaluate(n=>{
  const s=getSelection(),frame=n.closest('.md-body').getBoundingClientRect(),p=n.getBoundingClientRect();
  return {text:s.toString(),anchor:s.anchorNode===n.firstChild,focus:s.focusNode===n.firstChild,
   start:s.anchorOffset,end:s.focusOffset,top:p.top-frame.top,tail:p.bottom-frame.top,
   bottom:s.isCollapsed?null:s.getRangeAt(0).getBoundingClientRect().bottom-frame.top};
 });
 const b=await pane.boundingBox(),mid=b.y+b.height/2,bg=await page.evaluate(()=>scrollY);
 await mouse.move(b.x+b.width-5,mid);
 async function scroll(delta){
  const moved=await pane.evaluateHandle(n=>{
   const result={wheel:false,scroll:false,end:false};
   for(const name of ['wheel','scroll','scrollend']){
    n.addEventListener(name,e=>{result[name==='scrollend'?'end':name]=e.isTrusted},{once:true,passive:true});
   }
   return result;
  });
  try{
   await mouse.wheel(0,delta);
   await page.waitForFunction(r=>r.wheel&&r.scroll&&r.end,moved);
  }finally{await moved.dispose()}
 }
 if(action.endsWith('-key')){
  const moved=await pane.evaluateHandle(n=>{
   const state={key:false,end:false};
   n.addEventListener('keydown',e=>{state.key=e.key==='End'&&e.isTrusted},{once:true});
   n.addEventListener('scrollend',e=>{state.end=e.isTrusted},{once:true});
   return state;
  });
  try{
   await page.keyboard.press('End');
   await page.waitForFunction(s=>s.key&&s.end,moved);
  }finally{await moved.dispose()}
 }else if(action.endsWith('-finger')){
  await swipeToEnd(pane);
 }else await scroll(9000);
 const parked=await pane.evaluate(n=>n.scrollTop),initial=await checkText();
 assert.ok(await pane.evaluate(n=>n.scrollTop>0&&Math.abs(n.scrollHeight-n.clientHeight-n.scrollTop)<=1));
 const h=await title.boundingBox();
 assert.ok(h.y+h.height<b.y&&initial.tail>0,'offscreen heading, visible end of paragraph');
 if(selected){
  assert.ok(initial.anchor&&initial.focus&&initial.text.includes('物'));
  assert.ok(visible?initial.bottom>0:initial.bottom<0,JSON.stringify(initial));
 }else assert.equal(initial.text,'');
 await shot('parked');
 const keep=selected&&visible;
 let sorted=false;
 await release(picker,async year=>{
  const current=await checkText();
  assert.equal(current.text,initial.text);
  if(selected){
   assert.ok(current.anchor&&current.focus,'selection belongs to the same note');
   assert.deepEqual([current.start,current.end],[initial.start,initial.end],'keep the exact selection');
  }
  if(keep)assert.ok(Math.abs(current.bottom-initial.bottom)<1,year+' keep visible words in place');
  else assert.equal(await pane.evaluate(n=>n.scrollTop),parked,year+' leave the footer at its chosen offset');
  if(year===2024&&!keep)sorted=true;
  assert.equal(await index(),sorted?3:8);
  assert.equal(await source.getAttribute('open'),'');
 });
 await shot('loaded');
 if(keep)assert.match(await picker.locator('.md-history').innerText(),/结束当前操作后更新排序/);
 await scroll(-9000);
 await resumed(picker,row);
 assert.equal(await index(),3);
 if(selected)assert.equal((await checkText()).text,initial.text);
 const r=await title.boundingBox();
 await scroll(Math.round(r.y+r.height/2-mid));
 const rect=await title.boundingBox(),point={x:rect.x+rect.width/2,y:rect.y+rect.height/2};
 assert.ok(Math.abs(point.y-mid)<1&&await title.evaluate((n,p)=>n.contains(document.elementFromPoint(p.x,p.y)),point));
 await page.touchscreen.tap(point.x,point.y);
 await last.locator('details:not([open])').waitFor();
 assert.equal(await page.evaluate(()=>scrollY),bg);
 assert.equal(await picker.locator('.md-add[aria-pressed=true]').count(),0);
 await shot('done');
}
const spanning=[];
for(const method of ['drag-next','drag-prev','shift-next','shift-prev','shift-narrow','drag-clear','drag-search',
 'drag-late-next','shift-late-prev','shift-late-sort','drag-late-switch']){
 const first=method.startsWith('shift')?2024:2025,action='range-span-'+method;
 spanning.push([1280,820,{},'source-return-text-'+first+'-'+action,{origin:'text',first,action}]);
}

async function spanCards({picker,row,shot,release,resumed,action}){
 const page=picker.page(),pane=picker.locator('.md-body'),mouse=page.mouse;
 const last=picker.locator('.md-card').filter({has:page.getByRole('button',{name:'经济管理试验班（含数字化管理方向）',exact:true})});
 await openSource(last.locator('.md-proof summary'));
 await openSource(row.locator('.md-proof summary'));
 const start=row.locator('.md-proof details p').nth(2),end=last.locator('.rec-subject-original');
 const frame=await pane.boundingBox();
 // Center both endpoints. A drag within a few pixels of either edge
 // invokes Chromium's native autoscroll before the real mouseup.
 const scrolled=await start.evaluate((n,end)=>{
  function center(p,text,index){
   const node=p.firstChild,i=node.textContent.indexOf(text);
   if(i<0)throw Error('missing selection endpoint '+text);
   const word=new Range();
   word.setStart(node,i+index);word.setEnd(node,i+index+1);
   const r=word.getBoundingClientRect();
   return r.top+r.height/2;
  }
  const panel=n.closest('.md-body'),frame=panel.getBoundingClientRect();
  const middle=(center(n,'00700',2)+center(end,'物理',0))/2;
  panel.scrollBy({top:middle-frame.top-frame.height/2,behavior:'instant'});
  return panel.scrollTop;
 },await end.elementHandle());
 const left=await letter(start,'00700',2),right=await letter(end,'物理');
 const backwards=action.endsWith('prev'),[a,z]=backwards?[right,left]:[left,right];
 if(action.includes('-shift-')){
  await mouse.click(a.x,a.y);
  await page.keyboard.down('Shift');
  try{await mouse.click(z.x,z.y)}finally{await page.keyboard.up('Shift')}
 }else{
  await mouse.move(a.x,a.y);await mouse.down();
  await mouse.move(a.x+(backwards?-11:11),a.y,{steps:3});
  await mouse.move(z.x,z.y,{steps:10});
  await mouse.up();
 }
 assert.equal(await pane.evaluate(n=>n.scrollTop),scrolled,'拖选不得触发浏览器边缘自动滚动');
 const selected=await pane.evaluateHandle(n=>{
  const s=getSelection();
  return {a:s.anchorNode,z:s.focusNode,x:s.anchorOffset,y:s.focusOffset,
    anchor:s.anchorNode?.parentElement.closest('.md-card'),focus:s.focusNode?.parentElement.closest('.md-card'),
    text:s.toString(),panel:n,active:document.activeElement};
 });
 try{
  assert.ok(await start.evaluate((p,s)=>p.contains(s.a),selected)===!backwards);
  assert.ok(await end.evaluate((p,s)=>p.contains(s.a),selected)===backwards);
  assert.ok(await end.evaluate((p,s)=>p.contains(s.z),selected)===!backwards);
  assert.ok(await start.evaluate((p,s)=>p.contains(s.z),selected)===backwards);
  assert.ok(await selected.evaluate(s=>s.anchor!==s.focus&&s.text.length>200));
  await shot('selected');
  await mouse.move(frame.x+frame.width-5,frame.y+frame.height/2);
  const late=action.includes('-late-');
  const leave=async()=>{
   await mouse.wheel(0,-9000);
   await page.waitForFunction(s=>s.panel.scrollTop===0,selected);
  };
  if(!late)await leave();
  const stable=()=>selected.evaluate(s=>{
   const selection=getSelection();
   const r=selection.isCollapsed?null:selection.getRangeAt(0);
   const cards=[...s.panel.querySelectorAll('.md-card')];
   return {same:selection.anchorNode===s.a&&selection.focusNode===s.z&&
     selection.anchorOffset===s.x&&selection.focusOffset===s.y,
    focus:document.activeElement===s.active,
    rows:cards.map((el,i)=>r?.intersectsNode(el)?i:-1).filter(i=>i>=0),
    below:!!r&&r.getBoundingClientRect().top>s.panel.getBoundingClientRect().bottom,
    y:s.panel.scrollTop};
  });
  const expected={same:true,focus:true,rows:[7,8],below:true,y:0};
  const top=()=>selected.evaluate(()=>getSelection().getRangeAt(0).getBoundingClientRect().top);
  const prior=await top();
  if(late)assert.ok(prior>frame.y&&prior<frame.y+frame.height);
  else assert.deepEqual(await stable(),expected);
  await release(picker,async year=>{
   const state=await stable();
   if(late){
    assert.ok(Math.abs(await top()-prior)<1,year+' first visible character');
    const {y,...selection}=state;
    assert.ok(y>0,'still reading the selected majors');
    assert.deepEqual(selection,{same:true,focus:true,rows:[7,8],below:false});
   }else assert.deepEqual(state,expected,year+' preserve both ends and keep the selected majors adjacent');
   assert.equal(await pane.locator('details[open]').count(),2);
  });
  if(late){
   await leave();
   assert.deepEqual(await stable(),expected,'do not move the selected cards after scroll');
  }
  await shot('loaded');
  assert.match(await picker.locator('.md-history').innerText(),/结束当前操作后更新排序/);
  if(action.endsWith('narrow')){
   // Isolate a selectionchange without the implicit scroll of a navigation key.
   await selected.evaluate(s=>getSelection().setBaseAndExtent(s.a,s.x,s.a,s.x+1));
  }else if(action.endsWith('clear')){
   // No click or focus change will nudge a stranded reorder in this case.
   await selected.evaluate(()=>getSelection().removeAllRanges());
   assert.equal(await page.evaluate(()=>getSelection().rangeCount),0);
  }else if(action.endsWith('sort')){
   const sort=picker.getByRole('combobox',{name:'排序',exact:true});
   await sort.selectOption('最低位次');
   assert.doesNotMatch(await picker.locator('.md-history').innerText(),/结束当前操作后更新排序/);
   assert.equal((await picker.locator('.md-name').first().innerText()).trim(),'工科试验班（徐特立英才班）');
   await sort.selectOption('录取概率');
  }else if(action.endsWith('switch')){
   const tab=code=>picker.locator('[role=tab][data-group="'+code+'"]');
   await tab(103).click();
   assert.equal(await row.count(),0);
   assert.equal(await picker.locator('.md-card').count(),2);
   assert.doesNotMatch(await picker.locator('.md-history').innerText(),/结束当前操作后更新排序/);
   await tab(104).click();
  }else if(action.endsWith('search')){
   const field=picker.getByRole('searchbox');
   await field.fill('工业设计');
   assert.equal(await picker.locator('.md-card').count(),1);
   assert.equal(await row.count(),0);
   await field.fill('');
  }else{
   await pane.locator('.md-figures').first().click();
   assert.ok(await page.evaluate(()=>getSelection().isCollapsed));
  }
  await resumed(picker,row);
  assert.equal(await pane.evaluate(n=>n.scrollTop),0);
  assert.equal(await last.evaluate(n=>[...n.parentElement.children].indexOf(n)),3);
  if(action.endsWith('narrow'))assert.ok(await selected.evaluate(s=>
   getSelection().anchorNode===s.a&&getSelection().anchorOffset===s.x&&getSelection().toString().length===1));
  await shot('done');
 }finally{await selected.dispose()}
}
module.exports={cases:[...cases,...footerCases,...spanning],test,atFooter,swipeToEnd,spanCards,openSource};
