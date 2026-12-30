'use strict';
// Exercise only the reporting path in each real runner. All browser operations are local doubles.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const fixture=String.raw`
let closed=0;
const page={
 on(){},setDefaultTimeout(){},locator(){return page},getByRole(){return page},filter(){return page},
 clock:{async setFixedTime(){}},async route(){},async addInitScript(){},
 async goto(){throw new Error('initial-navigation-error')},
 async screenshot(){throw new Error('evidence-write-error')}
};
require('playwright').chromium.launch=async()=>({
 async newContext(){return {
   async route(){},async newPage(){return page},async newCDPSession(){},async close(){closed++}
 }},
 async close(){console.log('contexts-closed',closed)}
});
require(process.argv[1]);
`;
for(const [runner,key,total] of [['major-reading','READING',53],['major-late-order','ORDER',314],['result-press','RESULT',156]]){
 test(runner+' keeps the original error, reports a failed screenshot and continues',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'gaojiu-probe-'));
  try{
   const run=spawnSync(process.execPath,['-e',fixture,path.join(__dirname,runner+'.cjs')],{
    encoding:'utf8',windowsHide:true,timeout:20000,env:{...process.env,[key+'_EVIDENCE']:dir}
   });
   assert.ifError(run.error);
   assert.equal(run.status,1,'a broken run must fail');
   assert.match(run.stdout,new RegExp('contexts-closed '+total+'\\b'));
   const lines=run.stderr.trim().split(/\r?\n/);
   const failures=lines.filter(s=>s.startsWith('FAIL '));
   const shots=lines.filter(s=>s.startsWith('SCREENSHOT '));
   assert.equal(failures.length,total);
   if(runner==='major-late-order'){
    assert.equal(failures.filter(s=>s.startsWith('FAIL major-')).length,139);
    assert.equal(failures.filter(s=>s.includes('clipTap')).length,3);
    assert.equal(failures.filter(s=>s.includes('keyHome')).length,8);
    for(const op of ['Heading','Advantage','Charter','History']){
     assert.equal(failures.filter(s=>s.includes('detailTap'+op)).length,4);
    }
    assert.equal(failures.filter(s=>s.includes('campus')).length,28);
    assert.equal(failures.filter(s=>s.includes('campusWide')).length,8);
    assert.equal(failures.filter(s=>s.includes('along')).length,12);
    assert.equal(failures.filter(s=>s.includes('copyAfter')).length,18);
    assert.equal(failures.filter(s=>s.includes('middleTapPair')).length,5);
   }
   assert.equal(shots.length,total);
   assert.equal(new Set(failures.map(s=>s.split(' ')[1])).size,total);
   for(let i=0;i<total;i++){
    assert.match(failures[i],/initial-navigation-error/);
    assert.match(shots[i],/evidence-write-error/);
    assert.equal(shots[i].split(' ')[1],failures[i].split(' ')[1]);
    assert.ok(lines.indexOf(failures[i])<lines.indexOf(shots[i]));
   }
  }finally{fs.rmSync(dir,{recursive:true,force:true})}
 });
}
