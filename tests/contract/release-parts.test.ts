import {describe, expect, it} from 'vitest';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

// Only record the real release runner's child-process commands. CI runs the programs themselves.
const driver = `
import cp from 'node:child_process';
import {EventEmitter} from 'node:events';
import {syncBuiltinESMExports} from 'node:module';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
const commands=[],outputs=[],log=[];
const original=cp.spawn;
cp.spawn=(exe,args)=>{
 if(exe!==process.execPath)throw Error('expected a Node command');
 commands.push(args.join(' '));
 const child=new EventEmitter();
 process.nextTick(()=>child.emit('exit',args[0]===process.env.FAIL_COMMAND?1:0));
 return child;
};
fs.appendFileSync=(path,line)=>{
 if(path!=='receipt-fixture')throw Error('unexpected file');
 outputs.push(line.trim());
};
syncBuiltinESMExports();
const print=console.log;
console.log=x=>log.push(x);
let error='';
try {await import(pathToFileURL(process.argv[2]).href)}
catch(e){error=e.message;process.exitCode=1}
finally{cp.spawn=original;print(JSON.stringify({commands,outputs,log,error}))}
`;
const sha='1234567890abcdef1234567890abcdef12345678';
const script=fileURLToPath(new URL('../../scripts/test/release.mjs',import.meta.url));
type Options={full?:boolean;part?:string;application?:string;interactions?:string;sha?:string;run?:string;fail?:string};
const run=({part='',full=false,application='',interactions='',sha:version=sha,run:id='12345678',fail=''}:Options)=>{
 const res=spawnSync(process.execPath,['--input-type=module','-',script,...(full?['--full']:[])],{
  encoding:'utf8',input:driver,timeout:10_000,windowsHide:true,
  env:{...process.env,GITHUB_SHA:version,GITHUB_RUN_ID:id,GITHUB_OUTPUT:'receipt-fixture',
   RELEASE_PART:part,APPLICATION_RECEIPT:application,INTERACTIONS_RECEIPT:interactions,FAIL_COMMAND:fail}
 });
 if(res.error)throw res.error;
 expect(res.status).not.toBeNull();
 const result=JSON.parse(res.stdout) as {commands:string[];outputs:string[];log:string[];error:string};
 const passed=result.log.some(s=>s.startsWith('Pilot regression checks passed.')||s.startsWith('V4 functional release checks passed.'));
 return {...result,status:res.status,passed};
};
const receipt=(r:ReturnType<typeof run>)=>{
 expect(r.status).toBe(0);expect(r.passed).toBe(false);
 expect(r.outputs).toHaveLength(1);expect(r.outputs[0]).toMatch(/^receipt=[0-9a-f]{64}$/);
 return r.outputs[0]!.slice(8);
};
const staticCommands=['tests/simulation-filters.cjs','tests/major-reading.cjs','tests/major-late-order.cjs',
 'tests/dialog-space.cjs','tests/result-press.cjs','tests/result-press.cjs --departures','tests/result-pages.cjs'];
describe('release checks for simulated admissions',()=>{
 for(const full of [false,true]){
  it('partitions the exact original commands once, with no isolated pass ('+(full?'full':'pilot')+')',()=>{
   const complete=run({full}),app=run({full,part:'application'}),ui=run({full,part:'interactions'});
   expect(complete.status).toBe(0);expect(complete.passed).toBe(true);
   expect(complete.outputs).toEqual([]);
   expect(complete.commands).toHaveLength(full?54:53);
   const rank=app.commands.indexOf('tests/score-rank.cjs');
   expect(rank).toBeGreaterThanOrEqual(0);
   expect(app.commands.slice(rank,rank+3)).toEqual([
    'tests/score-rank.cjs','tests/simulation-index.cjs','tests/rank-entry.cjs',
   ]);
   expect(new Set(complete.commands).size).toBe(complete.commands.length);
   expect(ui.commands).toEqual([...staticCommands,...(full?['tests/result-pages.cjs --deep']:[])]);
   expect(app.commands).toEqual(complete.commands.filter(c=>!ui.commands.includes(c)));
   expect([...app.commands,...ui.commands].sort()).toEqual([...complete.commands].sort());
   expect(app.commands).toContain('--test tests/admissions-session.test.mjs');
   expect(app.commands.some(c=>c.startsWith('--test ')&&c.split(' ').includes('tests/portal-56.test.mjs'))).toBe(true);
   const merged=run({full,part:'verify',application:receipt(app),interactions:receipt(ui)});
   expect(merged.commands).toEqual([]);expect(merged.status).toBe(0);expect(merged.passed).toBe(true);
  });
 }
 it('rejects missing, duplicated, wrong mode, wrong run or stale revision receipts',()=>{
  const application=receipt(run({part:'application'})),interactions=receipt(run({part:'interactions'}));
  for(const patch of [{application:''},{interactions:''},{interactions:application},{application:interactions},
   {application:interactions,interactions:application},{full:true},{run:'222'},{sha:'0'.repeat(40)}]){
   const r=run({application,interactions,part:'verify',...patch});
   expect(r.status).toBe(1);expect(r.passed).toBe(false);expect(r.outputs).toEqual([]);
  }
 });
 it('keeps the failing command, stops that process and issues no success record',()=>{
  for(const [part,fail] of [['interactions','tests/result-press.cjs'],['application','scripts/test/architecture.mjs'],
   ['application','tests/simulation-index.cjs']]as const){
   const result=run({part,fail});expect(result.status).toBe(1);
   expect(result.commands.at(-1)).toBe(fail);expect(result.outputs).toEqual([]);expect(result.passed).toBe(false);
  }
 });
 it('does not fall back to the default for invalid parts or missing identities',()=>{
  for(const opts of [{part:'unrecognized'},{part:'interactions',sha:''},{part:'application',run:''}]){
   const r=run(opts);expect(r.status).toBe(1);expect(r.passed).toBe(false);expect(r.commands).toEqual([]);
   expect(r.outputs).toEqual([]);
  }
 });
});
