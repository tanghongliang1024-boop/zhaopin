'use strict';
// Independent anchors: the supplied 213/319 cards, the provincial rank table,
// and the college results cited in docs/testing/score-metrics-430.md.
const assert=require('node:assert/strict');
const button=(box,name)=>box.getByRole('button',{name,exact:true});
const row=(box,level,year)=>box.locator('.rec-year[data-level="'+level+'"][data-year="'+year+'"]');
const tip=p=>p.getByRole('tooltip');
const compact=t=>t.replace(/\s/g,'');
const frame=page=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
async function point(target){
 await target.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
 await frame(target.page());
 const r=await target.evaluate(el=>{
  const {left,top,width,height}=el.getBoundingClientRect(),x=left+width/2,y=top+height/2;
  const css=getComputedStyle(el,'::after');
  return {x,y,width,height,reachable:el.contains(document.elementFromPoint(x,y)),mark:css.content,
    shown:css.display!=='none'&&css.visibility==='visible'&&Number(css.opacity)>0,overflow:el.scrollWidth>el.clientWidth+1};
 });
 assert.ok(r.reachable&&r.shown&&!r.overflow&&r.width>=46&&r.height>=23.9&&r.mark==='"?"',JSON.stringify(r));
 return r;
}
async function controls(where,expect){
 await where.waitFor();
 const entry=where.locator('button');
 assert.equal(await entry.count(),2,'最低分和等效分分别可查看说明');
 const labels=await entry.evaluateAll(els=>els.map(b=>[b.textContent,b.type,b.getAttribute('aria-label')]));
 assert.deepEqual(labels.map(r=>r.slice(0,2)),[['最低分','button'],['等效分','button']]);
 const year=await where.getAttribute('data-year');
 for(const [label,,text]of labels)assert.ok(text?.includes(year)&&text.includes(label)&&text.includes('说明'),text);
 const data=await where.evaluate(row=>{
  const fields=[...row.querySelectorAll(':scope > span')];
  return fields.map(cell=>{
   const number=cell.querySelector('b'),box=cell.getBoundingClientRect(),r=number.getBoundingClientRect();
   const style=getComputedStyle(number,'::after');
   return {value:number.innerText.replace(/\s/g,''),dir:number.dataset.direction||'',
    arrow:style.content!=='none'&&style.display!=='none'&&style.visibility!=='hidden'&&parseFloat(style.width)>=8&&parseFloat(style.height)>=8&&Number(style.opacity)>0,
    fits:cell.scrollWidth<=cell.clientWidth+1&&r.left>=box.left-.5&&r.right<=box.right+.5&&box.left>=0&&box.right<=innerWidth+.5};
  });
 });
 assert.equal(data.length,6);
 assert.ok(data.every(x=>x.fits),JSON.stringify(data));
 assert.deepEqual(data.slice(1).map(x=>x.value),expect);
 for(const i of [3,5]){
  const d=/^(高|靠前)/.test(expect[i-1])?'up':/^(低|靠后)/.test(expect[i-1])?'down':'';
  assert.equal(data[i].dir,d);
  assert.equal(data[i].arrow,Boolean(d));
 }
 return [entry.first(),entry.last()];
}
async function visible(target,words){
 const p=target.page();
 assert.equal(await target.getAttribute('aria-expanded'),'true');
 const box=tip(p);
 assert.equal(await box.count(),1);
 assert.equal(await box.getAttribute('id'),await target.getAttribute('aria-describedby'));
 assert.ok(await box.isVisible());
 const t=compact(await box.innerText());
 for(const word of words)assert.ok(t.includes(word),word+' in '+t);
 const reading=await target.evaluate(e=>{
   const d=document.getElementById(e.getAttribute('aria-describedby')),r=d.getBoundingClientRect(),b=e.getBoundingClientRect();
   return {fits:r.left>=0&&r.top>=0&&r.right<=innerWidth+.5&&r.bottom<=innerHeight+.5&&r.height>22&&
    d.scrollWidth<=d.clientWidth+1&&d.scrollHeight<=d.clientHeight+1,
    apart:r.bottom<=b.top+.5||r.top>=b.bottom-.5,
    hit:d.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)),
    button:e.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2)),
    opaque:Number(getComputedStyle(d).opacity)===1};
 });
 assert.ok(Object.values(reading).every(Boolean),JSON.stringify(reading));
 return t;
}
async function closed(el){
 const p=el.page();
 await frame(p);
 assert.equal(await tip(p).count(),0);
 assert.equal(await el.getAttribute('aria-expanded'),'false');
 assert.equal(await el.getAttribute('aria-describedby'),null);
}
const whu=['606分','16047名','靠前2829名','606分','高6分'];
const law=['647分','2614名','靠前16262名','653分','高53分'];
const empty=['—','—','—','—','—'];
async function group({visit,find,q},patch){
 await visit(patch);await q('武汉大学 213');
 return find('武汉大学','213');
}
async function major({visit,mode,field,host,find}){
 await visit();await mode('专业');await field.fill('法学');await button(host,'显示更多').click();
 const c=find('武汉大学','107').filter({hasText:'专业计划'});
 assert.equal(await c.getAttribute('data-plan'),'whu-whu-plan-18-2026-da39a3-15');
 return c;
}
const tap=async b=>{
 const {x,y}=await point(b);
 await b.page().touchscreen.tap(x,y);
};
async function query319({page,visit}){
 await visit();await button(page,'投档线查询').click();
 const dialog=page.getByRole('dialog',{name:'投档线查询'});
 await dialog.getByLabel('院校名称或代号').fill('中南大学');
 const box=dialog.locator('li').filter({hasText:'第319组'});
 const controls=[];
 for(const year of [2026,2025,2024]){
  const b=row(box,'group',year).getByRole('button',{name:/等效分说明/});
  await b.waitFor();
  controls.push(b);
 }
 return {dialog,controls};
}
async function pos(b){
 return b.evaluate(e=>{
  const {left,top,width,height}=e.getBoundingClientRect(),x=left+width/2,y=top+height/2;
  return {x,y,hit:e.contains(document.elementFromPoint(x,y))};
 });
}
async function direct(p,trigger,expected){
 assert.ok(expected.hit);
 assert.deepEqual(await pos(trigger),expected);
 await p.touchscreen.tap(expected.x,expected.y);
}
async function moveDialog(c,kind){
 const {page,shot}=c;
 if(page.viewportSize().width===1280)await page.setViewportSize({width:1280,height:480});
 const {dialog,controls:items}=await query319(c);
 const eq=items[1];
 await tap(eq);await visible(eq,['2025年','611分']);
 const spot=await pos(tip(page)),snap=()=>dialog.evaluate(el=>[el.scrollTop,scrollY,document.querySelectorAll('dialog[open]').length]);
 const initial=await snap();
 assert.ok(spot.hit);
 const received=await tip(page).evaluateHandle((e,kind)=>{
  const trace=[];
  if(kind==='native'){
   // With passive observers Chrome can scroll before firing wheel, so
   // observe the original pointer target and the event's actual coordinates.
   e.addEventListener('pointermove',ev=>trace.push([ev.type,ev.isTrusted,ev.clientX,ev.clientY]),{once:true});
   e.ownerDocument.addEventListener('wheel',ev=>trace.push([ev.type,ev.isTrusted,ev.clientX,ev.clientY,
     ev.deltaX,ev.deltaY,e.closest('dialog').contains(ev.target)]),{capture:true,once:true,passive:true});
  }else{
   e.addEventListener(kind==='touch'?'touchstart':'wheel',ev=>trace.push([ev.type,ev.isTrusted]),
    {once:true,passive:kind==='touch'});
  }
  return trace;
 },kind);
 try{
  if(kind==='touch'){
   const ctl=await page.context().newCDPSession(page);
   const touch=(type,dy)=>ctl.send('Input.dispatchTouchEvent',{type,touchPoints:dy===null?[]:[{x:spot.x,y:spot.y-dy}]});
   try{
    await touch('touchStart',0);
    for(let n=1;n<=12;n++)await touch('touchMove',72*(1-(1-n/12)**2));
    await touch('touchEnd',null);
   }finally{await ctl.detach()}
  }else{
   await page.mouse.move(spot.x,spot.y);
   assert.ok(await tip(page).evaluate((e,p)=>e.contains(document.elementFromPoint(p.x,p.y)),spot));
   await page.mouse.wheel(2,34);
  }
  await page.waitForFunction(([el,y,bg])=>el.scrollTop!==y||scrollY!==bg,[await dialog.elementHandle(),...initial.slice(0,2)]);
  await frame(page);const after=await snap();
  if(kind==='native'){
   await page.waitForFunction(t=>t.length===2,received);
   const [pointer,wheel]=await received.jsonValue();
   assert.deepEqual(pointer.slice(0,2),['pointermove',true]);
   assert.deepEqual(wheel.slice(0,2),['wheel',true]);
   assert.deepEqual(wheel.slice(4),[2,34,true]);
   for(const t of [pointer,wheel])assert.ok(Math.abs(t[2]-spot.x)<1&&Math.abs(t[3]-spot.y)<1);
  }else assert.deepEqual(await received.jsonValue(),[[kind==='touch'?'touchstart':'wheel',true]]);
  if(kind!=='touch')assert.equal(after[0],initial[0]+34);
  await shot('after');
  assert.ok(after[0]>initial[0]&&after[1]===initial[1]&&after[2]===1,JSON.stringify({kind,initial,after}));
  assert.ok(await dialog.isVisible());
 }finally{await received.dispose()}
}
async function verifyNearby(c,kind){
 const {page,shot}=c;
 const w=page.viewportSize().width;
 if(kind==='popup'&&w===1280)await page.setViewportSize({width:568,height:320});
 if(w===320)await page.setViewportSize({width:w,height:568});
 let target;
 if(kind==='popup')target=(await query319(c)).controls[1];
 else{
  const card=await major(c);
  await row(card,'major',2025).waitFor();await row(card,'major',2024).waitFor();
  target=row(card,'major',kind==='top'?2026:2024).locator('button').last();
 }
 const aim=async()=>target.evaluate(el=>Array.from((el.closest('dialog')||document)
  .querySelectorAll('button:not(:disabled),summary,a[href],select,input')).flatMap(e=>{
   const b=e.getBoundingClientRect(),x=b.left+b.width/2,y=b.top+b.height/2;
   return b.width&&b.height&&e.contains(document.elementFromPoint(x,y))?[[e.getAttribute('aria-label')||e.innerText.slice(0,20),x,y]]:[];
 }));
 const height=page.viewportSize().height;
 const offsets=kind==='popup'?[null]:[null,96,Math.round(height*.35),Math.round(height*.58),Math.round(height*.75)];
 for(const [i,y]of offsets.entries()){
  await target.evaluate((e,y)=>{
   if(y===null)e.scrollIntoView({block:'center',behavior:'instant'});
   else scrollBy({top:e.getBoundingClientRect().top-y,behavior:'instant'});
  },y);
  await frame(page);
  const at=await pos(target);assert.ok(at.hit,JSON.stringify({i,at}));
  const available=await aim();assert.ok(available.length>=2);
  await direct(page,target,at);await frame(page);
  const note=tip(page);
  assert.equal(await note.getAttribute('id'),await target.getAttribute('aria-describedby'));
  const r=await note.boundingBox();
  assert.ok(r.width>=160&&r.height>=37&&(await pos(note)).hit);
  await shot('near-'+i);
  assert.deepEqual(await aim(),available,'相邻入口、其他年份和固定导航仍可使用 '+kind+' '+y);
  await page.keyboard.press('Escape');await closed(target);
 }
}
// Measure the browser's *actual* scroll limit on an identical offscreen
// copy. Rounded scrollHeight - clientHeight can be off by one CSS pixel.
async function scrollLimit(note){
 return note.evaluate(e=>{
  const r=e.getBoundingClientRect(),probe=e.cloneNode(true);
  for(const attr of ['id','popover','role'])probe.removeAttribute(attr);
  Object.assign(probe.style,{visibility:'hidden',position:'fixed',left:'-1500px',top:'-1500px',
   width:r.width+'px',height:r.height+'px',maxHeight:'none'});
  e.parentNode.append(probe);
  try{
   probe.scrollTop=probe.scrollHeight;
   const limit=probe.scrollTop;
   if(probe.clientHeight!==e.clientHeight||probe.scrollHeight!==e.scrollHeight||
      Math.abs(limit-(e.scrollHeight-e.clientHeight))>1)throw new Error('说明滚动范围测量有误');
   return limit;
  }finally{probe.remove()}
 });
}
async function shortSwitch(c,low){
 const {page,shot}=c;
 const base=page.viewportSize().width;
 const [width,height,count]=(low?{1280:[568,255,6],375:[375,260,5],320:[400,299,5]}:
  {1280:[640,320,6],375:[375,320,6],320:[320,255,3]})[base];
 await page.setViewportSize({width,height});
 const {dialog,controls:items}=await query319(c);
 await point(items[1]);
 const section=items[1].locator('xpath=ancestor::li[1]');
 const fields=[2026,2025,2024].flatMap(year=>{
  const area=row(section,'group',year);
  return [area.locator('button').first(),area.locator('button').last()];
 });
 const anchors=async()=>Promise.all(fields.map(pos));
 const origin=await anchors();
 const initial=await dialog.evaluate(e=>[e.scrollTop,scrollY]);
 const order=[3,2,4,5,1,0].filter(i=>origin[i].hit);
 assert.equal(order.length,count,JSON.stringify({width,height,origin}));
 assert.deepEqual(order.slice(0,3),[3,2,4]);
 const scores=['610分','610分','605分','611分','605分','614分'];
 for(const i of [...order,3]){
  const el=fields[i],name=(2026-Math.floor(i/2))+'年专业组投档'+(i%2?'等效分':'最低分');
  await direct(page,el,origin[i]);await frame(page);
  const note=tip(page);
  assert.equal(await note.count(),1,width+'×'+height+' '+name);
  assert.equal(await el.getAttribute('aria-describedby'),await note.getAttribute('id'));
  assert.equal(await el.getAttribute('aria-expanded'),'true');
  const value=compact(await note.innerText());
  assert.ok(value.includes(name)&&value.includes(scores[i]),value);
  const status=await note.evaluate(e=>{
   const r=e.getBoundingClientRect(),d=e.closest('dialog').getBoundingClientRect();
   return {inside:r.left>=d.left&&r.top>=d.top&&r.right<=d.right+.5&&r.bottom<=d.bottom+.5,
    fits:e.scrollWidth<=e.clientWidth+1,height:r.height,max:e.scrollHeight-e.clientHeight};
  });
  const at=await pos(note);
  assert.ok(at.hit&&status.inside&&status.fits&&status.height>=36,JSON.stringify(status));
  if(i===2||i===4)await shot('tap-'+i);
  const limit=await scrollLimit(note);
  if(limit>0){
   await page.mouse.move(at.x,at.y);await page.mouse.wheel(0,limit);
   await page.waitForFunction(([e,limit])=>e.scrollTop===limit,[await note.elementHandle(),limit]);
   await frame(page);
   assert.ok(await note.evaluate(e=>{
    const last=e.lastChild,r=document.createRange();r.setStart(last,last.length-1);r.setEnd(last,last.length);
    const line=r.getBoundingClientRect(),b=e.getBoundingClientRect();
    return line.top>=b.top-1&&line.bottom<=b.bottom+1;
   }),'可完整读到最后一行');
  }
  assert.deepEqual(await dialog.evaluate(e=>[e.scrollTop,scrollY]),initial);
  assert.deepEqual(await anchors(),origin);
 }
 await shot('again');
 await page.keyboard.press('Escape');await closed(items[1]);assert.ok(await dialog.isVisible());
}
async function partial(c,top){
 const {page,shot}=c;
 const width=page.viewportSize().width;
 await page.setViewportSize({width:width===1280?568:width,height:203});
 const {dialog,controls:items}=await query319(c);
 const el=top?items[0].locator('xpath=ancestor::*[@data-year][1]').locator('button').first():items[2];
 await el.evaluate((e,top)=>{
  const d=e.closest('dialog'),r=d.getBoundingClientRect(),b=e.getBoundingClientRect();
  d.scrollBy({top:top?b.bottom-r.top-9:b.top-r.bottom+9,behavior:'instant'});
 },top);
 await frame(page);
 const edge=await el.evaluate(e=>{
  const d=e.closest('dialog'),b=e.getBoundingClientRect(),r=d.getBoundingClientRect();
  const a=Math.max(b.top,r.top),z=Math.min(b.bottom,r.bottom),x=b.left+b.width/2,y=(a+z)/2;
  return {x,y,shown:z-a,hit:e.contains(document.elementFromPoint(x,y)),
   above:b.top+b.height/2<r.top,below:b.top+b.height/2>r.bottom,initial:[scrollY,d.scrollTop]};
 });
 assert.ok(edge.hit&&edge.shown>=8&&edge.shown<=10&&(top?edge.above:edge.below),JSON.stringify(edge));
 const events=await el.evaluateHandle(e=>{
  const received=[];
  for(const type of ['pointerdown','pointerup','click']){
   e.addEventListener(type,ev=>received.push([type,ev.isTrusted,e.contains(ev.target)]),{once:true});
  }
  return received;
 });
 await page.touchscreen.tap(edge.x,edge.y);await frame(page);
 assert.deepEqual(await events.jsonValue(),['pointerdown','pointerup','click'].map(type=>[type,true,true]));
 await events.dispose();
 const note=tip(page);
 assert.equal(await note.count(),1,top?'上沿最低分':'下沿等效分');
 const words=compact(await note.innerText());
 for(const s of (top?['2026年','最低分','610分','14355名']:['2024年','等效分','614分','12426名']))assert.ok(words.includes(s),words);
 assert.equal(await note.getAttribute('id'),await el.getAttribute('aria-describedby'));
 const b=await note.boundingBox(),r=await dialog.boundingBox();
 assert.ok((await pos(note)).hit&&b.y>=r.y-.5&&b.y+b.height<=r.y+r.height+.5);
 assert.deepEqual(await dialog.evaluate(e=>[scrollY,e.scrollTop]),edge.initial);
 await shot('partial');
 await dialog.evaluate((e,dy)=>e.scrollBy({top:dy,behavior:'instant'}),top?22:-22);
 await frame(page);
 assert.ok(await el.evaluate((e,top)=>{
  const b=e.getBoundingClientRect(),d=e.closest('dialog').getBoundingClientRect();
  return top?b.bottom<d.top:b.top>d.bottom;
 },top));
 await closed(el);assert.ok(await dialog.isVisible());await shot('off');
}
async function noteEdge(c,drag){
 const {page,shot}=c;
 const width=page.viewportSize().width;
 await page.setViewportSize({width:400,height:299});
 const {dialog,controls:items}=await query319(c);
 const current=items[1],other=items[2].locator('xpath=ancestor::*[@data-year][1]').locator('button').first();
 await point(current);const dest=await pos(other);
 await direct(page,current,await pos(current));await frame(page);
 const note=tip(page);
 assert.equal(await note.count(),1);
 const value=compact(await note.innerText());
 assert.ok(value.includes('2025年专业组投档等效分')&&value.includes('611分'),value);
 const b=await note.boundingBox(),x=b.x+b.width*.45,y=b.y+b.height-(width===320?4:width===375?6:8);
 const state=await note.evaluate((e,[x,y])=>{
  const d=e.closest('dialog');
  return {hit:e.contains(document.elementFromPoint(x,y)),y:scrollY,inner:d.scrollTop,limit:e.scrollHeight-e.clientHeight};
 },[x,y]);
 assert.ok(state.hit&&state.limit>0&&dest.hit,JSON.stringify({b,state,dest}));
 await shot('before');
 const delivered=await note.evaluateHandle(e=>{
  const result=[];
  for(const k of ['pointerdown','touchstart','click']){
   document.addEventListener(k,ev=>result.push([k,ev.isTrusted,e.contains(ev.target)]),{capture:true,passive:true,once:true});
  }
  return result;
 });
 if(drag){
  const cdp=await page.context().newCDPSession(page);
  const input=(type,dy)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:dy===null?[]:[{x,y:y-dy}]});
  try{
   await input('touchStart',0);
   for(let n=1;n<=16;n++){
    await input('touchMove',(state.limit+25)*(1-(1-n/16)**2));await frame(page);
   }
   await input('touchEnd',null);
  }finally{await cdp.detach()}
 }else await page.touchscreen.tap(x,y);
 await frame(page);
 const events=await delivered.jsonValue();await delivered.dispose();
 await shot('read');
 assert.deepEqual(events,(drag?['pointerdown','touchstart']:['pointerdown','touchstart','click']).map(k=>[k,true,true]),'触摸位于说明内部');
 assert.equal(await note.count(),1);
 assert.equal(compact(await note.innerText()),value);
 if(drag){
  assert.ok(await note.evaluate(e=>{
   const r=document.createRange(),s=e.lastChild;r.setStart(s,s.length-2);r.setEnd(s,s.length);
   const v=r.getBoundingClientRect(),box=e.getBoundingClientRect();
   return e.scrollTop>0&&v.bottom<=box.bottom+.5&&v.top>=box.top-.5;
  }),'上划后读到分数差的最后一行');
 }
 assert.deepEqual(await dialog.evaluate(e=>[scrollY,e.scrollTop]),[state.y,state.inner]);
 await direct(page,other,dest);await frame(page);
 assert.equal(await note.count(),1);
 assert.ok(compact(await note.innerText()).includes('2024年专业组投档最低分'));
 assert.equal(await other.getAttribute('aria-describedby'),await note.getAttribute('id'));
 await shot('switched');
}
async function insideDialog(c,selection){
 const {page,shot}=c;
 const {dialog,controls:items}=await query319(c),eq=items[1];
 const p=await point(eq);
 if(selection)await page.mouse.click(p.x,p.y);
 else await page.touchscreen.tap(p.x,p.y);
 await visible(eq,['2025年','611分']);
 const note=tip(page),scroll=await dialog.evaluate(e=>[scrollY,e.scrollTop]);
 const title=note.locator('strong');
 const r=await title.evaluate(el=>{
  const range=document.createRange();range.selectNodeContents(el);
  const b=range.getBoundingClientRect();
  return {left:b.left+1,right:b.right-1,y:b.top+b.height/2};
 });
 const start=await note.evaluateHandle(e=>{
  const seen=[];
  for(const key of ['pointerdown','pointerup']){
   document.addEventListener(key,v=>seen.push([key,v.isTrusted,e.contains(v.target)]),{once:true,capture:true});
  }
  return seen;
 });
 if(selection){
  await page.mouse.move(r.left,r.y);await page.mouse.down();
  await page.mouse.move(r.right,r.y,{steps:14});await page.mouse.up();
 }else await page.touchscreen.tap((r.left+r.right)/2,r.y);
 await frame(page);
 assert.deepEqual(await start.jsonValue(),[['pointerdown',true,true],['pointerup',true,true]]);
 await start.dispose();
 assert.equal(await note.count(),1);
 if(selection)assert.match(compact(await page.evaluate(()=>getSelection().toString())),/专业组投档等效分/);
 await visible(eq,['2025年','611分']);
 assert.deepEqual(await dialog.evaluate(e=>[scrollY,e.scrollTop]),scroll);
 await shot('inside');await page.keyboard.press('Escape');await closed(eq);
 assert.ok(await dialog.isVisible());
 await page.keyboard.press('Escape');assert.ok(await dialog.isHidden());
}
async function nearBar(c,top,again){
 const {page,shot}=c;
 const w=page.viewportSize().width;
 if(w===1280)await page.setViewportSize({width:568,height:320});
 if(w===320)await page.setViewportSize({width:320,height:568});
 const card=await group(c);
 const [m,e]=await controls(row(card,'group',2026),whu);
 const target=top?m:e;
 const centered=await point(target);
 if(again){
  await page.touchscreen.tap(centered.x,centered.y);await frame(page);
  assert.equal(await tip(page).count(),1);
  await page.keyboard.press('Escape');await closed(target);
 }
 const bounding=await page.locator(top?'.vs-nav':'.gj-bottom-nav').boundingBox();
 const boundary=top?bounding.y+bounding.height:bounding.y;
 await target.evaluate((el,[edge,above])=>{
  const b=el.getBoundingClientRect();
  scrollBy({top:above?b.bottom-edge-9:b.top-edge+9,behavior:'instant'});
 },[boundary,top]);
 await frame(page);
 const at=async()=>target.evaluate((el,[edge,above])=>{
  const b=el.getBoundingClientRect(),l=above?edge:b.top,r=above?b.bottom:edge;
  const x=b.left+b.width/2,y=(l+r)/2;
  const nav=document.elementFromPoint(x,b.top+b.height/2)?.closest(above?'.vs-nav':'.gj-bottom-nav');
  return {hit:el.contains(document.elementFromPoint(x,y)),onBar:!!nav,exposed:r-l,x,y,scroll:scrollY};
 },[boundary,top]);
 const start=await at();
 assert.ok(start.onBar&&start.hit&&start.exposed>=8&&start.exposed<=10,JSON.stringify(start));
 const log=await target.evaluateHandle(el=>{
  const a=[];
  for(const k of ['pointerdown','pointerup','click'])el.addEventListener(k,v=>a.push([k,v.isTrusted,v.pointerType,el.contains(v.target)]),{once:true});
  return a;
 });
 await page.touchscreen.tap(start.x,start.y);await frame(page);
 assert.deepEqual(await log.jsonValue(),['pointerdown','pointerup','click'].map(k=>[k,true,'touch',true]));
 await log.dispose();
 const note=tip(page);
 assert.equal(await note.count(),1,top?'上方导航':'下方导航');
 const value=compact(await note.innerText());
 assert.ok(value.includes(top?'2026年专业组投档最低分':'2026年专业组投档等效分')&&value.includes('606分'),value);
 assert.ok((await pos(note)).hit);
 assert.equal(await note.getAttribute('id'),await target.getAttribute('aria-describedby'));
 await shot('read');
 assert.deepEqual(await at(),start,'触摸不改变已滚动到的阅读位置');
 await page.mouse.move(page.viewportSize().width-5,page.viewportSize().height/2);
 await page.mouse.wheel(0,top?28:-28);
 await page.waitForFunction(s=>scrollY!==s,start.scroll);await frame(page);
 assert.ok((await at()).exposed<=0);
 await closed(target);await shot('away');
}
const movement={
 async explainAddGuard(c){
  const {page,shot,picker}=c,w=page.viewportSize().width;
  if(w===320)await page.setViewportSize({width:w,height:568});
  if(w===1280)await page.setViewportSize({width:390,height:844});
  const card=await major(c),late=row(card,'major',2024);
  await row(card,'major',2025).waitFor();await late.waitFor();
  const eq=late.locator('button').last(),add=button(card,'加入志愿表');
  await eq.evaluate(el=>scrollBy({top:el.getBoundingClientRect().top-96,behavior:'instant'}));await frame(page);
  const start=await pos(add);
  assert.ok(start.hit);
  await direct(page,eq,await pos(eq));await frame(page);
  const box=tip(page);
  const value=compact(await box.innerText());
  assert.ok(value.includes('2024年专业录取等效分')&&value.includes('658分'),value);
  const b=await box.boundingBox(),r=await add.boundingBox();
  assert.ok(Math.abs(b.y-(r.y+r.height))<1,JSON.stringify([b,r]));
  const events=await box.evaluateHandle(e=>{
   const trace=[];
   for(const k of ['pointerdown','click'])document.addEventListener(k,v=>{
    trace.push([k,v.isTrusted,e.contains(v.target),!!v.target.closest('.rf-add')]);
   },{capture:true,passive:true});
   return trace;
  });
  for(const edge of [6,12]){
   const x=start.x,y=b.y+edge;
   assert.ok(await box.evaluate((e,[x,y])=>e.contains(document.elementFromPoint(x,y)),[x,y]));
   await page.touchscreen.tap(x,y);await frame(page);
   assert.equal(await page.locator('dialog[open]').count(),0,'轻触说明不能打开加入志愿表');
   assert.equal(compact(await box.innerText()),value);
   assert.deepEqual(await pos(add),start);
  }
  await shot('safe');
  await direct(page,add,start);await picker.waitFor();
  assert.equal(await tip(page).count(),0);
  const chosen=picker.locator('.md-card').filter({has:button(page,'专业1')});
  assert.equal(await picker.locator('.md-add[aria-pressed=true]').count(),1);
  assert.equal(await chosen.locator('.md-name').innerText(),'法学');
  assert.deepEqual(await events.jsonValue(),[true,true,false].flatMap(inside=>['pointerdown','click'].map(k=>[k,true,inside,!inside])));
  await events.dispose();await shot('chosen');
 },
 explainNavTop:c=>nearBar(c,true,false),
 explainNavBottom:c=>nearBar(c,false,false),
 explainNavTopAgain:c=>nearBar(c,true,true),
 explainNavBottomAgain:c=>nearBar(c,false,true),
 explainPopupInside:c=>insideDialog(c,false),
 explainPopupSelect:c=>insideDialog(c,true),
 explainEdgeSwipe:c=>noteEdge(c,true),
 explainEdgeTap:c=>noteEdge(c,false),
 explainPartialTop:c=>partial(c,true),
 explainPartialBottom:c=>partial(c,false),
 explainLowSwitch:c=>shortSwitch(c,true),
 explainShortSwitch:c=>shortSwitch(c,false),
 explainNearPopup:c=>verifyNearby(c,'popup'),
 explainNearTop:c=>verifyNearby(c,'top'),
 explainNearActions:c=>verifyNearby(c,'actions'),
 explainTouchScroll:c=>moveDialog(c,'touch'),
 explainDiagonal:c=>moveDialog(c,'diagonal'),
 explainNativeDiagonal:c=>moveDialog(c,'native'),
 async explainShortAction(c){
  const {page,picker,shot}=c;
  const width=page.viewportSize().width;
  await page.setViewportSize({width,height:320});
  const box=await group(c),[min,eq]=await controls(row(box,'group',2026),whu);
  await min.evaluate(e=>scrollBy({top:e.getBoundingClientRect().top-58,behavior:'instant'}));
  await frame(page);
  const cta=button(box,'可填专业(1)');
  const [a,b,d]=await Promise.all([eq,cta,min].map(pos));
  assert.ok(a.hit&&b.hit&&d.hit,JSON.stringify({a,b,d}));
  await direct(page,eq,a);
  await visible(eq,['2026年','16047名','606分','高6分']);
  await shot('ready');
  assert.deepEqual(await pos(min),d);
  await direct(page,cta,b);
  await picker.waitFor();
  assert.match(await picker.locator('.md-card').innerText(),/药学/);
  assert.equal(await tip(page).count(),0);
  await shot('picked');
 },
 async explainSpecialKeys(c){
  const {page,shot}=c,{dialog}=await query319(c);
  const box=dialog.locator('li').filter({hasText:'第319组'});
  const reveal=button(box,'查看计划（5）');
  await reveal.focus();await page.keyboard.press('Enter');
  const psych=box.locator('.rec-special-major').filter({hasText:'精神医学'});
  const [m,e]=await controls(row(psych,'major',2025),['618分','9205名','靠前9671名','624分','高24分']);
  const hasFocus=b=>b.evaluate(el=>el===document.activeElement);
  let reached=false;
  for(let i=0;i<40;i++){
   await page.keyboard.press('Tab');
   if(await hasFocus(m)){reached=true;break}
   if(await hasFocus(reveal))break;
  }
  assert.ok(reached,'投档线查询中展开的专项专业可从键盘查看分数说明');
  await visible(m,['2025年','专业录取','618分','9205名']);
  await page.keyboard.press('Tab');assert.ok(await hasFocus(e));
  await visible(e,['2025年','2026年','624分','高24分']);
  await shot('special');
  await page.keyboard.press('Escape');await closed(e);assert.ok(await dialog.isVisible());
  await page.keyboard.press('Escape');await dialog.waitFor({state:'detached'});
 },
 async explainNoteWheel(c){
  const {page,shot}=c;
  if(page.viewportSize().width===1280)await page.setViewportSize({width:1280,height:480});
  const {dialog,controls:items}=await query319(c);
  const eq=items[1],at=await point(eq);
  await page.mouse.click(at.x,at.y);await visible(eq,['611分']);
  const spot=await pos(tip(page)),before=await dialog.evaluate(el=>[el.scrollTop,scrollY]);
  assert.ok(spot.hit);
  await page.mouse.move(spot.x,spot.y);
  await page.mouse.wheel(0,34);
  await page.waitForFunction(([dialog,y])=>dialog.scrollTop>y,[await dialog.elementHandle(),before[0]]);
  await frame(page);
  const after=await dialog.evaluate(el=>[el.scrollTop,scrollY]);
  assert.deepEqual(after,[before[0]+34,before[1]],'仅弹窗滚动一次');
  await visible(eq,['611分']);await shot('wheel');
 },
 async explainShort(c){
  const {page,shot}=c;
  const box=await group(c),[m]=await controls(row(box,'group',2026),whu);
  await page.setViewportSize({width:page.viewportSize().width,height:203});
  const at=await point(m);
  await page.mouse.click(at.x,at.y);
  assert.equal(await m.getAttribute('aria-expanded'),'true');
  const note=tip(page);
  const start=await note.evaluate(e=>{
   const r=e.getBoundingClientRect();
   return {top:r.top,bottom:r.bottom,screen:innerHeight,y:scrollY,max:e.scrollHeight-e.clientHeight};
  });
  assert.ok(start.top>=0&&start.bottom<=start.screen&&start.max>0,JSON.stringify(start));
  const p=await pos(note);
  assert.ok(p.hit);
  await page.mouse.move(p.x,p.y);
  await page.mouse.wheel(0,start.max);
  await page.waitForFunction(e=>e.scrollTop===e.scrollHeight-e.clientHeight,await note.elementHandle());
  assert.equal(await page.evaluate(()=>scrollY),start.y,'说明可滚动时不带动页面');
  await shot('short');await page.keyboard.press('Escape');await closed(m);
 },
 async explainSwitch(c){
  const {page,shot}=c,{controls:items}=await query319(c);
  await point(items[1]);
  const a=await Promise.all(items.map(pos));
  assert.ok(a.every(t=>t.hit),JSON.stringify(a));
  for(const [step,[i,word]]of [[1,'611分'],[0,'610分'],[2,'614分'],[1,'611分']].entries()){
   await direct(page,items[i],a[i]);
   await visible(items[i],[(2026-i)+'年',word]);await shot('switch-'+step+'-'+i);
   assert.deepEqual(await Promise.all(items.map(pos)),a,'相邻年份保持可点击');
  }
 },
 async explainPopupScroll(c){
  const {page,shot}=c;
  if(page.viewportSize().width===1280)await page.setViewportSize({width:1280,height:480});
  const {dialog,controls:items}=await query319(c);
  const eq=items[1],at=await point(eq);
  await page.mouse.click(at.x,at.y);await visible(eq,['611分']);
  const viewport=await dialog.boundingBox();
  // The button is still inside the document, but above the dialog's own scroll area.
  await page.mouse.move(viewport.x+viewport.width-12,viewport.y+viewport.height-40);
  await page.mouse.wheel(0,Math.round(at.y-viewport.y+17));
  await page.waitForFunction(el=>el.getBoundingClientRect().bottom<el.closest('dialog').getBoundingClientRect().top+1,await eq.elementHandle());
  const after=await pos(eq);
  assert.ok(!after.hit&&after.y>0&&after.y<viewport.y,JSON.stringify(after));
  await shot('rolled');await closed(eq);assert.ok(await dialog.isVisible());
 },
 async explainPinned(c){
  const box=await group(c),{page,shot}=c;
  const [,eq]=await controls(row(box,'group',2026),whu);
  await tap(eq);await visible(eq,['高6分']);
  const a=await pos(eq);
  await page.evaluate(y=>scrollBy({top:y-22,behavior:'instant'}),a.y);
  await frame(page);
  const b=await pos(eq);
  assert.ok(Math.abs(b.y-22)<1&&!b.hit,JSON.stringify(b));
  await shot('pinned');await closed(eq);
 },
 async explainDrag(c){
  const box=await group(c),{page,shot}=c;
  const [,eq]=await controls(row(box,'group',2026),whu);
  const at=await point(eq);
  await page.mouse.click(at.x,at.y);await visible(eq,['高6分']);
  const a=await tip(page).locator('strong').evaluate(el=>{
   const r=document.createRange();r.selectNodeContents(el);
   const b=r.getBoundingClientRect();
   return {start:b.left+1,end:b.right-1,y:b.top+b.height/2};
  });
  await page.mouse.move(a.start,a.y);await page.mouse.down();
  await page.mouse.move(a.end,a.y,{steps:12});await page.mouse.up();
  assert.match(compact(await page.evaluate(()=>getSelection().toString())),/专业组投档等效分/);
  await visible(eq,['高6分']);await shot('selection');
  await page.keyboard.press('Escape');await closed(eq);
 },
 async explainInside(c){
  const box=await group(c),{page,shot}=c;
  const [m]=await controls(row(box,'group',2026),whu);
  await tap(m);await visible(m,['16047名']);
  const a=await tip(page).boundingBox();
  await page.touchscreen.tap(a.x+a.width/2,a.y+a.height/2);
  await visible(m,['16047名']);await shot('read');
  await page.touchscreen.tap(2,2);await closed(m);
 },
 async explainHoverSwap(c){
  const box=await group(c),{page,shot}=c;
  const [min,eq]=await controls(row(box,'group',2026),whu);
  const a=await point(eq),b=await pos(min);
  assert.ok(b.hit);
  await page.mouse.move(a.x,a.y);await visible(eq,['高6分']);
  await page.mouse.move(b.x,b.y,{steps:22});
  await visible(min,['专业组投档最低分','606分']);
  await shot('swap');await page.mouse.move(2,2);await closed(min);
 }
};

async function delayedHelp(c,action){
 const {page,visit,shot,mode,field,host,find,picker}=c;
 await visit();
 let release,arrived=false;
 const gate=new Promise(resolve=>{release=resolve});
 await page.route('**/province-43-admission-2025-01.json*',async route=>{
  arrived=true;await gate;await route.fallback();
 });
 try{
  await mode('专业');await field.fill('法学');await button(host,'显示更多').click();
  const card=find('武汉大学','107').filter({hasText:'专业计划'});
  const earlier=row(card,'major',2024),later=row(card,'major',2025);
  await earlier.getByText('1958 名',{exact:true}).waitFor();
  const [m,e]=await controls(earlier,['653分','1958名','靠前16918名','658分','高58分']);
  const target={min:m,eq:e,open:m,add:button(card,'加入志愿表'),source:card.locator('details summary'),history:button(card,'历年录取')}[action];
  assert.ok(arrived);assert.equal(await later.count(),0);
  await target.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
  const {width}=page.viewportSize();
  await page.mouse.move(width-15,180);
  const before=await page.evaluate(()=>scrollY);
  await page.mouse.wheel(0,22);
  await page.waitForFunction(y=>Math.abs(scrollY-y-22)<=1,before);
  await frame(page);
  const original=await pos(target);
  assert.ok(original.hit,JSON.stringify(original));
  if(action==='open'){
   await direct(page,target,original);
   await visible(target,['2024年','653分','1958名']);
  }
  await shot('aim');
  release();await controls(later,law);await frame(page);
  await shot('arrived');
  await aimStillMatches(target,original,action);
  const adjacent=card.locator('.rec-major .rec-score-help,.rec-major summary,.rec-major>button');
  const visibleButtons=async()=>adjacent.evaluateAll(buttons=>buttons.flatMap(b=>{
   const r=b.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
   return b.contains(document.elementFromPoint(x,y))?[[b.getAttribute('aria-label')||b.innerText,x,y]]:[];
  }));
  const near=await visibleButtons();
  if(action==='eq'||action==='min'){
   assert.ok(near.some(([name])=>name==='查看计划与来源'));
   assert.ok(near.some(([name])=>name==='历年录取'));
  }
  await page.touchscreen.tap(original.x,original.y);
  if(action==='open')await closed(target);
  if(action==='min')await visible(target,['2024年','653分','1958名']);
  if(action==='eq')await visible(target,['2024年','658分','高58分']);
  if(action==='eq'||action==='min'){
   await shot('explained');
   assert.deepEqual(await visibleButtons(),near,'邻近年份、来源及操作按钮仍可从原位置直接使用');
   const [name,x,y]=near.find(([name])=>name===(action==='min'?'查看计划与来源':'历年录取'));
   await page.touchscreen.tap(x,y);
   if(name==='历年录取')assert.match(await page.getByRole('dialog',{name:'历年录取'}).innerText(),/武汉大学.*法学/);
   else assert.ok(await card.locator('details summary').evaluate(e=>e.parentElement.open));
   assert.equal(await tip(page).count(),0);
  }
  if(action==='add'){
   await picker.waitFor();
   const chosen=picker.locator('.md-card').filter({has:button(page,'专业1')});
   assert.match(await chosen.innerText(),/法学/);
   await button(picker,'保存志愿').tap();await button(card,'已加入').waitFor();
  }else{
   assert.equal(await picker.count(),0);
   if(action==='history')assert.match(await page.getByRole('dialog',{name:'历年录取'}).innerText(),/武汉大学.*法学/);
   if(action==='source')assert.ok(await target.evaluate(el=>el.parentElement.open));
  }
  await shot('used');
 }finally{release()}
}
async function otherHistory(c,key){
 const {page,visit,shot,mode,q,host}=c;
 const [year,query,id]={
   reverse:[2024,'法学','whu-whu-plan-18-2026-da39a3-15'],
   missing:[2025,'药学','whu-whu-plan-18-2026-da39a3-74'],
   note:[2025,'种子科学与工程','univ-4146010589-2026-18-45'],
   conflict:[2024,'计算机科学与技术','hn26-near-guet-0-r8']
 }[key];
 await visit();
 let release,arrived=false;
 const gate=new Promise(resolve=>{release=resolve});
 await page.route('**/province-43-admission-'+year+'-01.json*',async route=>{
   arrived=true;await gate;await route.fallback();
 });
 try{
  await mode('专业');await q(query);
  const card=host.locator('article.rec-card[data-plan="'+id+'"]');
  const next=button(host,'显示更多');
  for(let n=0;n<12&&!await card.count()&&await next.count();n++)await next.click();
  await card.waitFor();assert.match(await card.innerText(),new RegExp(query));
  await page.waitForFunction(([el,word])=>!Array.from(el.querySelectorAll('.rec-fetch')).some(item=>item.textContent.includes(word)),
   [await card.elementHandle(),String(year===2025?2024:2025)]);
  const pending=card.locator('.rec-fetch').filter({hasText:String(year)});
  assert.ok(arrived);assert.equal(await pending.count(),1);
  const target=card.locator('details summary');
  await target.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));
  const at=await pos(target);
  assert.ok(at.hit,JSON.stringify(at));
  const y=await page.evaluate(()=>scrollY);
  await page.mouse.move(8,144);await page.mouse.wheel(0,17);
  await page.waitForFunction(y=>scrollY===y+17,y);
  await frame(page);
  const original=await pos(target);
  assert.ok(original.hit,JSON.stringify(original));
  await shot('aim');
  release();await pending.waitFor({state:'detached'});await frame(page);
  const arrivedRow=row(card,'major',year);
  if(key==='missing')assert.equal(await arrivedRow.count(),0);
  else if(key==='reverse')await controls(arrivedRow,['653分','1958名','靠前16918名','658分','高58分']);
  else if(key==='note')assert.match(await arrivedRow.locator('.rec-comparison').innerText(),/海甸校区.*儋州校区/);
  else await controls(arrivedRow,['591分','—','—','—','—']);
  await shot('arrived');await aimStillMatches(target,original,key);
  await page.touchscreen.tap(original.x,original.y);
  assert.ok(await target.evaluate(e=>e.parentElement.open));
  await shot('read');
 }finally{release()}
}
async function aimStillMatches(target,original,action){
 const after=await pos(target);
 const same=await target.evaluate((el,{x,y})=>el.contains(document.elementFromPoint(x,y)),original);
 assert.ok(same&&after.hit&&Math.abs(original.y-after.y)<=1&&Math.abs(original.x-after.x)<=1,JSON.stringify({action,original,after,same}));
}
const delays={
 explainReverse:c=>otherHistory(c,'reverse'),
 explainMissing:c=>otherHistory(c,'missing'),
 explainNote:c=>otherHistory(c,'note'),
 explainLateConflict:c=>otherHistory(c,'conflict'),
 explainLateMin:c=>delayedHelp(c,'min'),
 explainLateEq:c=>delayedHelp(c,'eq'),
 explainLateOpen:c=>delayedHelp(c,'open'),
 explainLateAdd:c=>delayedHelp(c,'add'),
 explainLateSource:c=>delayedHelp(c,'source'),
 explainLateHistory:c=>delayedHelp(c,'history')
};

async function approachNote(page,target,start){
 const [x,y]=start;
 const box=tip(page);
 const initial=await box.evaluate((t,[x,y])=>{
  const positions=Array.from({length:25},(_,i)=>document.elementFromPoint(x-i,y));
  return {away:!t.contains(positions[0]),inside:t.contains(positions[24]),
   clear:positions.every(n=>n&&!n.closest('button,input,summary,select,a'))};
 },start);
 assert.ok(initial.away&&initial.inside&&initial.clear,JSON.stringify(initial));
 const events=await box.evaluateHandle(t=>{
  const list=[];
  window.addEventListener('pointermove',e=>list.push([e.isTrusted,e.clientX,e.clientY,t.contains(e.target)]),{capture:true});
  return list;
 });
 await page.mouse.move(x-24,y,{steps:24});await frame(page);
 const list=await events.jsonValue();
 const wheel=await target.evaluateHandle(e=>{
  const log=[],t=document.getElementById(e.getAttribute('aria-describedby'));
  window.addEventListener('wheel',ev=>log.push([ev.isTrusted,ev.clientX,ev.clientY,
   Boolean(t?.contains(ev.target)),ev.deltaY]),{capture:true,passive:true,once:true});
  return log;
 });
 await page.mouse.wheel(0,120);
 await page.waitForFunction(a=>a.length>0,wheel);
 assert.deepEqual(await wheel.jsonValue(),[[true,x-24,y,true,120]]);
 await page.waitForFunction(()=>document.querySelector('[role=tooltip]')?.scrollTop>0);
 assert.equal(list.length,24);
 assert.ok(list.every(([trusted,left,top],i)=>trusted&&left===x-i-1&&top===y));
 assert.equal(list[0][3],false);
 assert.ok(list.at(-1)[3],'moving through non-interactive space must not dismiss the focused note');
 assert.ok(await target.evaluate(e=>e===document.activeElement&&e.matches(':focus-visible')));
}
async function pageReading(c,mode){
 const {page,shot}=c,width=page.viewportSize().width;
 const natural=mode==='walk'||mode==='approach',full=mode==='outer';
 if(!full){
  const [w,h]=natural?{1280:[1280,230],375:[400,299],320:[320,280]}[width]:[400,299];
  await page.setViewportSize({width:w,height:h});
 }
 const {controls:items,dialog}=await query319(c);
 const start=mode==='approach'?{1280:[986,63],375:[379,230],320:[299,84]}[width]:
  mode==='center'&&width===1280?[379,143]:null;
 if(start)await page.mouse.move(...start);
 const year=natural&&width!==1280?2026:2025,eq=items[year===2026?0:1];
 const minimum=row(dialog.locator('li').filter({hasText:'第319组'}),'group',year).getByRole('button',{name:/最低分说明/});
 const target=natural&&width===320?minimum:eq;
 const current=b=>b.evaluate(e=>document.activeElement===e);
 if(natural){
  const search=dialog.getByLabel('院校名称或代号');
  assert.ok(await current(search));
  for(let i=0;i<40&&!await current(target);i++)await page.keyboard.press('Tab');
 }else{
  await point(eq);
  await minimum.focus();
  if(mode==='center'&&width===320){
   const {x,y,hit}=await pos(eq);assert.ok(hit);
   await page.mouse.move(x,y);await frame(page);
   assert.equal(await eq.getAttribute('aria-expanded'),'true');
   assert.equal(await eq.getAttribute('aria-keyshortcuts'),null);
  }
  await page.keyboard.press('Tab');
 }
 await frame(page);
 assert.ok(await current(target));
 const state=()=>target.evaluate(e=>{
  const t=document.getElementById(e.getAttribute('aria-describedby'));
  const dialog=e.closest('dialog');
  if(!t)return {open:false,outer:dialog.scrollTop};
  const b=t.getBoundingClientRect(),txt=t.lastChild,range=document.createRange();
  range.setStart(txt,txt.length-4);range.setEnd(txt,txt.length);
  const last=range.getBoundingClientRect();
  const h=t.querySelector('strong'),s=getComputedStyle(h,'::before'),r=h.getBoundingClientRect();
  return {hint:s.content,discoverable:r.top>=b.top&&r.top+16<=b.bottom&&s.display!=='none'&&
   s.visibility==='visible'&&Number(s.opacity)===1&&parseFloat(s.fontSize)>=12,open:true,focus:document.activeElement===e,keys:e.getAttribute('aria-keyshortcuts'),
   body:t.innerText.replace(/\s/g,''),pos:t.scrollTop,limit:t.scrollHeight-t.clientHeight,
   outer:dialog.scrollTop,window:scrollY,id:t.id,
   tail:last.top>=b.top&&last.bottom<=b.bottom&&t.contains(document.elementFromPoint(last.left+1,last.top+last.height/2))};
 });
 const first=await state();
 const wanted=year===2025?['2025年','13804名','611分','高11分']:['2026年','14355名',target===minimum?'靠前4521名':'高10分'];
 assert.ok(first.focus&&first.open&&wanted.every(x=>first.body.includes(x)),JSON.stringify(first));
 const events=await target.evaluateHandle(e=>{
  const a=[];window.addEventListener('keydown',k=>{if(k.target===e)a.push(k)},{capture:true});return a;
 });
 const key=async name=>{
  await page.keyboard.press(name);await frame(page);
  const result=await events.evaluate(a=>{const k=a.pop();return [k.key,k.isTrusted,k.defaultPrevented]});
  return {result,now:await state()};
 };
 await shot('start');
 if(full){
  assert.ok(first.tail&&first.limit<=1&&!first.keys?.includes('PageDown'),JSON.stringify(first));
  const name=width===375?'End':'PageDown';
  assert.deepEqual((await key(name)).result,[name,true,false]);
  await page.waitForFunction(y=>document.querySelector('dialog.rec-popup[open]').scrollTop>y,first.outer);
  return;
 }
 assert.ok(!first.tail&&first.limit>1&&first.pos===0,JSON.stringify(first));
 const read=async name=>{
  const {result,now}=await key(name);
  assert.deepEqual(result,[name,true,true]);
  assert.ok(now.open&&now.focus&&now.id===first.id&&now.body===first.body&&
   now.outer===first.outer&&now.window===first.window,JSON.stringify(now));
  return now;
 };
 if(start){
  await approachNote(page,target,start);
  const afterWheel=await state();
  assert.ok(afterWheel.pos>0&&afterWheel.outer===first.outer&&afterWheel.window===first.window);
  assert.deepEqual(await read('Home'),first);
 }
 const endFirst=!natural&&width===375;
 let next=await read(endFirst?'End':'PageDown');
 assert.ok(next.pos>0);
 for(const name of ['PageUp','PageDown','Home','End'])assert.ok(first.keys?.split(' ').includes(name),name);
 assert.match(first.hint,/PgUp.*PgDn.*翻页/);
 assert.ok(first.discoverable);
 if(!endFirst){
  for(let i=0;i<12&&!next.tail;i++)next=await read('PageDown');
 }
 assert.ok(next.tail,JSON.stringify(next));
 assert.ok((await read('End')).tail);
 await shot('end');
 assert.ok((await read('PageUp')).pos<first.limit);
 assert.equal((await read('Home')).pos,0);
 assert.equal((await read('PageUp')).pos,0);
 assert.deepEqual((await key('Shift+PageDown')).result,['PageDown',true,false]);
 await page.keyboard.press('Escape');
 await closed(target);
 assert.equal(await target.getAttribute('aria-keyshortcuts'),null);
 assert.ok(await dialog.isVisible()&&await current(target));
}
module.exports={
 ...delays,
 ...movement,
 async explainScrolled(c){
  const box=await group(c),{page,picker,shot}=c;
  const [min,eq]=await controls(row(box,'group',2026),whu);
  const {width}=page.viewportSize(),top=width===320?67:width===375?85:84;
  await min.evaluate((e,y)=>scrollBy({top:e.getBoundingClientRect().top-y,behavior:'instant'}),top);
  await frame(page);
  const position=target=>target.evaluate(el=>{
   const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
   return {x,y,top:r.top,hit:el.contains(document.elementFromPoint(x,y))};
  });
  const action=button(box,'可填专业(1)'),at=await position(action),other=await position(eq);
  assert.ok(at.hit&&other.hit&&Math.abs((await position(min)).top-top)<1,JSON.stringify({at,other,top}));
  await page.touchscreen.tap(other.x,other.y);
  await visible(eq,['16047名','606分','高6分']);
  await shot('scrolled');
  assert.deepEqual(await position(action),at,'滚动后的原可填专业入口应可点');
  await page.touchscreen.tap(at.x,at.y);await picker.waitFor();
  assert.match(await picker.locator('.md-card').innerText(),/药学/);
  assert.equal(await tip(page).count(),0);
 },
 async explainMajorKeys(c){
  const card=await major(c),{page,shot}=c;
  const source=card.locator('details summary');
  const first=await controls(row(card,'major',2026),empty);
  const prior=await controls(row(card,'major',2025),law);
  const older=await controls(row(card,'major',2024),['653分','1958名','靠前16918名','658分','高58分']);
  await source.focus();await page.keyboard.press('Tab');
  assert.ok(await button(card,'历年录取').evaluate(b=>b===document.activeElement));
  await page.keyboard.press('Shift+Tab');
  assert.ok(await source.evaluate(s=>s===document.activeElement));
  assert.match(await source.getAttribute('aria-keyshortcuts')||'',/ArrowRight/);
  assert.match(await source.evaluate(s=>getComputedStyle(s,'::after').content),/分数说明/);
  await shot('key-source');
  for(const [key,b,words]of [
   ['ArrowRight',first[1],['2026年','位次','无法换算']],
   ['ArrowDown',prior[1],['2025年','653分','高53分']],
   ['ArrowLeft',prior[0],['2025年','647分','2614名']],
   ['ArrowDown',older[0],['2024年','653分','1958名']],
   ['ArrowRight',older[1],['2024年','658分','高58分']],
   ['ArrowUp',prior[1],['2025年','653分','高53分']]
  ]){
   await page.keyboard.press(key);await frame(page);
   assert.ok(await b.evaluate(e=>e===document.activeElement),key+' must keep the same plan');
   await visible(b,words);
  }
  await shot('key-years');
  await page.keyboard.press('Escape');await closed(prior[1]);
  assert.ok(await source.evaluate(e=>e===document.activeElement&&!e.parentElement.open));
  await page.keyboard.press('Tab');
  assert.ok(await button(card,'历年录取').evaluate(b=>b===document.activeElement));
 },
 async explainConflict(c){
  const {q,visit,page,cards,picker,shot}=c;
  await visit();await q('桂林电子科技大学');
  await cards.filter({hasText:'[107 组]'}).locator('.rec-expand').click();
  const it=picker.locator('.md-card').filter({hasText:'计算机科学与技术'});
  await button(it,'历年录取').click();
  const sub=page.getByRole('dialog',{name:'历年录取'});
  const [m,e]=await controls(row(sub,'major',2024),['591分','—','—','—','—']);
  await tap(m);await visible(m,['591分','位次','不符']);
  await tap(e);
  const t=await visible(e,['位次','待核','无法换算']);
  assert.doesNotMatch(t,/对应\d+分|[高低]\d+分/);
  await shot('conflict');
 },
 async explainLeaving(c){
  const {page,shot}=c,box=await group(c);
  const [m,e]=await controls(row(box,'group',2026),whu);
  await tap(m);await visible(m,['606分']);
  await page.evaluate(()=>window.scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'}));
  await closed(m);
  await tap(e);await visible(e,['高6分']);
  await c.field.fill('华南理工大学');await c.field.press('Enter');
  assert.equal(await tip(page).count(),0);
  assert.equal(await box.count(),0);
  await shot('change');
 },
 async explainPointer(c){
  const box=await group(c),{page,shot}=c;
  const [min,eq]=await controls(row(box,'group',2026),whu);
  const pt=await point(min);
  await page.mouse.move(pt.x,pt.y);
  await visible(min,['2026年','专业组','投档','606分','16047名','靠前2829名']);
  await shot('hover');
  const b=await tip(page).boundingBox();
  await page.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:6});
  await visible(min,['专业组','投档']);
  await page.mouse.move(2,2);await closed(min);
  const at=await point(eq);
  await page.mouse.click(at.x,at.y);
  await page.mouse.move(2,2);
  await visible(eq,['湖南','物理','16047名','2026年','606分','600分','高6分']);
  await page.mouse.click(2,2);await closed(eq);
 },
 async explainTouch(c){
  const box=await group(c),{page,shot,picker}=c;
  const [min,eq]=await controls(row(box,'group',2026),whu);
  await tap(min);await visible(min,['2026年','606分','16047名','专业组']);
  await tap(eq);await visible(eq,['2026年','16047名','606分','高6分']);await shot('equivalent');
  await tap(eq);await closed(eq);
  await tap(min);await visible(min,['专业组']);
  await button(box,'可填专业(1)').tap();
  await picker.waitFor();assert.equal(await tip(page).count(),0);
  assert.equal(await picker.locator('.md-add[aria-pressed=true]').count(),0);
  await button(picker,'关闭').tap();
  await closed(min);
 },
 async explainDirect(c){
  const box=await group(c),{page,picker,shot}=c;
  const [min,eq]=await controls(row(box,'group',2026),whu);
  const action=button(box,'可填专业(1)');
  await point(eq);
  const aim=async b=>b.evaluate(el=>{
   const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
   return {x,y,hit:el.contains(document.elementFromPoint(x,y))};
  });
  const targets=[min,eq,action],points=await Promise.all(targets.map(aim));
  const hit=async i=>{
   const original=points[i];
   assert.ok(original.hit,'target must be visible before opening help');
   assert.deepEqual(await aim(targets[i]),original,'opening help must not hide the next action');
   await page.touchscreen.tap(original.x,original.y);
  };
  await hit(1);await visible(eq,['高6分']);
  assert.deepEqual(await aim(action),points[2],'可填专业原位置仍可点击');
  await hit(0);await visible(min,['专业组','606分']);
  await hit(1);await visible(eq,['高6分']);await shot('ready');
  await hit(2);await picker.waitFor();
  assert.match(await picker.locator('.md-card').innerText(),/药学/);
  assert.equal(await tip(page).count(),0);
 },
 async explainKeys(c){
  const box=await group(c),{page,shot}=c;
  const [min,eq]=await controls(row(box,'group',2026),whu);
  await point(min);await min.focus();await page.keyboard.press('Tab');
  assert.ok(await eq.evaluate(el=>el===document.activeElement));
  await visible(eq,['高6分','16047名']);
  await page.keyboard.press('Escape');await closed(eq);
  assert.ok(await eq.evaluate(el=>el===document.activeElement));
  await page.keyboard.press('Enter');await visible(eq,['2026年','高6分']);
  await page.keyboard.press('Escape');await closed(eq);
  await page.keyboard.press('Space');await visible(eq,['606分','高6分']);await shot('space');
  await page.keyboard.press('Tab');await closed(eq);
 },
 async explainHistory({page,visit,shot}){
  await visit();
  await button(page,'投档线查询').click();
  const lookup=page.getByRole('dialog',{name:'投档线查询'});
  await lookup.getByLabel('院校名称或代号').fill('中南大学');
  const special=lookup.locator('li').filter({hasText:'第319组'});
  for(const [y,rank,gap,score,delta]of [[2025,13804,5072,611,11],[2024,12426,6450,614,14]]){
   const [m,e]=await controls(row(special,'group',y),['605分',rank+'名','靠前'+gap+'名',score+'分','高'+delta+'分']);
   await tap(m);await visible(m,[y+'年','专业组','投档','605分',rank+'名','靠前'+gap+'名']);
   await tap(e);await visible(e,[y+'年','2026年',rank+'名',score+'分','高'+delta+'分','600分']);
   await shot('equivalent-'+y);
   await page.keyboard.press('Escape');await closed(e);
   assert.ok(await lookup.isVisible());
  }
  await page.keyboard.press('Escape');await lookup.waitFor({state:'detached'});
 },
 async explainMajor(c){
  const {page,picker,shot}=c,card=await major(c);
  const [m,e]=await controls(row(card,'major',2025),law);
  await tap(m);await visible(m,['2025年','专业录取','647分','2614名','靠前16262名']);
  await tap(e);await visible(e,['2614名','2026年','653分','600分','高53分']);
  await shot('major');
  await button(card,'加入志愿表').tap();await picker.waitFor();
  assert.equal(await tip(page).count(),0);
  const selected=picker.locator('.md-card').filter({has:button(page,'专业1')});
  assert.match(await selected.innerText(),/法学/);
  await button(picker,'保存志愿').tap();await picker.waitFor({state:'detached'});
  await button(card,'已加入').waitFor();
 },
 async explainBlank(c){
  const {shot}=c,card=await major(c);
  const [m,e]=await controls(row(card,'major',2026),empty);
  await tap(m);const t=await visible(m,['2026年','专业录取','暂无']);
  assert.doesNotMatch(t,/647分|606分|2614名|16047名/);
  await tap(e);const a=await visible(e,['2026年','位次','无法换算']);
  assert.doesNotMatch(a,/653分|606分|高53分|高6分/);
  await shot('blank');
 },
 async explainModal(c){
  const {page,picker,shot}=c;
  await c.visit();await c.q('武汉大学');
  const card=c.find('武汉大学','213');
  await button(card,'可填专业(1)').click();await picker.waitFor();
  await picker.getByRole('tab',{name:/107/}).click();
  const lawCard=picker.locator('.md-card').filter({hasText:'法学'});
  await button(lawCard,'历年录取').click();
  const sub=page.getByRole('dialog',{name:'历年录取'});
  const [,e]=await controls(row(sub,'major',2025),law);
  await tap(e);await visible(e,['2025年','2614名','2026年','653分','高53分']);
  await shot('nested');
  await page.keyboard.press('Escape');await closed(e);
  assert.ok(await sub.isVisible()&&await picker.isVisible());
  await page.keyboard.press('Escape');await sub.waitFor({state:'detached'});
  assert.ok(await picker.isVisible());
 },
 async explainSchool({visit,q,cards,shot}){
  await visit();await q('中国地质大学（北京）');
  const school=cards.locator('.rec-school-line').filter({hasText:'物理2'});
  const [m,e]=await controls(row(school,'school',2026),['561分','43122名','靠后24246名','561分','低39分']);
  await tap(m);await visible(m,['校方','招生类别','561分','43122名','靠后24246名']);
  await tap(e);await visible(e,['43122名','561分','600分','低39分']);
  await shot('school');
 },
 async explainTie(c){
  const card=await group(c,{score:'606',rank:'16047'});
  const [m,e]=await controls(row(card,'group',2026),['606分','16047名','同位次','606分','同分']);
  await tap(m);await visible(m,['同位次','16047名']);
  await tap(e);await visible(e,['606分','同分']);
  await c.shot('tie');
 },
 explainPage:c=>pageReading(c,'walk'),
 explainReadKeys:c=>pageReading(c,'center'),
 explainOuterKeys:c=>pageReading(c,'outer'),
 explainApproach:c=>pageReading(c,'approach')
};
