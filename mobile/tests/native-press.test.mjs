import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyNativePress} from './native-press.mjs';

function fixture(width){
  return [true,false].flatMap(picker=>{
    const cls=picker?'md-add':'';
    const events=[
      ['pointerdown','BUTTON',cls,'touch',true,100,220],
      ['touchstart','BUTTON',cls,null,true,null,null],
    ];
    const press={armed:true,touch:true,picker,width,height:width===320?592:812,pressedTop:200,now:200.5,
      connected:true,hit:true,records:0,events,held:picker?{2025:true}:{2024:true,2025:true},law2025:picker};
    const after={...press,clicked:true,connected:picker,hit:picker,events:[...events.map(e=>[...e]),
      ['pointerup','BUTTON',cls,'touch',true,100,220],
      ['click','BUTTON',cls,'touch',true,101,220]]};
    return [['before release',press],['after release',after]];
  });
}
function log(rows){
  return rows.map(([label,d])=>'INSTRUMENTATION_STATUS: gaojiuCheckpoint='+label+' '+JSON.stringify(d)).join('\r\n');
}
for(const width of [320,375]){
  test('checks two complete native gestures at width '+width,()=>{
    assert.equal(verifyNativePress('unrelated line\n'+log(fixture(width))+'\nOK (4 tests)'),width);
  });
}
for(const [name,change] of [
  ['no snapshots',r=>r.splice(0)],
  ['partial suite',r=>r.splice(2)],
  ['duplicate suite',r=>r.push(...fixture(375))],
  ['reversed',r=>r.reverse()],
  ['invalid object',r=>{r[0][1]='incomplete'}],
  ['wrong control',r=>{r[0][1].picker=false}],
  ['mixed widths',r=>{r[3][1].width=375}],
  ['missing delayed data',r=>{delete r[2][1].held[2024]}],
  ['missing law rank',r=>{r[0][1].law2025=false}],
  ['still loading',r=>{r[2][1].records=1}],
  ['not native',r=>{r[0][1].touch=false}],
  ['covered button',r=>{r[2][1].hit=false}],
  ['moved while pressed',r=>{r[0][1].now=202}],
  ['released before click',r=>{delete r[1][1].clicked;r[1][1].events.pop()}],
  ['false click',r=>{r[3][1].clicked=false}],
  ['extra click',r=>{r[3][1].events.push(r[3][1].events.at(-1))}],
  ['untrusted click',r=>{r[1][1].events.at(-1)[4]=false}],
  ['wrong button',r=>{r[3][1].events.at(-1)[2]='md-add'}],
  ['mouse up',r=>{r[1][1].events[2][3]='mouse'}],
  ['cancelled',r=>{r[3][1].events[2][0]='pointercancel'}],
  ['wrong order',r=>{r[1][1].events.reverse()}],
  ['different down position',r=>{r[1][1].events[0][5]=104}],
  ['early click',r=>{r[0][1].clicked=true}],
]){
  test('rejects '+name,()=>{
    const rows=fixture(320);
    change(rows);
    assert.throws(()=>verifyNativePress(log(rows)),assert.AssertionError);
  });
}

test('rejects a truncated event record',()=>{
  const rows=log(fixture(320));
  assert.throws(()=>verifyNativePress(rows.slice(0,-1)),SyntaxError);
});
