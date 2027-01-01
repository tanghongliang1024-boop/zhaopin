'use strict';
// The coordinates under test must never become the readiness condition.
// First deliver a real resize for the wrong size, then block the real event at
// the requested size. Neither the wrong event nor a synthetic one can qualify.
const assert=require('node:assert/strict');
const {rotateTo}=require('./voluntary-touch.cjs');
async function resizeControl(browser){
  assert.ok(!process.env.SHEET_SITE&&!process.env.SHEET_EVIDENCE,'local negative control only');
  const context=await browser.newContext({viewport:{width:360,height:640},deviceScaleFactor:2});
  const page=await context.newPage();
  try{
    await page.setContent('<!doctype html><title>Resize control</title>');
    await page.evaluate(()=>{
      window.seenTurns=[];
      window.addEventListener('resize',e=>{
        window.seenTurns.push([e.isTrusted,innerWidth,innerHeight]);
        if(e.isTrusted&&innerWidth===640&&innerHeight===360)e.stopImmediatePropagation();
      },true);
    });
    // Bound only the deliberately withheld event. Normal UI checks keep
    // their usual timeout. Verify the actual browser events before accepting.
    const realSet=page.setViewportSize.bind(page);
    let delivered=false;
    page.setViewportSize=async size=>{
      assert.deepEqual(size,{width:640,height:360});
      await realSet({width:640,height:400});
      await page.waitForFunction(()=>window.seenTurns.some(([ok,w,h])=>ok&&w===640&&h===400));
      await realSet({width:600,height:360});
      await page.waitForFunction(()=>window.seenTurns.some(([ok,w,h])=>ok&&w===600&&h===360));
      await realSet(size);
      await page.waitForFunction(()=>window.seenTurns.some(([ok,w,h])=>ok&&w===640&&h===360));
      await page.evaluate(()=>window.dispatchEvent(new Event('resize')));
      delivered=true;
      page.setDefaultTimeout(600);
    };
    await assert.rejects(rotateTo(page,640,360),error=>delivered&&error.name==='TimeoutError',
      'a frame, another size and a synthetic resize must not qualify');
    const events=await page.evaluate(()=>window.seenTurns);
    for(const [trusted,w,h] of [[true,640,400],[true,600,360],[true,640,360],[false,640,360]]){
      assert.ok(events.some(([ok,x,y])=>ok===trusted&&x===w&&y===h),JSON.stringify(events));
    }
    console.log('Rejected wrong viewport and synthetic resize without a genuine target event');
  }finally{await context.close()}
}
module.exports=resizeControl;
if(require.main===module)(async()=>{
  const {chromium}=require('playwright');
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||(process.platform==='win32'?'chrome':undefined)});
  try{await resizeControl(browser)}finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
