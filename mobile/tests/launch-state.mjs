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
  // Fields may arrive in any order. A status code terminates exactly one bundle.
  const packet=new Map();
  for(const line of report.split(/\r?\n/)){
    const field=/^INSTRUMENTATION_STATUS: ([^=]+)=(.*)$/.exec(line);
    if(field){
      assert.ok(!packet.has(field[1]),'duplicate field '+field[1]);
      packet.set(field[1],field[2]);
      continue;
    }
    if(!line.startsWith('INSTRUMENTATION_STATUS_CODE: '))continue;
    const status=line.slice('INSTRUMENTATION_STATUS_CODE: '.length);
    const method=packet.get('test');
    const launch=packet.get('gaojiuLaunch');
    if(status==='2'){
      assert.ok(current&&(method===undefined||method===current),'progress outside its test');
      if(launch!==undefined){
        assert.ok(!observation,'one launch event required per method');
        // Our Java sender emits launch, asset and checkpoint in separate bundles.
        assert.equal(packet.size,method===undefined?1:2,'mixed launch packet');
        const match=/^accountReady=true windowFocus=true interactive=(true|false) keyguardLocked=(true|false)$/.exec(launch);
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
    packet.clear();
  }
  assert.ok(!current&&!packet.size,'truncated instrumentation packet');
  assert.deepEqual(finished.map(row=>row.name).sort(),expected);
  return finished;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const launches=verifyLaunch(readFileSync(process.argv[2],'utf8'));
  console.log('Verified account and window focus for all four launches',JSON.stringify(launches));
}
