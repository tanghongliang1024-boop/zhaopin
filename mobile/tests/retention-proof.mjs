// Independently validate the AndroidJUnitRunner packets, not just an "OK" substring.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

import {createHash} from 'node:crypto';

const ownerHash=createHash('sha256').update('00000000-0000-4000-8000-000000000001').digest('hex');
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
function verify(report,id,nonce){
  assert.match(nonce,/^[a-f0-9]{32}$/);
  const rows=[],marks=[],packet=new Map(),assetsSeen=new Set();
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
        assetsSeen.add(packet.get('gaojiuAsset'));
        assert.match(packet.get('gaojiuAsset'),/^\/(?:index\.html|mobile\/gate\.js|site-shell\.js|account-ui\.js|jobs\.js|positions\.js|workbook\.js|updates\.js|app\.js)$/);
      }else{
        const value=packet.get('gaojiuCheckpoint')||'';
        const [,which,challenge,phase,data]=/^retain439 (old|new) ([a-f0-9]{32}) (\w+) (.+)$/.exec(value)||[];
        assert.equal(challenge,nonce);
        assert.equal(which,id);
        marks.push(phase);
        rows.push(JSON.parse(data));
      }
    }else{
      assert.equal(packet.get('test'),'retainsSavedChoice');
      assert.deepEqual([...packet.keys()].sort(),['class','current','id','numtests','stream','test']);
      assert.equal(packet.get('class'),cls);
      assert.equal(packet.get('id'),'AndroidJUnitRunner');
      assert.equal(packet.get('current'),'1');
      assert.equal(packet.get('numtests'),'1');
      assert.ok(continued,'missing class-name stream');
      assert.equal(packet.get('stream'),state===0?'':'.');
      assert.ok((state===0 && status==='1') || (state===1 && status==='0'),'failed or duplicate test');
      state++;
    }
    packet.clear();
  }
  for(const required of ['/index.html','/mobile/gate.js','/site-shell.js','/account-ui.js'])
    assert.ok(assetsSeen.has(required),'missing verified progress for '+required);
  assert.equal(state,2);
  assert.equal(packet.size,0);

  assert.deepEqual(marks,['launch','app','start','first','details','grid','end']);
  const [app,start,first,details,grid,end]=rows;
  const old=id==='old';
  assert.deepEqual(Object.keys(app).sort(),['code','installed','name','uid','updated','version']);
  assert.equal(app.name,'com.gaojiu.career');
  assert.equal(app.version,old?'4.1.38':'4.1.39');
  assert.equal(app.code,old?40:41);
  assert.ok([app.installed,app.updated,app.uid].every(n=>Number.isSafeInteger(n)&&n>0));
  assert.ok(app.updated>=app.installed && app.uid>=10000);
  if(old)assert.equal(app.installed,app.updated,'old installation must be fresh');
  deviceBounds(first.device,first.box.width,first.box.height,[375,860]);
  const drug='药学(中外合作办学)';
  const identity={province:'湖南',year:'2026',score:'600',rank:'18876',group:'213',major:drug,adjustment:'服从',position:1};
  for(const [snap,stage] of [[start,'start'],[end,'end']]){
    assert.equal(snap.stage,stage);
    assert.equal(snap.owner,ownerHash,'not the same known fixture');
    assert.deepEqual(snap.identity,identity);
    for(const key of ['plans','profile'])assert.match(snap[key],/^[0-9a-f]{64}$/);
    assert.notEqual(snap.plans,snap.profile);
    const expected=stage==='end'?['tab','expand','detail','grid']:old?['picker','add','save']:[];
    assert.deepEqual(snap.sequence.map(a=>a[0]),expected);
    for(const [label,trace] of snap.sequence)touches(trace,label==='expand'?[first.box.x,first.box.y]:null,first.box.width,first.box.height);
  }
  verifyChooser(start.chooser,old?'服从':'',first.device);
  assert.equal(end.chooser,undefined);
  assert.equal(start.plans,end.plans);
  assert.equal(start.profile,end.profile);
  const {x,y,top,bottom,width,height,header,limit,hit}=first.box;
  assert.ok([x,y,top,bottom,width,height,header,limit].every(Number.isFinite));
  assert.ok(width===375 && height>=720 && height<=860 && x>0 && x<width && header>0 &&
    top>=header-.5 && top<y && y<bottom && Math.abs(y-(top+bottom)/2)<.01 && bottom<=limit+.5 && y<limit && limit<height);
  assert.deepEqual(hit,[true,true,true]);
  assert.equal(first.title,'湖南2026年普通类本科批物理/化学/生物600分位次18876');
  assert.equal(first.capacity,'1/45已填/可填');
  assert.equal(first.facts,'26年招生2人院校代码4201选科要求化');
  assert.equal(first.adjust,'专业服从：服从');
  assert.deepEqual(details,{group:'26年招生2人最低分606分最低位次16047名比我位次靠前2829名等效分606分等效分差高6分',
    major:'26年招生2人最低分—最低位次—比我位次—等效分—等效分差—'});
  const cols=['序号','招生代码','院校名称','院校录取概率','专业代码','专业名称','专业录取概率','招生人数','学制','学费',
    '最低分/最低排名2026','最低分/最低排名2025','最低分/最低排名2024'];
  const cells=['01','4201','武汉大学中外合作[213组]','—','078',drug,'—','2','4年',
    '80000（前3年，第4年按新西兰奥克兰大学当年相关专业收费）','2026·'+drug+'—','2025·'+drug+'—/—','2024·'+drug+'—/—'];
  assert.deepEqual(grid,{cols,cells,slots:6});
  // Project only validated fields. Neither credentials nor raw choices cross this boundary.
  const taps=[...start.sequence,...end.sequence].map(([label,trace])=>[label,trace]);
  return {app,owner:start.owner,device:first.device,profile:start.profile,plans:start.plans,identity,details,grid,
    first:{title:first.title,capacity:first.capacity,facts:first.facts,adjust:first.adjust},
    box:{x,y,top,bottom,width,height,header,limit,hit},taps};
}
export function verifyPair(oldLog,newLog,firstNonce,secondNonce,observedAt=Date.now()){
  assert.ok(Number.isSafeInteger(observedAt) && observedAt>0);
  assert.notEqual(firstNonce,secondNonce);
  const a=verify(oldLog,'old',firstNonce),b=verify(newLog,'new',secondNonce);
  assert.ok(a.app.updated<=observedAt && b.app.updated<=observedAt,'future installation time');
  assert.equal(a.owner,b.owner);
  assert.equal(a.app.uid,b.app.uid);
  assert.equal(a.app.installed,b.app.installed);
  assert.ok(b.app.updated>a.app.updated);
  for(const field of ['profile','plans','identity','first','details','grid'])assert.deepEqual(a[field],b[field],field);
  return {profile:a.profile,plans:a.plans,original:a,upgraded:b};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [, ,oldFile,newFile,n1,n2,oldApk,oldDevice,newApk,newDevice,dest]=process.argv;
  for(const hash of [oldApk,oldDevice,newApk,newDevice])assert.match(hash,/^[a-f0-9]{64}$/);
  assert.equal(oldApk,oldDevice);
  assert.equal(newApk,newDevice);
  assert.notEqual(oldApk,newApk);
  const qa=process.env.GITHUB_SHA;
  assert.match(qa,/^[a-f0-9]{40}$/);
  const result=verifyPair(readFileSync(oldFile,'utf8'),readFileSync(newFile,'utf8'),n1,n2);
  writeFileSync(dest,JSON.stringify({qa,apkType:'ephemeral CI instrumentation',sources:[
    {revision:'fc0e923b615d30c6b6b5508cdd949c4391d26af3',installedSHA256:oldDevice},
    {revision:'44bcae6ff1a80d6419263d16f13779318903032d',installedSHA256:newDevice}
  ],...result},null,2)+'\n',{flag:'wx'});
  console.log('Offline upgrade verified: 4.1.38 (40) -> 4.1.39 (41), full saved profile and sheet digests retained.');
}
