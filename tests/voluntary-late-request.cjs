'use strict';
// Guard against a false PASS when the final response races context.close().
// Runs only on the local test origin in an isolated browser context.
const assert=require('node:assert/strict');
const fs=require('node:fs');

// A completed page interaction still belongs to its context until close resolves.
// Deliver faults on the local origin only, after the last UI assertion.
async function closingChecks(browser){
  const run=require('./voluntary.cjs');
  for(const mode of ['close','pageerror','write']){
    const lines=[],print=console.log;
    const failure=new Error('Injected context close failure');
    let closed=false,rejected,triggered=false;
    const wrapped={
      async newContext(options){
        const ctx=await browser.newContext(options);
        return {
          newPage:()=>ctx.newPage(),
          async close(){
            try{
              const [page]=ctx.pages();
              assert.equal(new URL(page.url()).origin,'http://sheet.test');
              if(mode==='pageerror'){
                const seen=page.waitForEvent('pageerror',e=>e.message==='Late sheet error');
                await page.evaluate(()=>{
                  addEventListener('late-error',()=>{throw new Error('Late sheet error')},{once:true});
                  dispatchEvent(new Event('late-error'));
                });
                await seen;
              }
              if(mode==='write'){
                const blocked=await page.evaluate(()=>
                  fetch('/test-close',{method:'POST'}).then(()=>false,()=>true));
                assert.equal(blocked,true);
              }
              triggered=true;
            }finally{
              await ctx.close();
              closed=true;
            }
            if(mode==='close')throw failure;
          },
        };
      },
    };
    try{
      console.log=(...line)=>lines.push(line);
      await run(wrapped,1280,820);
    }catch(e){rejected=e}
    finally{console.log=print}
    assert.ok(triggered&&closed,mode);
    assert.equal(lines.some(args=>args[0]==='PASS'),false,'premature PASS on '+mode);
    if(mode==='close')assert.equal(rejected,failure);
    else assert.match(rejected?.message??'',mode==='write'?/POST/:/Late sheet error/);
    console.log('Rejected sheet closing fault',mode);
  }
}

async function lateRequest(browser){
  assert.ok(!process.env.SHEET_SITE&&!process.env.SHEET_EVIDENCE,'local negative control only');
  await closingChecks(browser);
  const run=require('./voluntary-touch.cjs');
  const logged=[],print=console.log;
  let contexts=0,received,closed=false;
  const testBrowser={
    async newContext(options){
      assert.equal(++contexts,1,'continued after a late request');
      const context=await browser.newContext(options);
      return {
        newPage:()=>context.newPage(),
        async close(){
          try{
            const [page]=context.pages();
            assert.equal(new URL(page.url()).origin,'http://sheet.test');
            // A different, previously unused URL. The body itself must match dist.
            received=await page.evaluate(async()=>{
              const r=await fetch('/graduate.html?closing=1');
              return [r.status,(await r.arrayBuffer()).byteLength];
            });
          }finally{
            await context.close();
            closed=true;
          }
        }
      };
    }
  };
  try{
    console.log=(...items)=>logged.push(items);
    await assert.rejects(run(testBrowser),/late request after visit 5.*graduate\.html/);
  }finally{console.log=print}
  assert.equal(closed,true);
  assert.deepEqual(received,[200,fs.statSync('dist/graduate.html').size]);
  assert.equal(contexts,1);
  assert.equal(logged.some(args=>args[0]==='PASS'),false,'PASS before the closing response');
  console.log('Late response rejected before PASS and before opening the next scenario');
}
module.exports=lateRequest;
if(require.main===module)(async()=>{
  const {chromium}=require('playwright');
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||(process.platform==='win32'?'chrome':undefined)});
  await require('./voluntary-browser.cjs')(browser,lateRequest);
})().catch(error=>{console.error(error);process.exitCode=1});
