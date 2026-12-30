'use strict';
const assert=require('node:assert/strict');
const conflicts=[[320,301],[320,320],[320,340],[360,320],[360,360],[375,320],[412,340],[479,320],[375,667],[1280,820]];
const cases=[
 ...conflicts.map(([w,h])=>[w,h,'conflict']),
 ...[[320,568],[375,667],[390,844],[768,1024]].map(([w,h])=>[w,h,'immediate']),
 [320,568,'manual'],[1280,820,'manual'],
 [320,300,'short'],[360,255,'short'],[740,280,'short']
];

async function reopen({action,page,form,field,profile,steps,inspect,shot}){
 const input=field(action==='manual'?'rank':'score');
 await input.focus();
 await page.keyboard.press('Control+a');
 await page.keyboard.type(action==='manual'?'45':'601');
 if(action==='immediate')await form.locator('.exam-range').filter({hasText:'18383'}).waitFor();
 assert.equal(await input.inputValue(),action==='manual'?'45':'601');
 // Model the user returning while the old URL change is still queued. Use
 // the native Esc event and the application's own cancel/blur handlers.
 await form.evaluate(d=>{
  const before=location.hash;
  d.addEventListener('cancel',e=>{
   window.__cancelledExam={trusted:e.isTrusted,closed:!d.open,route:location.hash};
   const origin=location.href;
   const returned=e=>{
    if(e.oldURL!==origin || new URL(e.newURL).hash!==before)return;
    window.__examReturned=true;
    removeEventListener('hashchange',returned);
   };
   addEventListener('hashchange',returned);
   location.hash=before;
  },{once:true});
 });
 await page.keyboard.press('Escape');
 const event=await page.evaluate(()=>window.__cancelledExam);
 steps.push({stage:'cancel',event});
 assert.deepEqual(event,{trusted:true,closed:true,route:'#admissions'});
 await page.waitForFunction(()=>window.__examReturned===true);
 await form.waitFor();
 await form.locator('.exam-range').filter({hasText:/2026 年.*(18876|18383)/}).waitFor();
 await inspect('quick return');await shot('reopened');
 assert.deepEqual(await page.evaluate(()=>GaojiuAdmissions.getProfile()),profile);
 assert.equal(await field('score').inputValue(),'600');
 assert.equal(await field('rank').inputValue(),'18876');
 assert.equal(await field('rank').getAttribute('data-manual'),null);
 assert.equal(await field('rank').getAttribute('data-auto-year'),'2026');
}

async function target(button){
 return button.evaluate(n=>{
  const r=n.getBoundingClientRect();
  const hit=[3,r.width/2,r.width-3].every(x=>[3,r.height/2,r.height-3].every(y=>
   n.contains(document.elementFromPoint(r.x+x,r.y+y))));
  return {x:r.x+r.width/2,y:r.y+r.height/2,hit,w:r.width,h:r.height};
 });
}
async function stale({base,ctx,site,page,form,field,inspect,shot,steps,point,watch,clock}){
 const other=await ctx.newPage();
 other.setDefaultTimeout(site?45000:8500);
 watch(other);
 await other.clock.setFixedTime(clock);
 await other.goto(base+'#admissions/profile',{waitUntil:'domcontentloaded'});
 const editor=other.locator('dialog.exam-dialog[open]');
 await editor.locator('.exam-range').filter({hasText:'18876'}).waitFor();
 await field('score').fill('602');
 await form.locator('summary').click();await field('scoreMode').waitFor();
 await editor.locator('[name=score]').fill('601');
 await editor.locator('.exam-range').filter({hasText:'18383'}).waitFor();
 await editor.getByRole('button',{name:'保存高考信息',exact:true}).click();
 await other.waitForURL('**/#admissions/plans');
 const load=form.getByRole('button',{name:'放弃草稿并载入最新信息',exact:true});
 await load.waitFor();
 assert.equal(await field('score').inputValue(),'602');
 assert.equal(await page.evaluate(()=>GaojiuAdmissions.getProfile().score),'601');
 const status=await form.evaluate(d=>{
  const controls=[...d.querySelectorAll('footer button')];
  const alert=d.querySelector('[role=alert]'),fields=d.querySelector('.ei-fields');
  return {text:alert.textContent,complete:alert.scrollHeight<=alert.clientHeight,
   fields:fields.clientHeight,disabled:controls.map(n=>n.disabled),cursors:controls.map(n=>getComputedStyle(n).cursor)};
 });
 const button=await target(load);
 steps.push({stage:'stale',button,status});
 await shot('stale');
 assert.match(status.text,/高考信息已更新/);
 assert.deepEqual(status.disabled,[true,true,true]);
 assert(button.hit&&status.complete,'reload action and message must be fully reachable');
 assert(status.fields>40,'room to review at least one field');
 assert.deepEqual(status.cursors,['not-allowed','not-allowed','not-allowed']);
 await point(button);
 await form.locator('.exam-range').filter({hasText:/2026 年.*18383/}).waitFor();
 assert.equal(await field('score').inputValue(),'601');
 assert.equal(await field('rank').inputValue(),'18383');
 assert.equal(await form.locator('footer button:disabled').count(),0);
 await inspect('reloaded');await shot('reloaded');
}

// Below the compact-height boundary the entire dialog scrolls. Every
// control must remain reachable even with the software keyboard taking space.
async function short({form,field,page,shot,steps,point}){
 const locate=async(n,name)=>{
  await n.scrollIntoViewIfNeeded();
  const button=await target(n);
  steps.push({stage:name,button});
  assert(button.hit,name+' is clipped after scrolling');
  return button;
 };
 await field('score').fill('601');
 await form.locator('.exam-range').filter({hasText:'18383'}).waitFor();
 const more=form.locator('summary');
 await point(await locate(more,'more'));
 await field('scoreMode').waitFor();
 await locate(field('scoreMode'),'mode');
 for(const name of ['保存高考信息','定制方案 一键生成专属志愿','模拟填报']){
  await locate(form.getByRole('button',{name,exact:true}),name);
 }
 await shot('bottom');
 const button=await locate(form.getByRole('button',{name:'关闭',exact:true}),'close');
 await shot('top');await point(button);
 await form.waitFor({state:'hidden'});
 assert.equal(await page.evaluate(()=>GaojiuAdmissions.getProfile().score),'600');
}
module.exports={cases,handlers:{immediate:reopen,manual:reopen,conflict:stale,short}};
