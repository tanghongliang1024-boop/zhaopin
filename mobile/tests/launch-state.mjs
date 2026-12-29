import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const expected=['signedOutOfflineVisitorCannotOpenBusinessRoutes','coldLaunchAndNavigateWithNetworkDisabled',
  'offlinePlansShowSourceSeatsCampusAndSeparateDirections','exportsV4CalendarToChosenDocument'].sort();

// A static login heading proves neither SDK startup nor foreground input.
// Match observations to the actual AndroidJUnitRunner start and finish events.
export function verifyLaunch(report){
  const finished=[];
  let current,observation;
  // Fields may arrive in any order. The status code terminates the packet.
  let method,launch;
  for(const line of report.split(/\r?\n/)){
    if(line.startsWith('INSTRUMENTATION_STATUS: test=')){
      assert.equal(method,undefined,'duplicate test field');
      method=line.slice(line.indexOf('=')+1);
    }
    if(line.startsWith('INSTRUMENTATION_STATUS: gaojiuLaunch=')){
      assert.equal(launch,undefined,'duplicate launch field');
      launch=line;
    }
    if(!line.startsWith('INSTRUMENTATION_STATUS_CODE: '))continue;
    const status=line.slice('INSTRUMENTATION_STATUS_CODE: '.length);
    if(status==='2'){
      assert.ok(current&&(method===undefined||method===current),'progress outside its test');
      if(launch!==undefined){
        assert.ok(!observation,'one launch event required per method');
        const match=/^INSTRUMENTATION_STATUS: gaojiuLaunch=accountReady=true windowFocus=true interactive=(true|false) keyguardLocked=(true|false)$/.exec(launch);
        assert.ok(match,'incomplete launch or window not ready: '+current);
        observation={name:current,interactive:match[1]==='true',keyguardLocked:match[2]==='true'};
      }
    }else{
      assert.equal(launch,undefined,'launch must be a progress packet');
      if(status==='1'){
        assert.ok(!current&&expected.includes(method),'unexpected test start');
        current=method;
      }else{
        assert.equal(status,'0','instrumentation did not succeed');
        assert.ok(observation&&current===method,'missing account and focus checks for '+method);
        finished.push(observation);
        current=observation=undefined;
      }
    }
    method=launch=undefined;
  }
  assert.ok(!current&&method===undefined&&launch===undefined,'truncated instrumentation packet');
  assert.deepEqual(finished.map(row=>row.name).sort(),expected);
  return finished;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const launches=verifyLaunch(readFileSync(process.argv[2],'utf8'));
  console.log('Verified account and window focus for all four launches',JSON.stringify(launches));
}
