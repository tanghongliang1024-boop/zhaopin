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
