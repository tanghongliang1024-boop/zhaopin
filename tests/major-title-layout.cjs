'use strict';
const assert=require('node:assert/strict');

// Open actual long names around the 800px picker breakpoint, including narrow landscape.
const bit='工科试验班（智能制造与智能车辆菁英班）';
const sizes=[[320,812],[360,640],[375,640],[390,844],[393,852],[412,915],[430,900],[640,360],[800,940],[801,940],[1280,820]];
const cases=sizes.map(([w,h])=>[w,h,{},'source-return-names']);
for(const w of [320,375,1280])cases.push([w,812,{},'source-return-names-law']);

for(const [score,rank,band]of [['600','18876','冲'],['606','16047','稳'],['620','10621','保']])
 cases.push([320,812,{score,rank},'title-band-'+band]);

async function examine(picker,law,touch,shot,singleBand){
 const page=picker.page(),cards=picker.locator('.md-card');
 const count=await cards.count();
 assert.equal(count,singleBand?1:law?4:9);
 const wanted=singleBand?'药学(中外合作办学)':law?'大数据管理与应用':bit;
 const current=cards.filter({has:page.getByRole('button',{name:wanted,exact:true})});
 const inspect=card=>card.evaluate(n=>{
  const viewport=n.closest('.md-body'),button=n.querySelector('.md-name');
  const name=button.querySelector('strong'),badge=n.querySelector('.md-band');
  button.scrollIntoView({block:'center',behavior:'instant'});
  const box=badge.getBoundingClientRect(),pane=viewport.getBoundingClientRect();
  const arrow=button.querySelector('svg').getBoundingClientRect();
  const errors=[];
  const overlap=r=>r.left<box.right&&r.right>box.left&&r.top<box.bottom&&r.bottom>box.top;
  function hit(r,part,label){
   const x=r.left+r.width*part,y=r.top+r.height/2;
   const target=document.elementFromPoint(x,y);
   if(!r.width||!r.height||overlap(r)||!button.contains(target))
    errors.push([label,x,y,target?.closest('.md-band,.md-name')?.className]);
   return {x,y};
  }
  const node=name.firstChild,range=new Range();
  let edge,top;
  for(let i=0;i<node.length;i++){
   range.setStart(node,i);range.setEnd(node,i+1);
   const rect=range.getBoundingClientRect();
   for(const fraction of [.1,.5,.9]){
    const point=hit(rect,fraction,node.data[i]);
    if(top===undefined)top=point.y;
    if(Math.abs(point.y-top)<1)edge=point;
   }
  }
  for(const tag of n.querySelectorAll('.md-tag')){
   if(overlap(tag.getBoundingClientRect()))errors.push(['label',tag.textContent]);
  }
  // Keep each risk label readable as a unit on either side of the responsive breakpoint.
  const risk=badge.dataset.tier,text=badge.firstChild,start=text.data.lastIndexOf(risk);
  if(!risk||start<0)errors.push(['missing group level',badge.textContent]);
  else{
   range.setStart(text,start);range.setEnd(text,start+risk.length);
   const parts=[...range.getClientRects()].filter(r=>r.width);
   if(parts.length!==1||parts[0].left<box.left-1||parts[0].right>box.right+1)
    errors.push(['wrapped or clipped group level',risk,parts.length]);
  }
  if(!box.width||!box.height||box.left<pane.left||box.right>pane.right||
     badge.scrollWidth>badge.clientWidth+1||viewport.scrollWidth>viewport.clientWidth+1)
   errors.push(['overflow',box.left,box.right]);
  const point=hit(arrow,.5,'arrow');
  return {errors,name:node.data,edge,arrow:point,band:badge.innerText.trim()};
 });
 const results=[];
 for(let i=0;i<count;i++)results.push(await inspect(cards.nth(i)));
 const view=await inspect(current);
 await shot('name');
 assert.equal(view.name,wanted);
 if(singleBand)assert.equal(view.band,'组线 '+singleBand);
 else if(!law)assert.equal(view.band,'组线 高风险');
 assert.deepEqual(results.filter(r=>r.errors.length).map(r=>[r.name,r.errors.slice(0,3)]),[]);
 for(const target of ['edge','arrow']){
  const info=await inspect(current);assert.deepEqual(info.errors,[]);
  const {x,y}=info[target];
  if(touch)await page.touchscreen.tap(x,y);else await page.mouse.click(x,y);
  const detail=page.getByRole('dialog',{name:'专业详情',exact:true});
  await detail.waitFor();
  assert.equal(await detail.locator('h4').innerText(),wanted);
  await shot(target);
  await detail.getByRole('button',{name:'关闭',exact:true}).click();
  await detail.waitFor({state:'detached'});
  assert.equal(await picker.locator('.md-add[aria-pressed=true]').count(),0);
 }
}
module.exports={cases,examine};
