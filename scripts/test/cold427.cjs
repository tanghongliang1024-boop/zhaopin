'use strict';
// Instrument only a copy in memory. HTTP routes, original deadlines and actions stay unchanged.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const filename=path.resolve('tests/simulation-filters.cjs');
let code=fs.readFileSync(filename,'utf8').replace(/\r\n/g,'\n');
const start=performance.now();
function insert(original,next){
 assert.equal(code.split(original).length,2);
 code=code.replace(original,()=>next);
}
assert.equal(process.env.FILTER_CASES,'rankHomeSuccess');
assert.equal(process.env.FILTER_SITE,'');
assert.ok(code.includes('page.setDefaultTimeout(site?50000:4800)'));
insert('const page=await ctx.newPage(),errors=[];',[
 'const page=await ctx.newPage(),errors=[];',
 'const clock=()=>Math.round(performance.now()-start);',
 'const watch={test,width,timeout:4800,page:clock(),assets:[]};',
 'const pending=new Map();',
 'page.on("request",req=>{const a={path:new URL(req.url()).pathname.slice(1),begin:clock()};pending.set(req,a);watch.assets.push(a)});',
 'page.on("requestfailed",req=>{const a=pending.get(req);if(a)Object.assign(a,{end:clock(),status:0})});',
 'page.on("response",res=>{const a=pending.get(res.request());if(a)Object.assign(a,{end:clock(),status:res.status()})});'
].join('\n'));
const nav="await page.goto(base+'#admissions/plans',{waitUntil:'domcontentloaded'});";
insert(nav,nav+'watch.dom=clock();');
insert('const ready=async()=>{await field.waitFor();await inspect()};',[
 'const ready=async()=>{',
 ' watch.ready=clock();watch.shown=false;',
 ' try{await field.waitFor();watch.shown=true}',
 ' finally{watch.end=clock();console.log("STARTUP "+JSON.stringify(watch))}',
 ' await inspect()',
 '};'
].join('\n'));
vm.compileFunction(code,['require','__filename','__dirname','start'],{filename})(require('node:module').createRequire(filename),filename,path.dirname(filename),start);
