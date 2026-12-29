// Real local PostgREST + PostgreSQL and the journey worker with SQLite.
// Only authentication is synthetic. Each browser context starts without admissions data.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {chromium} from 'playwright';
import {startSystemServer} from '../scripts/test/system-server.mjs';
import {tokenFor} from '../scripts/test/api-server.mjs';

const proof=process.env.ADMISSIONS_SESSION_EVIDENCE;
const events=[],problems=[],requests=[];
const origin='http://127.0.0.1:8877';
const key='gaojiu:admissions-profile:1',plans='gaojiu:admissions-plans:1';
let browser;
const tap=(el,w)=>w<600?el.tap():el.click();
const button=(el,name)=>el.getByRole('button',{name,exact:true});
const sheetRows=async page=>{
 const sheet=page.locator('.vs-sheet');
 await sheet.waitFor();await sheet.getByRole('radio',{name:'表格模式'}).check();
 await sheet.locator('.vs-main tbody tr').first().waitFor();
 return sheet.locator('.vs-main tbody').evaluateAll(es=>es.map(g=>[g.rows.length,...[0,1,2,4,5].map(i=>g.rows[0].cells[i].innerText.trim())]));
};
const who=(w,id)=>w+'-'+id;
async function fresh(w,identity,step){
 const ctx=await browser.newContext({hasTouch:w<600,isMobile:w<600,reducedMotion:'reduce',serviceWorkers:'block',viewport:{width:w,height:w<600?852:900}});
 const page=await ctx.newPage();
 page.setDefaultTimeout(14000);
 page.on('pageerror',e=>problems.push([step,e.name]));
 await ctx.route('**/*',route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.origin!==origin){problems.push([step,'external',url.hostname]);return route.abort()}
  if(req.method()==='POST'&&url.pathname==='/api/journey/v4'){
   const msg=req.postDataJSON();
   if(msg.op==='legacy.save'&&[key,plans].includes(msg.key))requests.push([step,msg.key]);
  }
  return route.continue();
 });
 page.on('response',r=>{if(r.status()>=400)problems.push([step,r.status(),new URL(r.url()).pathname])});
 const user='00000000-0000-4000-8000-00000000000'+identity;
 // Local synthetic session, no admissions data are injected into any browser context.
 await page.addInitScript(s=>{
  if(!localStorage.getItem('gaojiu-account-v1'))localStorage.setItem('gaojiu-account-v1',JSON.stringify(s));
 },{access_token:tokenFor(user),refresh_token:'fixture',expires_at:Math.floor(Date.now()/1000)+3600,expires_in:3600,token_type:'bearer',
  user:{id:user,email:identity===1?'a@example.test':'b@example.test',role:'authenticated',aud:'authenticated'}});
 await page.clock.setFixedTime(new Date('2026-12-29T02:00:00Z'));
 const response=(op,k)=>page.waitForResponse(r=>{
  const req=r.request();if(req.method()!=='POST'||r.url()!==origin+'/api/journey/v4')return false;
  const msg=req.postDataJSON();return msg.op===op&&(!k||msg.key===k);
 });
 const read=async go=>{
  const [r]=await Promise.all([response('legacy.read'),go()]);
  assert.equal(r.status(),200);const data=await r.json();
  await page.waitForFunction(()=>window.GaojiuChoices?.status().phase==='synced');
  const found=data.choices.filter(c=>[key,plans].includes(c.choice_key)&&c.value!=null);
  events.push([step,'read',found.map(c=>[c.choice_key,c.revision])]);
  return found;
 };
 const write=async(k,action)=>{
  const [r]=await Promise.all([response('legacy.save',k),action()]);
  assert.equal(r.status(),200);
  const {revision}=await r.json();
  assert.ok(Number.isInteger(revision)&&revision>0);
  const msg=r.request().postDataJSON();
  await page.waitForFunction(()=>window.GaojiuChoices?.status().phase==='synced');
  events.push([step,'write',k,revision]);
  return {choice_key:k,revision,value:msg.value};
 };
 const shot=async label=>{if(proof)await page.screenshot({path:path.join(proof,step+'-'+label+'.png')})};
 const navigate=hash=>read(()=>page.goto(origin+'/#admissions/'+hash,{waitUntil:'domcontentloaded'}));
 return {ctx,page,read,write,navigate,shot};
}
function matchRows(rows,profile,plan){
 assert.equal(rows.length,2);
 for(const item of [profile,plan]){
  const own=rows.filter(v=>v.choice_key===item.choice_key);
  assert.equal(own.length,1);
  assert.equal(own[0].revision,item.revision);
  assert.deepEqual(own[0].value,item.value);
 }
}
async function exercise(w,identity,previous){
 const label=who(w,identity);
 const {ctx,page,read,write,navigate,shot}=await fresh(w,identity,label);
 const otherUser=identity===1?2:1;
 let profile,book;
 try{
  assert.deepEqual(await navigate('profile'),[]);
  const form=page.locator('#ad-profile-form');
  await form.locator('[name=province]').selectOption('湖南');
  await form.locator('[name=year]').selectOption('2026');
  for(const name of ['物理','化学',identity===1?'生物':'地理'])await form.getByRole('checkbox',{name,exact:true}).check();
  await form.locator('[name=score]').fill('600');
  await form.locator('#ei-rank-source').filter({hasText:'18384–18876'}).waitFor();
  assert.equal(await form.locator('[name=rank]').inputValue(),'18876');
  await shot('autofill');
  profile=await write(key,()=>tap(button(form,'保存高考信息'),w));
  assert.deepEqual([profile.value.year,profile.value.score,profile.value.rank,String(profile.value.autoRankYear)],['2026','600','18876','2026']);
  if(previous)assert.notDeepEqual(profile.value,previous.profile.value,'the two accounts must be distinguishable even at the same revision');
  assert.deepEqual(profile.value.subjects,identity===1?['物理','化学','生物']:['物理','化学','地理']);
  events.push([label,'subjects',profile.value.subjects]);
  const search=page.locator('[data-rec-search]');await search.fill('武汉大学 213');
  const card=page.locator('.rec-card').filter({has:page.locator('.rec-expand[data-group="213"]')});
  assert.match((await card.innerText()).replace(/\s/g,''),/最低分606分最低位次16047名比我位次靠前2829名等效分606分等效分差高6分/);
  await tap(card.locator('.rec-expand'),w);
  const dialog=page.getByRole('dialog',{name:'可填专业'});
  await dialog.getByRole('tab',{name:/213/}).waitFor();
  assert.equal(await dialog.getByRole('tab',{name:/107/}).count(),0);
  await tap(button(dialog,'关闭'),w);
  await search.fill('武汉大学');
  await tap(card.locator('.rec-expand'),w);
  await tap(dialog.getByRole('tab',{name:/107/}),w);
  const major=dialog.locator('.md-card').filter({has:button(page,'法学')});
  await major.locator('.md-year[data-year="2025"]').filter({hasText:'2614名'}).waitFor();
  await tap(button(major,'加入志愿表'),w);
  assert.equal(await major.locator('.md-add').getAttribute('aria-pressed'),'true');
  await shot('selected');
  book=await write(plans,()=>tap(button(dialog,'保存志愿'),w));
  const plan=book.value.plans[book.value.activeId];
  const list=Object.values(plan.entries).filter(Boolean);
  assert.equal(list.length,1);
  assert.deepEqual(list.map(e=>[e.groupCode,e.planMajor,e.planId]),[['107','法学','whu-whu-plan-18-2026-da39a3-15']]);
  const check=[[6,'01','4201','武汉大学 [107组]','034','法学']];
  await tap(button(page.locator('.rec-saved'),'查看志愿表'),w);
  assert.deepEqual(await sheetRows(page),check);
  matchRows(await read(()=>page.reload({waitUntil:'domcontentloaded'})),profile,book);
  assert.deepEqual(await sheetRows(page),check);
  await shot('refreshed');
  events.push([label,'original verified',check]);
 }catch(e){await shot('failed').catch(()=>{});throw e}
 finally{await ctx.close()}
 const w2=w===393?1280:393;
 const isolated=await fresh(w2,otherUser,label+'-other');
 try{
  const rows=await isolated.navigate('plans');
  if(identity===1){
   assert.deepEqual(rows,[]);
   await isolated.page.locator('#ad-profile-form').waitFor();
   assert.equal(await isolated.page.locator('.vs-main tbody').count(),0);
   const profile=await isolated.page.evaluate(()=>window.GaojiuAdmissions.getProfile());
   assert.ok(!profile.score&&!profile.province);
  }else{
   matchRows(rows,previous.profile,previous.book);
   const prior=rows.find(r=>r.choice_key===plans);
   assert.ok(prior&&prior.value.activeId!==book.value.activeId);
   assert.notEqual(prior.value.plans[prior.value.activeId].id,book.value.activeId);
   assert.equal(prior.value.plans[book.value.activeId],undefined);
  }
  events.push([label,'isolation verified']);
 }finally{await isolated.ctx.close()}
 const clean=await fresh(w2,identity,label+'-clean');
 try{
  matchRows(await clean.navigate('plans?view=sheet'),profile,book);
  const values=await sheetRows(clean.page);
  assert.deepEqual(values,[[6,'01','4201','武汉大学 [107组]','034','法学']]);
  await clean.shot('sheet');
  events.push([label,'fresh verified',values]);assert.deepEqual(problems,[]);
  console.log('PASS',w,'to',w2,'exact revision, two ordered writes, reload, owner separation, fresh browser, group 107 law 034');
  return {profile,book};
 }catch(e){await clean.shot('failed').catch(()=>{});throw e}
 finally{await clean.ctx.close()}
}
test('signed-in admissions survive refresh and a fresh browser without crossing owners',{timeout:150000},async()=>{
 if(proof)fs.mkdirSync(proof,{recursive:true});
 const service=await startSystemServer();
 try{
  browser=await chromium.launch({channel:'chrome'});
  const first=await exercise(393,1);
  await exercise(1280,2,first);
  assert.equal(events.filter(e=>e[1]==='fresh verified').length,2);
  assert.equal(events.filter(e=>e[1]==='isolation verified').length,2);
  assert.equal(events.filter(e=>e[1]==='write').length,4);
  assert.deepEqual(requests,[['393-1',key],['393-1',plans],['1280-2',key],['1280-2',plans]]);
  assert.deepEqual(problems,[]);
 }finally{
  try{await browser?.close()}finally{await service.stop()}
  if(proof)fs.writeFileSync(path.join(proof,'steps.json'),JSON.stringify({events,requests,problems}));
 }
});
