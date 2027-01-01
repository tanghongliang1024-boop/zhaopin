'use strict';
// Only preloaded into the child running one of the two real CLI entry points.
// No browser or network. Stop before the first locator action.
const {chromium}=require('playwright');
const {EventEmitter}=require('node:events');
const {basename}=require('node:path');
const assert=require('node:assert/strict');
const mode=process.env.SHEET_FAILURE_TEST;
assert.ok(['action','capture','close'].includes(mode));
assert.ok(process.env.SHEET_EVIDENCE&&!process.env.SHEET_SITE);
chromium.launch=async()=>({
  async newContext(){
    const page=Object.assign(new EventEmitter(),{
      setDefaultTimeout(){},async route(){},async addInitScript(){},locator(){},getByRole(){},
      async goto(){throw new Error('first navigation failed')},
      async screenshot({path}){
        console.error('capture attempt',basename(path));
        if(mode!=='action')throw new Error('unable to save evidence');
        return Buffer.from('fixture');
      },
    });
    return {
      async newPage(){return page},
      async close(){
        page.emit('close');
        console.error('context closed');
        if(mode==='close')throw new Error('cleanup failed');
      },
    };
  },
  async close(){console.error('browser closed')},
});
