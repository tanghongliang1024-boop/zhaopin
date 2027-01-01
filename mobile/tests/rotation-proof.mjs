// Independently validate the AndroidJUnitRunner packets, not just an "OK" substring.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

function deviceBounds(device,w,h,screen){
  assert.ok(device.length===8 && device.every(Number.isSafeInteger));
  assert.deepEqual(device.slice(0,4),[0,0,...screen]);
  const [left,top,right,bottom,x,y,u,v]=device;
  assert.ok(x>=left && y>=top && u<=right && v<=bottom && u-x===w && v-y===h);
}
function touches(trace,xy,w,h){
  assert.deepEqual(trace.map(a=>a.slice(0,3)),['pointerdown','pointerup','click'].map(t=>[t,true,'touch']));
  for(const event of trace){
    assert.ok(event.length===5 && event.slice(3).every(Number.isFinite));
    const x=event[3],y=event[4];
    assert.ok(x>=0 && x<w && y>=0 && y<h,'touch outside actual WebView');
    assert.ok(Math.abs(x-trace[0][3])<2 && Math.abs(y-trace[0][4])<2,'discontinuous touch');
    if(xy)assert.ok(xy.every((v,i)=>Math.abs(v-event[i+3])<2),'missed unscrolled center');
  }
}
function verifyChooser(c,choice,device){
  if(!choice){assert.equal(c,undefined);return}
  const index=choice==='服从'?1:2;
  assert.equal(c.frames.length,3);
  for(const f of c.frames){
    assert.deepEqual(f,c.frames[0]);
    assert.deepEqual(f.device,device);
    assert.ok(f.visible===true && f.enabled===true && f.attached===true && f.word===index);
    assert.ok(f.box.length===8 && f.box.every(Number.isSafeInteger));
    const [l,t,r,b,x,y,u,v]=f.box;
    assert.ok(l>=x && t>=y && r<=u && b<=v && l<r && t<b);
    assert.ok(x>=device[0] && y>=device[1] && u<=device[2] && v<=device[3]);
    assert.deepEqual(c.tap,[(l+r)/2,(t+b)/2]);
    for(const state of [f.host,f.layer]){
      assert.ok(state.length===3 && Number.isInteger(state[0]) && Number.isInteger(state[1]) &&
        (state[1]|0)===state[1] && typeof state[2]==='boolean');
    }
    const [mainType,mainFlags,mainFocus]=f.host,[type,flags,focus]=f.layer;
    const panel=type===1000 || type===1002,dialog=type===2 || type===1003;
    const noFocus=8,noTouch=16;
    assert.ok((mainType===1 || mainType===2) && !(mainFlags & (noFocus|noTouch)) && !(flags & noTouch));
    if(flags & noFocus){
      assert.ok(panel && mainFocus && f.webFocus===true && !focus && f.itemFocus===false);
    }else{
      assert.ok((panel || dialog) && !mainFocus && f.webFocus===false && focus && f.itemFocus===true);
    }
  }
  for(const state of [c.before,c.after]){
    assert.equal(state.same,true);
    assert.equal(state.visible,true);
    assert.deepEqual(state.options,['','服从','不服从']);
    assert.ok(state.rect.length===4 && state.rect.every(Number.isFinite));
    const [left,top,right,bottom]=state.rect;
    assert.ok(left>=0 && top>=0 && left<right && top<bottom && right<=device[6]-device[4] && bottom<=device[7]-device[5]);
  }
  assert.equal(c.before.index,0);
  assert.deepEqual(c.before.events,[]);
  assert.equal(c.after.index,index);
  assert.deepEqual(c.after.events,[['input',true,index],['change',true,index]]);
}
export function verify(report,id){
  assert.match(id,/^(?:[pdu][012]|e[0123])$/);
  const i=Number(id[1]),width=[560,567,568,569][i];
  const [start,end]=({p:[[320,568],[568,320]],d:[[640,360],[640,320]],u:[[640,320],[640,360]],e:[[width,360],[width,320]]})[id[0]];
  const choice=id[0]==='e'?['服从','不服从','不服从','不服从'][i]:['','服从','不服从'][i];
  const rows=[],marks=[],packet=new Map();
  const assetsSeen=[new Set(),new Set()];
  const cls='com.gaojiu.career.OfflineJourneyTest';
  const lines=report.split(/\r?\n/);
  const result=lines.indexOf('INSTRUMENTATION_RESULT: stream=');
  assert.ok(result>0,'missing result');
  const tail=lines.slice(result+1).filter(line=>line!=='');
  assert.equal(tail.length,3,'expected exactly one JUnit result');
  assert.match(tail[0],/^Time: \d+(?:\.\d+)?$/);
  assert.deepEqual(tail.slice(1),['OK (1 test)','INSTRUMENTATION_CODE: -1']);
  let state=0,assets=0,continued=false;
  for(const line of lines.slice(0,result)){
    const field=/^INSTRUMENTATION_STATUS: ([^=]+)=(.*)$/.exec(line);
    if(field){
      assert.ok(!packet.has(field[1]),'duplicate packet field');
      packet.set(field[1],field[2]);
      continue;
    }
    // AndroidJUnitRunner emits the class name on the next line of the first stream.
    if(line===cls+':'){
      assert.ok(!state && !continued && packet.get('stream')==='');
      continued=true;
      continue;
    }
    assert.ok(line.startsWith('INSTRUMENTATION_STATUS_CODE: '),'unexpected status line');
    const status=line.slice('INSTRUMENTATION_STATUS_CODE: '.length);
    if(status==='2'){
      assert.equal(state,1);
      assert.equal(packet.size,1);
      if(packet.has('gaojiuLaunch')){
        assert.equal(packet.get('gaojiuLaunch'),'accountReady=true windowFocus=true interactive=true keyguardLocked=false');
        marks.push('launch');
      }else if(packet.has('gaojiuAsset')){
        // VerifiedFixture traces at most 36 local assets, in separate status-2 packets.
        assert.ok(marks[0]==='launch' && ++assets<=36);
        assetsSeen[marks.includes('expand')?1:0].add(packet.get('gaojiuAsset'));
        assert.match(packet.get('gaojiuAsset'),/^\/(?:index\.html|mobile\/gate\.js|site-shell\.js|account-ui\.js|jobs\.js|positions\.js|workbook\.js|updates\.js|app\.js)$/);
      }else{
        const value=packet.get('gaojiuCheckpoint')||'';
        const [,which,phase,data]=/^native750 (\w+) (\w+) (.+)$/.exec(value)||[];
        assert.equal(which,id);
        marks.push(phase);
        rows.push(JSON.parse(data));
      }
    }else{
      assert.equal(packet.get('test'),'sheetRespectsViewport');
      assert.deepEqual([...packet.keys()].sort(),['class','current','id','numtests','stream','test']);
      assert.equal(packet.get('class'),cls);
      assert.equal(packet.get('id'),'AndroidJUnitRunner');
      assert.equal(packet.get('current'),'1');
      assert.equal(packet.get('numtests'),'1');
      assert.ok(continued,'missing runner stream');
      assert.equal(packet.get('stream'),state===0?'':'.');
      assert.ok((state===0 && status==='1') || (state===1 && status==='0'),'failed or duplicate test');
      state++;
    }
    packet.clear();
  }
  for(const scope of assetsSeen)
    for(const required of ['/index.html','/mobile/gate.js','/site-shell.js','/account-ui.js'])assert.ok(scope.has(required),'required asset was not observed');
  assert.equal(state,2);
  assert.equal(packet.size,0);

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
    deviceBounds(r.device,w,h,[760,1024]);
    verifyChooser(r.chooser,j===0?choice:'',r.device);
    if(j===0){
      assert.deepEqual(r.upstream.map(([name])=>name),['open 213','add','save','sheet entrance']);
      for(const [,trail] of r.upstream)touches(trail,null,w,h);
    }else{
      const hit=rows[j+1];
      touches(hit.events,r.xy,w,h);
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
