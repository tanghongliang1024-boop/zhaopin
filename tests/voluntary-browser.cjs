'use strict';
// Always close the browser once. A second failure must not replace the error
// that stopped the suite, including setup and post-close assertions.
module.exports=async function withBrowser(browser,run){
  try{
    await run(browser);
  }catch(error){
    try{await browser.close()}catch(cleanup){console.error('Browser cleanup',cleanup)}
    throw error;
  }
  await browser.close();
};

// Events can arrive during close, including when close itself rejects. Keep
// them together: throwing on the first list alone can hide the second one.
module.exports.finishContext=async function finishContext(close,errors,attempts=[]){
  const events=()=>{
    const writes=attempts.filter(([method])=>method!=='GET'&&method!=='HEAD');
    return errors.length||writes.length?'Sheet events '+JSON.stringify({errors,writes}):'';
  };
  try{
    await close();
  }catch(error){
    const message=events();
    if(message)console.error(message);
    throw error;
  }
  const message=events();
  if(message)throw new Error(message);
};

// The action, closing events and final evidence all belong to the same visit.
// Keep the first error even if a later cleanup or write also fails.
module.exports.checkPage=async function checkPage(ctx,page,errors,run,{failure,release,drain,record}={}){
  const problems=[];
  const attempt=async step=>{
    try{return await step()}catch(error){problems.push(error)}
  };
  const result=await attempt(run);
  if(problems.length&&failure)await attempt(()=>failure(problems[0]));
  page.on('request',req=>errors.push('request during close '+req.method()+' '+new URL(req.url()).pathname));
  if(release)await attempt(release);
  await attempt(()=>ctx.close());
  if(drain)await attempt(drain);
  if(record)await attempt(record);
  if(errors.length)problems.push(new Error('Page events '+JSON.stringify(errors)));
  if(problems.length===1)throw problems[0];
  if(problems.length>1)throw new AggregateError(problems,problems.map(e=>e?.message??String(e)).join('\n'));
  return result;
};
