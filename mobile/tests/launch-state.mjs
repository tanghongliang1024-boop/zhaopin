import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const expected=['signedOutOfflineVisitorCannotOpenBusinessRoutes','coldLaunchAndNavigateWithNetworkDisabled',
  'offlinePlansShowSourceSeatsCampusAndSeparateDirections','exportsV4CalendarToChosenDocument'].sort();

// A static login heading proves neither SDK startup nor foreground input.
// Match observations to the actual AndroidJUnitRunner start and finish events.
export function verifyLaunch(report){
  const finished=[];
  let current='',method='',observation;
  for(const line of report.split(/\r?\n/)){
    if(line.startsWith('INSTRUMENTATION_STATUS: test='))method=line.slice(line.indexOf('=')+1);
    if(line.startsWith('INSTRUMENTATION_STATUS: gaojiuLaunch=')){
      assert.ok(current&&!observation,'one launch event required per method');
      const match=/^INSTRUMENTATION_STATUS: gaojiuLaunch=accountReady=true windowFocus=true interactive=(true|false) keyguardLocked=(true|false)$/.exec(line);
      assert.ok(match,'incomplete launch or window not ready: '+current);
      observation={name:current,interactive:match[1]==='true',keyguardLocked:match[2]==='true'};
    }
    if(!line.startsWith('INSTRUMENTATION_STATUS_CODE: '))continue;
    const status=line.slice('INSTRUMENTATION_STATUS_CODE: '.length);
    if(status==='1'){
      assert.ok(!current&&expected.includes(method),'unexpected test start');
      current=method;
    }else if(status==='0'){
      assert.ok(observation&&current===method,'missing account and focus checks for '+method);
      finished.push(observation);
      current='';observation=undefined;
    }else assert.equal(status,'2','instrumentation did not succeed');
    method='';
  }
  assert.ok(!current&&!method);
  assert.deepEqual(finished.map(row=>row.name).sort(),expected);
  return finished;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const launches=verifyLaunch(readFileSync(process.argv[2],'utf8'));
  console.log('Verified account and window focus for all four launches',JSON.stringify(launches));
}
