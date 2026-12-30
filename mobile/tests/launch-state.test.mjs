import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyLaunch} from './launch-state.mjs';

const cases=['signedOutOfflineVisitorCannotOpenBusinessRoutes','coldLaunchAndNavigateWithNetworkDisabled',
  'offlinePlansShowSourceSeatsCampusAndSeparateDirections','exportsV4CalendarToChosenDocument'];
const row='INSTRUMENTATION_STATUS: gaojiuLaunch=accountReady=true windowFocus=true interactive=true keyguardLocked=false';
function log(tests=cases){
  return tests.map(name=>[
    'INSTRUMENTATION_STATUS: test='+name,
    'INSTRUMENTATION_STATUS_CODE: 1',
    row,'INSTRUMENTATION_STATUS_CODE: 2',
    'INSTRUMENTATION_STATUS: test='+name,
    'INSTRUMENTATION_STATUS_CODE: 0'
  ].join('\r\n')).join('\r\n');
}
test('four independent startup checks, any method order',()=>{
  assert.equal(verifyLaunch(log([...cases].reverse())).length,4);
});
for(const [reason,text] of [
  ['empty report',''],
  ['no launch observation',log().replace(row,'')],
  ['repeat in one case',log().replace(row,row+'\r\n'+row)],
  ['duplicate in place of a different case',log([cases[0],cases[1],cases[2],cases[2]])],
  ['failed case',log().replace('STATUS_CODE: 0','STATUS_CODE: -2')],
  ['different method at finish',log().replace(cases[0],cases[1])],
  ['focus absent',log().replace('windowFocus=true','windowFocus=false')],
  ['account unavailable',log().replace('accountReady=true','accountReady=false')],
  ['power state missing',log().replace('interactive=true','')],
  ['keyguard state missing',log().replace('keyguardLocked=false','')],
  ['report before method start',row+'\r\n'+log()],
  ['truncated ending',log().slice(0,-4)]
])test('reject '+reason,()=>assert.throws(()=>verifyLaunch(text)));

const method='INSTRUMENTATION_STATUS: test=';
const progress='INSTRUMENTATION_STATUS_CODE: 2';
const first=method+cases[0],other=method+cases[1];
test('named launch packet, other progress and device diagnostics survive LF and CRLF',()=>{
  const report=log().replace(row,'INSTRUMENTATION_STATUS: gaojiuCheckpoint=unrelated\r\n'+progress+'\r\n'+first+'\r\n'+row)
    .replace('interactive=true keyguardLocked=false','interactive=false keyguardLocked=true');
  for(const text of [report,report.replaceAll('\r','')]){
    assert.deepEqual(verifyLaunch(text),cases.map((name,i)=>({name,interactive:i!==0,keyguardLocked:i===0})));
  }
});
for(const [reason,text] of [
  ['conflicting test before launch',log().replace(row,other+'\r\n'+row)],
  ['conflicting test after launch',log().replace(row,row+'\r\n'+other)],
  ['duplicate test at start',log().replace(first,other+'\r\n'+first)],
  ['duplicate test at finish',log().replace(progress,progress+'\r\n'+other)],
  ['repeated same test in launch packet',log().replace(row,first+'\r\n'+first+'\r\n'+row)],
  ['missing launch packet delimiter',log().replace(progress,'')],
  ['launch buried in finish packet',log().replace(row+'\r\n'+progress+'\r\n'+first,first+'\r\n'+row)],
  ['no progress codes',log().replaceAll(progress,'')],
  ['orphan progress after final case',log()+'\r\n'+progress],
  ['trailing test without code',log()+'\r\n'+other],
  ['trailing launch without code',log()+'\r\n'+row],
  ['second completed launch packet',log().replace(progress,progress+'\r\n'+row+'\r\n'+progress)],
  ['empty named method at launch',log().replace(row,method+'\r\n'+row)],
  ['test in wrong progress packet',log().replace(row,other+'\r\n'+progress+'\r\n'+row)]
])test('reject '+reason,()=>{assert.notEqual(text,log());assert.throws(()=>verifyLaunch(text));});

for(const adjacent of ['gaojiuAsset=/index.html','gaojiuCheckpoint=grade selector ready']){
  const packet='INSTRUMENTATION_STATUS: '+adjacent;
  test('separate '+adjacent+' cannot provide a missing delimiter',()=>{
    const valid=log().replace(row,row+'\r\n'+progress+'\r\n'+packet);
    assert.equal(verifyLaunch(valid).length,4);
    assert.throws(()=>verifyLaunch(valid.replace(progress+'\r\n','')));
  });
  test('separate '+adjacent+' before launch requires own delimiter',()=>{
    assert.throws(()=>verifyLaunch(log().replace(row,packet+'\r\n'+row)));
  });
}
