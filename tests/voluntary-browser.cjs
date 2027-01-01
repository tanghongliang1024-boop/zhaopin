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
