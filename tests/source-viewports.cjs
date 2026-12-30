'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');

// A row at the top of the viewport can become the browser's scroll anchor.
// Swipe, let actual scrollend events settle, and never focus the summary.
async function approach(page,target,y){
 const {width,height}=page.viewportSize();
 const session=await page.context().newCDPSession(page);
 const send=(type,at)=>session.send('Input.dispatchTouchEvent',{type,
  touchPoints:at===undefined?[]:[{x:width/2,y:at,id:1}]});
 const frame=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(done)));
 await page.evaluate(()=>{
  window.__swipe=[];
  for(const type of ['wheel','touchstart','touchend','touchcancel','scrollend']){
   document.addEventListener(type,e=>window.__swipe.push([type,e.isTrusted,scrollY]),{capture:true});
  }
 });
 let strokes=0;
 try{
  while(strokes<8){
   const delta=await target.evaluate((n,y)=>{const b=n.getBoundingClientRect();return b.y+b.height/2-y},y);
   if(Math.abs(delta)<6)break;
   const step=Math.sign(delta)*(Math.min(height*.50,Math.abs(delta))+15);
   const start=height*(step>0 ? .76 : .23);
   await send('touchStart',start);
   for(let j=1;j<=12;j++){
    await send('touchMove',start-step*(1-Math.pow(1-j/12,3)));
    await frame();
   }
   await frame();await send('touchEnd');
   await page.waitForFunction(n=>window.__swipe.filter(e=>e[0]==='scrollend').length>=n,++strokes);
   await frame();
  }
 }finally{await session.detach()}
 const trace=await page.evaluate(()=>window.__swipe);
 assert(strokes>0&&trace.every(e=>e[1]),'trusted touch scrolling');
 assert.deepEqual(trace.map(e=>e[0]),Array.from({length:strokes},()=>['touchstart','touchend','scrollend']).flat());
 return trace;
}

// Test real browser settings separately so the ordinary layout is still covered.
async function viewports(run,orders,options){
 const scaled=[
  [390,844,'first'],
  [320,568,'firstLow'],
  [768,820,'first'],
  [1041,1050,'first'],
  [1366,1060,'first'],
  [390,844,'firstSix'],
  [320,568,'firstSix'],
  [280,640,'firstSix'],
  [320,568,'firstWarn'],
  [1440,1200,'firstWarn']
 ];
 const anchored=[
  [390,844,'firstLaw','finger',144],
  [320,568,'firstLaw','finger',144],
  [320,568,'firstLaw','finger',177],
  [375,812,'firstLaw','finger',144],
  [640,320,'firstLaw','finger',144],
  [390,844,'firstWarn','finger',165],
  [320,301,'firstWarn','wheel',198],
  [320,568,'firstWarn','wheel',198],
  [390,844,'firstLaw','wheel',144]
 ];
 assert.equal(scaled.length,10);assert.equal(anchored.length,9);
 for(const minimum of [true,false]){
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||(process.platform==='win32'?'chrome':undefined),
   ignoreDefaultArgs:['--hide-scrollbars'],args:minimum?['--blink-settings=minimumFontSize=16']:[]});
  try{
   for(const order of orders)for(const spec of minimum?scaled:anchored)
    await run(browser,{...options,minimum},spec,order);
  }finally{await browser.close()}
 }
}
// A visible line may cross the neighbouring tab even when the button itself fits.
async function measure(row){
 return row.evaluate(n=>{
  const fragments=el=>{
   const range=document.createRange();
   range.selectNodeContents(el);
   return [...range.getClientRects()].filter(r=>r.width&&r.height);
  };
  const escaped=[];
  for(const button of document.querySelectorAll('.vs-nav>button')){
   const box=button.getBoundingClientRect(),text=document.createTreeWalker(button,NodeFilter.SHOW_TEXT);
   for(let node=text.nextNode();node;node=text.nextNode()){
    if(fragments(node).some(r=>r.left<box.left-1||r.right>box.right+1||r.top<box.top-1||r.bottom>box.bottom+1))
     escaped.push(node.textContent);
   }
  }
  const split=[],brokenAmounts=[];
  // The direction can wrap. A long value still needs the number and unit
  // together even when there isn't room for the whole phrase on one line.
  function amountBreaks(b){
   const amount=/[0-9]+(?:\.[0-9]+)?[名人分]$/.exec(b.textContent);
   if(!amount)return false;
   const ys=[],range=document.createRange(),walker=document.createTreeWalker(b,NodeFilter.SHOW_TEXT);
   let pos=0;
   for(let text=walker.nextNode();text;text=walker.nextNode()){
    for(let i=0;i<text.length;i++,pos++){
     if(pos<amount.index)continue;
     range.setStart(text,i);range.setEnd(text,i+1);
     const box=range.getBoundingClientRect();
     if(!box.width||!box.height)return true;
     ys.push(box.top+box.height/2);
    }
   }
   return ys.length!==amount[0].length||Math.max(...ys)-Math.min(...ys)>1;
  }
  for(const b of n.querySelectorAll(':scope > span > b')){
   const lines=fragments(b);
   if(amountBreaks(b))brokenAmounts.push(b.textContent);
   if(lines.length>1&&lines.reduce((sum,r)=>sum+r.width,0)<=b.parentElement.clientWidth-1)split.push(b.textContent);
  }
  return {year:n.dataset.year,width:n.clientWidth,scrollbar:innerWidth-document.documentElement.clientWidth,
   font:parseFloat(getComputedStyle(n).fontSize),escaped,split,brokenAmounts,
   overflow:[n,...n.children].filter(e=>e.scrollWidth>e.clientWidth+1).length};
 });
}
module.exports={approach,measure,viewports};