'use strict';
// Only the isolated Playwright routes may receive these requests. Each visit
// reaches the final UI assertion before the wrapper triggers both events.
const assert=require('node:assert/strict');
const origins=['https://simulation.test','http://rank.test','http://counts.test','http://sheet.test'];

module.exports=async function closingChecks(browser,visits){
  assert.ok(visits.length>0);
  const failed=[];
  for(const [name,visit,read=false] of visits){
    const printed=[],print=console.log;
    let triggered=false,closed=false,rejected;
    const wrapped={
      async newContext(options){
        const context=await browser.newContext(options);
        return {
          newPage:()=>context.newPage(),
          route:(...args)=>context.route(...args),
          async close(){
            try{
              const [page]=context.pages();
              assert.ok(origins.includes(new URL(page.url()).origin));
              if(read){
                const status=await page.evaluate(async()=>{
                  const response=await fetch('./graduate.html?closing=1');
                  return [response.status,(await response.arrayBuffer()).byteLength];
                });
                assert.deepEqual(status,[200,require('node:fs').statSync('dist/graduate.html').size]);
                triggered=true;
                return;
              }
              const seen=page.waitForEvent('pageerror',e=>e.message==='Closing page error');
              await page.evaluate(()=>{
                addEventListener('closing-test',()=>{throw new Error('Closing page error')},{once:true});
                dispatchEvent(new Event('closing-test'));
              });
              await seen;
              const blocked=await page.evaluate(()=>
                fetch('./closing-test',{method:'PATCH'}).then(()=>false,()=>true));
              assert.equal(blocked,true);
              triggered=true;
            }finally{
              await context.close();
              closed=true;
            }
          },
        };
      },
    };
    try{
      console.log=(...items)=>printed.push(items[0]);
      await visit(wrapped);
    }catch(e){rejected=e}
    finally{console.log=print}
    const message=rejected?.message??'';
    const early=printed.filter(value=>/^(?:PASS\b|CHECK\b|HEADING\b|RESIZE\b)/.test(value));
    const reported=read?/request during close GET .*graduate\.html/.test(message)
      :message.includes('Closing page error')&&message.includes('PATCH');
    if(!triggered||!closed||early.length||!reported){
      failed.push({name,triggered,closed,early,message});
    }
  }
  assert.deepEqual(failed,[],'closing events must reject every affected scenario before reporting it');
  console.log('Rejected closing events: '+visits.map(([name])=>name).join(', '));
};
