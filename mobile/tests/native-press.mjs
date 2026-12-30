import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

// Check the event stream from the same offline instrumentation run as the tested APK.
export function verifyNativePress(report){
  const rows=[];
  for(const line of report.split(/\r?\n/)){
    const match=/gaojiuCheckpoint=(before release|after release) (.*)$/.exec(line);
    if(match)rows.push([match[1],JSON.parse(match[2])]);
  }
  assert.deepEqual(rows.map(r=>r[0]),['before release','after release','before release','after release']);
  const {width,height}=rows[0][1];
  assert.ok(Number.isInteger(width)&&width>0&&Number.isInteger(height)&&height>0);
  for(const [index,picker] of [[0,true],[2,false]]){
    const before=rows[index][1],after=rows[index+1][1];
    for(const row of [before,after]){
      assert.equal(row.width,width);
      assert.equal(row.height,height);
      assert.equal(row.picker,picker);
      assert.equal(row.armed,true);
      assert.equal(row.touch,true);
      assert.deepEqual(row.held,picker?{2025:true}:{2024:true,2025:true});
    }
    if(picker)assert.equal(before.law2025,true);
    else assert.equal(before.records,0);
    assert.equal(before.connected,true);
    assert.equal(before.hit,true);
    assert.ok(Number.isFinite(before.now)&&Number.isFinite(before.pressedTop)&&Math.abs(before.now-before.pressedTop)<=1);
    assert.equal(before.clicked,undefined);
    assert.equal(after.clicked,true,'the release snapshot must include the native click');
    assert.equal(before.events.length,2);
    assert.deepEqual(after.events.slice(0,2),before.events);
    const expected=['pointerdown','touchstart','pointerup','click'].map(name=>
      [name,'BUTTON',picker?'md-add':'',name==='touchstart'?null:'touch',true]);
    assert.deepEqual(after.events.map(event=>event.slice(0,5)),expected);
  }
  // The second press must use the original point after the picker has closed.
  const pairs=report.split(/\r?\n/).flatMap(line=>{
    const m=/gaojiuCheckpoint=same coordinates: (.*)$/.exec(line);
    return m?[JSON.parse(m[1])]:[];
  });
  assert.equal(pairs.length,1,'one same-coordinate checkpoint');
  const [pair]=pairs;
  assert.deepEqual(pair.map(e=>e.label),['save','graduate']);
  const [first,second]=pair;
  assert.deepEqual([first.x,first.y],[second.x,second.y]);
  assert.ok(Number.isFinite(first.x)&&Number.isFinite(first.y)&&first.x>=0&&first.x<width&&first.y>=0&&first.y<height);
  for(const click of pair){
    assert.equal(click.trusted,true);
    assert.ok(Array.isArray(click.down));
    assert.deepEqual(click.down.slice(2),['touch',true]);
    assert.ok(Number.isFinite(click.down[0])&&Number.isFinite(click.event)&&click.down[0]<=click.event);
  }
  assert.ok(second.down[0]>first.event,'two separate native presses');
  assert.equal(second.prevented,true);
  return width;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const width=verifyNativePress(readFileSync(process.argv[2],'utf8'));
  console.log('Verified native press and click on both controls at width '+width);
}
