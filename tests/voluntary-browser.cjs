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
