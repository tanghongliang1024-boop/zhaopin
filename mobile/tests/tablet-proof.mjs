// QA branch only. Strict single AndroidJUnitRunner invocation with the expected run identity.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const fields=(obj,keys)=>assert.deepEqual(Object.keys(obj).sort(),keys.split(' ').sort());
function decode(text){
  assert.ok(text.length<=12288);
  const row=JSON.parse(text);
  const keys=obj=>obj&&typeof obj==='object'?
    (Array.isArray(obj)?0:Object.keys(obj).length)+Object.values(obj).reduce((n,v)=>n+keys(v),0):0;
  const tokens=[...text.matchAll(/"(?:[^"\\]|\\.)*"(\s*:)?/g)].filter(m=>m[1]);
  assert.equal(keys(row),tokens.length,'duplicate JSON key');
  return row;
}
function touches(events,w,h,center){
  assert.deepEqual(events.map(e=>e.slice(0,3)),['pointerdown','pointerup','click'].map(k=>[k,true,'touch']));
  for(const e of events){
    const [x,y]=e.slice(3);
    assert.ok(e.length===5 && [x,y].every(Number.isFinite) && x>=0 && x<w && y>=0 && y<h);
    assert.ok(Math.abs(x-events[0][3])<2 && Math.abs(y-events[0][4])<2);
    if(center)assert.ok(Math.abs(center[0]-x)<2 && Math.abs(center[1]-y)<2);
  }
}
function geometry(r,stage,w,h,dpi,entry){
  const start=stage==='before', reload=stage==='reload', d=dpi/160, pw=w*d, ph=h*d;
  fields(r,'stage css visual native device resize dpi header limit fixed scroll input aligning summary capacity button risk profile filled saved same entry reloaded'+(start?' upstream':''));
  assert.equal(r.stage,stage);
  assert.equal(r.entry,entry);
  assert.deepEqual(r.css,[w,h,d]);
  assert.deepEqual(r.visual,[w,h,1]);
  assert.equal(r.dpi,dpi);
  assert.deepEqual(r.native,[pw,ph,pw,ph]);
  assert.ok(r.device.length===8 && r.device.every(Number.isSafeInteger));
  const [left,top,right,bottom,x,y,u,v]=r.device;
  assert.deepEqual([left,top,right,bottom],[0,0,1664,1856]);
  assert.ok(x>=0 && y>=0 && u<=right && v<=bottom && u-x===pw && v-y===ph);
  assert.deepEqual(r.resize,start||reload?null:[w,h,d,true]);
  assert.equal(r.saved,true);
  assert.equal(r.same,true);
  assert.equal(r.reloaded,reload);
  assert.equal(r.input,0);
  assert.equal(r.aligning,true);
  assert.equal(r.risk,'冲1组100%稳0组0%保0组0%');
  assert.equal(r.profile,'湖南2026年普通类本科批物理/化学/生物600分位次18876');
  assert.equal(r.filled,'1/45已填/可填');
  assert.ok([r.header,r.limit,r.scroll].every(Number.isFinite) && r.scroll>=0);
  assert.equal(r.fixed,w<=760);
  assert.ok(r.header>=36 && r.header<=64);
  if(r.fixed)assert.ok(r.limit>=h-78 && r.limit<=h-52);
  else assert.equal(r.limit,h);
  for(const box of [r.summary,r.capacity,r.button]){
    const [l,t,rr,b]=box;
    assert.ok([l,t,rr,b].every(Number.isFinite) && l>=0 && rr>l && rr<=w+0.5 &&
      t>=r.header-0.5 && b>t+4 && b<=r.limit+0.5);
    assert.deepEqual(box.slice(4),[true,true,true]);
  }
  const boxes=[r.summary,r.capacity,r.button];
  for(let i=0;i<boxes.length;i++){
    const [l,t,rr,b]=boxes[i];
    for(const [x1,y1,x2,y2] of boxes.slice(i+1)){
      assert.ok(rr<=x1 || x2<=l || b<=y1 || y2<=t,'profile, capacity and button must not overlap');
    }
  }
  // Wide layouts use a 124px minimum width and 36px control height.
  // Mobile uses 40px height plus four 15px characters, a 4px gap
  // and an 18px icon (even without the count digit or border).
  const fits=([l,t,rr,b],width,height)=>rr-l>=width-0.5 && b-t>=height-0.5;
  assert.ok(fits(r.button,r.fixed?82:124,r.fixed?40:36),'button below minimum visible size');
  assert.ok(fits(r.capacity,r.fixed?74:95,16) && fits(r.summary,200,17),'implausible profile or count size');
  assert.ok(r.button[1]>=Math.max(r.summary[3],r.capacity[3]),'first action must follow the summary');
  if(start){
    assert.deepEqual(r.upstream.map(([k])=>k),['open 213','add','save','sheet entrance']);
    for(const pair of r.upstream){assert.equal(pair.length,2);touches(pair[1],w,h)}
  }
}
function expand(item,frame){
  fields(item,'events code slots unchanged point');
  const [w,h,scale]=frame.css, [l,t,rr,b]=frame.button;
  const [x,y]=[(l+rr)/2,(t+b)/2], [, , , , left,top,right,bottom]=frame.device;
  assert.equal(item.point.length,2);
  const [a,c]=item.point;
  assert.ok([a,c].every(Number.isFinite) && a>=left && a<right && c>=top && c<bottom);
  assert.ok(Math.abs(left+x*scale-a)<0.1 && Math.abs(top+y*scale-c)<0.1,'physical tap must match unscrolled CSS center');
  touches(item.events,w,h,[x,y]);
  assert.equal(item.slots,6);
  assert.equal(item.code,'078');
  assert.equal(item.unchanged,true);
}
export function verify(report,id,proof){
  assert.match(proof,/^[1-9]\d*-[1-9]\d*-[a-f0-9]{40}$/);
  assert.match(id,/^(?:[wz][0-3]|z4)$/);
  assert.ok(report.length<512000);
  const scaled=id[0]==='z',dpi=scaled?200:160,i=Number(id[1]),entry=i%2?'receipt':'nav';
  const via=[
    [[1024,768],[1280,820]],[[1280,820],[1024,768]],
    [[1040,768],[scaled?1044:1041,768],[1040,768]],[[scaled?764:761,768],[760,768]],
    [[1024,768],[1280,820],[640,360],[820,360],[812,360],[1044,360],[1040,360],[1024,360]]
  ][i];
  const dest=[640,360];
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
  let state=0,continued=false;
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
        // The launch assets precede the source checkpoint. A second complete
        // visit must occur after the first expansion and before the reload sample.
        const initial=marks.length===1 && marks[0]==='launch';
        const fresh=marks.at(-1)==='expand' && !marks.includes('reload');
        assert.ok(initial || fresh,'asset outside a navigation');
        const scope=assetsSeen[fresh?1:0], asset=packet.get('gaojiuAsset');
        assert.ok(['/index.html','/mobile/gate.js','/site-shell.js','/account-ui.js'].includes(asset));
        assert.ok(scope.size || asset==='/index.html','HTML must begin each load');
        assert.ok(!scope.has(asset),'duplicate asset');
        scope.add(asset);
      }else{
        const value=packet.get('gaojiuCheckpoint')||'';
        const [,which,phase,data]=/^tablet770 (\w+) (\w+) (.+)$/.exec(value)||[];
        assert.equal(which,id);
        marks.push(phase);
        rows.push(decode(data));
      }
    }else{
      assert.equal(packet.get('test'),'sheetAcrossBreakpoints');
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

  const beforeAndVia=via.map((_,i)=>i?'via'+i:'before');
  assert.deepEqual(marks,['launch','source',...beforeAndVia,'after','expand','reload','expand']);
  assert.deepEqual(rows[0],{id,proof,dpi});
  for(const [j,[w,h]] of via.entries())geometry(rows[j+1],beforeAndVia[j],w,h,dpi,entry);
  geometry(rows.at(-4),'after',...dest,dpi,entry);
  expand(rows.at(-3),rows.at(-4));
  geometry(rows.at(-2),'reload',...dest,dpi,entry);
  expand(rows.at(-1),rows.at(-2));
  return {id,proof,rows};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  assert.equal(process.argv.length,6);
  const [, ,id,proof,source,dest]=process.argv;
  const result=verify(readFileSync(source,'utf8'),id,proof);
  writeFileSync(dest,JSON.stringify(result,null,2)+'\n',{flag:'wx'});
  console.log('Validated tablet WebView journey',id,proof);
}
