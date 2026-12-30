'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const digest=data=>crypto.createHash('sha256').update(data).digest('hex');
module.exports=function watchSheetResources(page,{base,responses,errors}){
  const reading=[];
  let visit=0;
  const visits=new Map();
  page.on('request',req=>{
    if(req.isNavigationRequest()&&req.frame()===page.mainFrame())visit++;
    visits.set(req,visit);
  });
  page.on('response',r=>{
    const url=r.url(),file=decodeURIComponent(url.slice(base.length).split(/[?#]/)[0])||'index.html';
    const row={file,url,status:r.status(),visit:visits.get(r.request())};responses.push(row);
    reading.push((async()=>{
      assert.ok(url.startsWith(base)&&!r.fromServiceWorker()&&r.status()===200,url);
      row.sha256=digest(await r.body());
      assert.equal(row.sha256,digest(fs.readFileSync(path.join('dist',file))),file);
    })().catch(e=>errors.push(e.message)));
  });
  return {
    get visit(){return visit},
    async finish(){
      await Promise.all(reading);
      assert.deepEqual(errors,[]);
    },
    drain:()=>Promise.all(reading)
  };
};
