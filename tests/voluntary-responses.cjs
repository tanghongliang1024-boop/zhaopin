'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const digest=data=>crypto.createHash('sha256').update(data).digest('hex');

// The picker fetches two older years. A populated sheet only needs the current
// plan and an empty sheet doesn't load the province catalog at all.
function requiredFiles(manifest,scope){
  const files=['index.html','voluntary.js','voluntary.css','simulation.js','admissions.js'];
  if(scope==='empty')return files;
  assert.ok(scope==='current'||scope==='history','unknown scope '+scope);
  const province=manifest.provinces.find(p=>p.province==='湖南');
  assert.ok(province,'湖南');
  files.push('admissions-db/simulation-index.json');
  for(const year of scope==='history'?[2026,2025,2024]:[2026]){
    for(const type of ['plan','admission','rank']){
      const shards=province.files.filter(f=>f.year===year&&f.type===type);
      assert.ok(shards.length,year+' '+type);
      for(const shard of shards)files.push('admissions-db/'+shard.file);
    }
  }
  assert.equal(new Set(files).size,files.length,'duplicate evidence file');
  return files;
}

// Response headers can arrive well before the payload. Changing documents
// invalidates the old Chrome resource IDs, so hold the test's navigation until
// every request in this document has finished and every expected file was read.
function watchSheetResources(page,{base,responses,errors,timeout}){
  const reading=[],pending=new Map(),verified=new Set();
  let visit=0,waiting=null,complete=false;
  function fail(message){
    errors.push(message);
    waiting?.();
  }
  page.on('request',req=>{
    if(req.isNavigationRequest()&&req.frame()===page.mainFrame()){
      if(visit&&(!complete||pending.size))fail('premature navigation after visit '+visit);
      visit++;
      verified.clear();
      complete=false;
    }else if(complete){
      fail('late request after visit '+visit+': '+req.url());
    }
    pending.set(req,visit);
  });
  page.on('close',()=>{
    if(!complete||pending.size)fail('closed before completing visit '+visit);
  });
  page.on('requestfailed',req=>{
    pending.delete(req);
    fail(req.url()+' '+(req.failure()?.errorText??'request failed'));
  });
  page.on('response',r=>{
    const req=r.request(),url=r.url(),file=decodeURIComponent(url.slice(base.length).split(/[?#]/)[0])||'index.html';
    const row={file,url,status:r.status(),visit:pending.get(req)};
    responses.push(row);
    reading.push((async()=>{
      assert.ok(visit>0&&row.visit===visit,'unmatched request '+file);
      assert.ok(url.startsWith(base)&&!r.fromServiceWorker()&&r.status()===200,url);
      row.sha256=digest(await r.body());
      assert.equal(row.sha256,digest(fs.readFileSync(path.join('dist',file))),file);
      assert.equal(row.visit,visit,'response crossed navigation '+file);
      assert.ok(!verified.has(file),'duplicate response '+file);
      verified.add(file);
    })().catch(e=>fail(file+': '+e.message)).finally(()=>{
      pending.delete(req);
      waiting?.();
    }));
  });
  function finish(files){
    assert.ok(visit&&!complete&&!waiting,'unexpected checkpoint '+visit);
    return new Promise((resolve,reject)=>{
      const missing=()=>files.filter(file=>!verified.has(file));
      const stop=error=>{
        clearTimeout(timer);
        waiting=null;
        if(error){reject(error);return}
        complete=true;
        resolve();
      };
      const timer=setTimeout(()=>{
        const names=[...pending.keys()].map(r=>r.url());
        stop(new Error('visit '+visit+' missing '+missing().join(', ')+' pending '+names.join(', ')));
      },timeout);
      waiting=()=>{
        if(errors.length)stop(new Error(errors.join('\n')));
        else if(!pending.size&&!missing().length)stop();
      };
      waiting();
    });
  }
  return {get visit(){return visit},finish,drain:()=>Promise.all(reading)};
}
module.exports=watchSheetResources;
module.exports.requiredFiles=requiredFiles;
