// Independently validate the AndroidJUnitRunner packets, not just an "OK" substring.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

function touches(trace,xy){
  assert.deepEqual(trace.map(a=>a.slice(0,3)),['pointerdown','pointerup','click'].map(t=>[t,true,'touch']));
  for(const event of trace){
    assert.ok(event.length===5 && event.slice(3).every(Number.isFinite));
    if(xy)assert.ok(xy.every((v,i)=>Math.abs(v-event[i+3])<2),'missed unscrolled center');
  }
}
export function verify(report,id){
  assert.match(id,/^(?:[pdu][012]|e[0123])$/);
  const i=Number(id[1]),width=[560,567,568,569][i];
  const [start,end]=({p:[[320,568],[568,320]],d:[[640,360],[640,320]],u:[[640,320],[640,360]],e:[[width,360],[width,320]]})[id[0]];
  const choice=id[0]==='e'?['服从','不服从','不服从','不服从'][i]:['','服从','不服从'][i];
  const rows=[],marks=[],packet=new Map();
  let state=0;
  for(const line of report.split(/\r?\n/)){
    const field=/^INSTRUMENTATION_STATUS: ([^=]+)=(.*)$/.exec(line);
    if(field){
      assert.ok(!packet.has(field[1]),'duplicate packet field');
      packet.set(field[1],field[2]);
      continue;
    }
    if(!line.startsWith('INSTRUMENTATION_STATUS_CODE: '))continue;
    const status=line.slice('INSTRUMENTATION_STATUS_CODE: '.length);
    if(status==='2'){
      assert.equal(state,1);
      assert.equal(packet.size,1);
      if(packet.has('gaojiuLaunch')){
        assert.equal(packet.get('gaojiuLaunch'),'accountReady=true windowFocus=true interactive=true keyguardLocked=false');
        marks.push('launch');
      }else{
        const value=packet.get('gaojiuCheckpoint')||'';
        const [,which,phase,data]=/^native750 (\w+) (\w+) (.+)$/.exec(value)||[];
        assert.equal(which,id);
        marks.push(phase);
        rows.push(JSON.parse(data));
      }
    }else{
      assert.equal(packet.get('test'),'sheetRespectsViewport');
      assert.equal(packet.get('class'),'com.gaojiu.career.OfflineJourneyTest');
      assert.ok((state===0 && status==='1') || (state===1 && status==='0'),'failed or duplicate test');
      if(!state)assert.equal(packet.get('numtests')||'1','1');
      state++;
    }
    packet.clear();
  }
  assert.equal(state,2);
  assert.equal(packet.size,0);
  assert.match(report,/^OK \(1 test\)\r?$/m);
  assert.match(report,/INSTRUMENTATION_CODE: -1\s*$/);
  assert.deepEqual(marks,['launch','before','after','expand','reload','expand']);
  for(const [j,stage,[w,h]] of [[0,'before',start],[1,'after',end],[3,'reload',end]]){
    const r=rows[j];
    assert.equal(r.stage,stage);
    assert.deepEqual(r.css,[w,h,1]);
    assert.deepEqual(r.native,[w,h,w,h]);
    assert.deepEqual(r.resize,j===1?[w,h,true]:null);
    assert.equal(r.choice,choice);
    assert.equal(r.risk,'冲1组100%稳0组0%保0组0%');
    if(w>=640&&h>=360)assert.ok(r.profile===true && r.capacity===true);
    assert.deepEqual(r.hit,[true,true,true]);
    const [x,y]=r.xy,[top,bottom]=r.edges;
    assert.ok([x,y,top,bottom,r.header,r.limit,r.scroll].every(Number.isFinite));
    assert.ok(x>0 && x<w && r.header>0 && top>=r.header-.5 && top<y && y<bottom &&
      Math.abs(y-(top+bottom)/2)<.01 && bottom<=r.limit+.5 && y<r.limit && r.limit<h);
    if(j===0){
      assert.deepEqual(r.upstream.map(([name])=>name),['open 213','add','save','sheet entrance']);
      for(const [,trail] of r.upstream)touches(trail);
    }else{
      const hit=rows[j+1];
      touches(hit.events,r.xy);
      assert.equal(hit.slots,6);
      assert.equal(hit.code,'078');
      assert.equal(hit.unchanged,true);
    }
  }
  return {id,start,end,choice,rows};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [, ,id,source,dest]=process.argv;
  const result=verify(readFileSync(source,'utf8'),id);
  writeFileSync(dest,JSON.stringify(result,null,2)+'\n',{flag:'wx'});
  console.log('Validated real WebView layout change',id,result.start,'to',result.end,'and reload');
}
