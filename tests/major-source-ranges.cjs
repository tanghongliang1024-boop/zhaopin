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
 await target.click();
 const source=row.locator('.md-proof details');
 await source.locator('summary').click();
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
module.exports={cases,test};
