'use strict';
const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const fs=require('node:fs'),crypto=require('node:crypto');
const source='tests/simulation-filters.cjs';
const digest='6a37276c2f2d804a7971ff062907ea90cfaa631c849054711adf2681929c5e75';
assert.equal(crypto.createHash('sha256').update(fs.readFileSync(source,'utf8').replace(/\r\n/g,'\n')).digest('hex'),digest);
function run(script){
 const test=spawnSync(process.execPath,[script],{encoding:'utf8',env:{...process.env,FILTER_SITE:'',FILTER_CASES:'rankHomeSuccess',FILTER_EVIDENCE:''},timeout:95000,windowsHide:true});
 process.stdout.write(test.stdout);process.stderr.write(test.stderr);
 assert.equal(test.status,0);
 const rows=test.stdout.trim().split(/\r?\n/);
 assert.deepEqual(rows.filter(v=>v.startsWith('PASS ')),[1280,375,320].map(w=>'PASS '+w+' rankHomeSuccess http://filter.localhost/'));
 const samples=rows.filter(v=>v.startsWith('STARTUP ')).map(v=>JSON.parse(v.slice(8)));
 assert.deepEqual(samples.map(x=>x.width),[1280,375,320],'each first visit requires a timing trace');
 for(const x of samples){
  assert.equal(x.test,'rankHomeSuccess');
  assert.equal(x.timeout,4800);
  assert.equal(x.shown,true);
  assert.ok(x.page>=0 && x.dom>=x.page && x.ready>=x.dom && x.end>=x.ready);
  assert.ok(x.assets.length>0);
  for(const file of ['simulation.js','admissions.js','admissions-db/manifest.json','site-shell.js'])assert.equal(x.assets.filter(a=>a.path===file&&a.status===200).length,1,file);
  assert.deepEqual(x.assets.filter(a=>a.status!==200),[]);
  for(const a of x.assets)assert.ok(a.begin>=0&&a.begin<=a.end&&a.end<=x.end);
 }
}
run('scripts/test/cold427.cjs');
