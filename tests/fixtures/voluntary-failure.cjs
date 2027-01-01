'use strict';
// Only preloaded into the child running one of the two real CLI entry points.
// No browser or network. Stop before the first locator action.
const {chromium}=require('playwright');
const {EventEmitter}=require('node:events');
const {basename}=require('node:path');
const assert=require('node:assert/strict');
const mode=process.env.SHEET_FAILURE_TEST;
assert.ok(['action','capture','close','context','browser','capture-browser','both','all','startup','late','late-close'].includes(mode));
assert.ok(process.env.SHEET_EVIDENCE&&!process.env.SHEET_SITE);
chromium.launch=async()=>({
  async newContext(){
    if(mode==='startup')throw new Error('context creation failed');
    let onRequest;
    const page=Object.assign(new EventEmitter(),{
      setDefaultTimeout(){},async route(pattern,handler){if(pattern==='**/*')onRequest=handler},async addInitScript(){},locator(){},getByRole(){},
      async goto(){throw new Error('first navigation failed')},
      async screenshot({path}){
        console.error('capture attempt',basename(path));
        if(['capture','close','capture-browser','all','late','late-close'].includes(mode))throw new Error('unable to save evidence');
        return Buffer.from('fixture');
      },
    });
    return {
      async newPage(){return page},
      async close(){
        if(mode==='late'||mode==='late-close'){
          page.emit('pageerror',new Error('injected late page error'));
          await onRequest({
            request:()=>({method:()=>'PATCH',url:()=>'http://sheet.test/__synthetic__'}),
            abort:async()=>{console.error('late request blocked')},
          });
        }
        page.emit('close');
        console.error('context closed');
        if(['close','context','both','all','late-close'].includes(mode))throw new Error('context cleanup failed');
      },
    };
  },
  async close(){
    console.error('browser closed');
    if(['browser','capture-browser','both','all','startup','late','late-close'].includes(mode))throw new Error('browser shutdown failed');
  },
});
