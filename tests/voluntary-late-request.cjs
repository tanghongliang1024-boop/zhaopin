'use strict';
// Guard against a false PASS when the final response races context.close().
// Runs only on the local test origin in an isolated browser context.
const assert=require('node:assert/strict');
const fs=require('node:fs');

async function lateRequest(browser){
  assert.ok(!process.env.SHEET_SITE&&!process.env.SHEET_EVIDENCE,'local negative control only');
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
  try{await lateRequest(browser)}finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
