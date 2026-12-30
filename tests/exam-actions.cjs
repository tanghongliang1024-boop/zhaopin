'use strict';
// Check the initial hit area before any locator can scroll buttons into view.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const reportFailure=require('./report-admissions-failure.cjs');
const recovery=require('./exam-recovery.cjs');
const screens=[[320,568],[320,640],[360,640],[375,667],[375,812],[390,844],[640,360],[1280,820]];
const cases=[
 ...screens.map(([w,h])=>[w,h,'start']),
 ...[[320,568],[375,667],[640,360]].flatMap(([w,h])=>['save','custom','invalid','cancel','keys','art','artPublished','recover','vocational','rotate'].map(a=>[w,h,a])),
 ...recovery.cases
];
const mobile=w=>w<760;
const submit=['保存高考信息','定制方案','模拟填报'];
async function run(browser,{site,evidence},[width,height,action]){
 const key=width+'x'+height+'-'+action,root=width===1280?'.':'dist';
 const base=site||'http://exam-actions.test/',dir=evidence&&evidence+'-actions';
 if(dir)fs.mkdirSync(dir,{recursive:true});
 const year=['custom','artPublished'].includes(action)?'2026':action==='conflict'?'2028':'2029',fresh=action==='invalid';
 const profile={province:'湖南',year,batch:'本科批',examType:'普通类',track:'新高考选科',subjects:['物理','化学','生物'],score:'600',scoreMode:'estimate',rank:''};
 const storageState=fresh?undefined:{cookies:[],origins:[{
  origin:new URL(base).origin,localStorage:[{name:'gaojiu:admissions-profile:1',value:JSON.stringify(profile)}]
 }]};
 const ctx=await browser.newContext({storageState,viewport:{width,height},hasTouch:mobile(width),isMobile:mobile(width),serviceWorkers:'block',reducedMotion:'reduce'});
 const page=await ctx.newPage(),errors=[],steps=[];
 page.setDefaultTimeout(site?45000:8500);
 const shot=stage=>dir?page.screenshot({path:path.join(dir,key+'-'+stage+'.png')}):Promise.resolve();
 const point=({x,y})=>mobile(width)?page.touchscreen.tap(x,y):page.mouse.click(x,y);
 const clock=new Date('2026-12-29T01:00:00Z');
 const form=page.locator('dialog.exam-dialog[open]');
 const field=n=>form.locator('[name="'+n+'"]');
 async function inspect(stage){
  const proof=await form.evaluate(d=>{
   const clip=d.getBoundingClientRect();
   const view=n=>{
    const r=n.getBoundingClientRect();
    const point=(x,y)=>n.contains(document.elementFromPoint(r.x+x,r.y+y));
    const hit=[[r.width/2,r.height/2],[5,r.height/2],[r.width-5,r.height/2],[r.width/2,5],[r.width/2,r.height-5]].every(([x,y])=>point(x,y));
    return {label:n.getAttribute('aria-label')||n.firstChild.textContent,hidden:n.hidden,hit,x:r.x+r.width/2,y:r.y+r.height/2,w:r.width,h:r.height,
     inside:r.top>=Math.max(0,clip.top)&&r.bottom<=Math.min(innerHeight,clip.bottom)&&r.left>=Math.max(0,clip.left)&&r.right<=Math.min(innerWidth,clip.right)};
   };
   return {buttons:[...d.querySelectorAll('[data-exam-close],footer button')].map(view),
    fits:[d,...d.querySelectorAll('form')].every(n=>n.scrollWidth<=n.clientWidth),top:d.scrollTop};
  });
  steps.push({stage,...proof});
  assert.deepEqual(proof.buttons.map(b=>b.label),['关闭',...submit]);
  const noCustom=fresh||(action==='vocational'&&stage!=='initial')||(action.startsWith('art')&&stage==='after scrolling');
  assert.deepEqual(proof.buttons.map(b=>b.hidden),[false,false,noCustom,false]);
  assert.equal(proof.top,0,'dialog moved instead of fields scrolling');
  assert(proof.fits,'horizontal overflow');
  for(const b of proof.buttons){
   if(b.hidden){assert.equal(b.w,0);continue}
   assert(b.inside&&b.hit,stage+' cannot reach '+b.label+' without scrolling');
  }
  return proof.buttons;
 }
 async function tapButton(index,stage){
  const items=await inspect(stage),{x,y}=items[index];
  await form.locator('[data-exam-close],footer button').nth(index).evaluate(n=>{
   delete window.__examAction;
   n.addEventListener('click',e=>{window.__examAction={trusted:e.isTrusted,name:n.name,where:n.type}},{once:true});
  });
  await point({x,y});
  const event=await page.evaluate(()=>window.__examAction);
  assert.deepEqual(event,{trusted:true,name:['','','custom','start'][index],where:index?'submit':'button'});
  steps.push({stage:'tap',index,event});
 }
 async function reveal(control){
  await control.scrollIntoViewIfNeeded();
  await page.waitForFunction(n=>{
   const r=n.getBoundingClientRect();
   return n.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
  },await control.elementHandle());
 }
 function watch(tab){
  tab.on('pageerror',e=>errors.push(e.message));
  tab.on('requestfailed',r=>errors.push(new URL(r.url()).pathname));
  tab.on('response',r=>{if(r.status()>=400)errors.push([new URL(r.url()).pathname,r.status()])});
 }
 try{
  watch(page);
  await ctx.route('**/*',r=>{
   const req=r.request(),u=new URL(req.url());
   if(!req.url().startsWith(base)||req.method()!=='GET'){errors.push('unexpected request');return r.abort()}
   if(site)return r.continue();
   return r.fulfill({path:path.join(root,u.pathname.slice(1)||'index.html')});
  });
  await page.clock.setFixedTime(clock);
  await page.goto(base+'#admissions/profile',{waitUntil:'domcontentloaded'});
  await form.waitFor();
  if(!fresh){
   await form.locator('.exam-range').filter({hasText:/2026 年.*18384.*18876/}).waitFor();
   assert.equal(await field('rank').inputValue(),'18876');
   assert.equal(await field('year').locator('option:checked').innerText(),year==='2029'?'高一2029年高考':year==='2028'?'高二2028年高考':'往届2026年高考');
  }
  await shot('initial');
  if(action!=='short')await inspect('initial');
  if(recovery.handlers[action]){
   await recovery.handlers[action]({action,site,base,profile,page,form,ctx,field,point,steps,shot,inspect,watch,clock});
  }else if(fresh){
   await tapButton(3,'missing region');
   const alert=form.getByRole('alert').filter({hasText:'请选择生源省份与高考年份。'});
   await alert.waitFor();
   assert(await alert.evaluate(n=>{
    const r=n.getBoundingClientRect();return r.height>0&&r.y>=0&&r.bottom<=innerHeight&&n.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
   }),'validation message visible');
   await inspect('validation');await shot('validation');
   assert.equal(await page.evaluate(()=>localStorage.getItem('gaojiu:admissions-profile:1')),null);
  }else if(action==='keys'){
   const more=form.locator('.ei-more summary');
   await reveal(more);await more.focus();await page.keyboard.press('Enter');
   await field('track').waitFor();
   const order=['track','scoreMode','','custom','start'];
   for(const name of order){
    await page.keyboard.press('Tab');
    const focused=await page.evaluate(()=>{
     const n=document.activeElement,r=n.getBoundingClientRect();
     return [n.name,n.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))];
    });
    assert.deepEqual(focused,[name,true]);
   }
   await inspect('keyboard');await shot('keyboard');
   await page.keyboard.press('Escape');await form.waitFor({state:'hidden'});
  }else if(action==='cancel'||action.startsWith('art')){
   if(action.startsWith('art')){
    await form.getByText('艺术类',{exact:true}).tap();
    await field('culture').fill('500');await field('artScore').fill('220');
    assert.equal(await field('combined').inputValue(),year==='2026'?'304.0':'');
   }else await field('score').fill('599');
   const more=form.locator('.ei-more summary');
   await more.tap();
   await reveal(field('scoreMode'));
   await shot('bottom');await tapButton(0,'after scrolling');
   await form.waitFor({state:'hidden'});
   const kept=await page.evaluate(()=>JSON.parse(localStorage.getItem('gaojiu:admissions-profile:1')));
   assert.deepEqual(kept,profile);
  }else{
   if(action==='vocational'){
    const batch=field('batch');
    await reveal(batch);
    await batch.selectOption('专科批');
    await form.locator('.exam-batch').filter({hasText:'仅可整理草稿'}).waitFor();
    await inspect('batch changed');await shot('batch');
   }
   if(action==='recover'){
    const option=form.locator('[name=subjects][value=生物]');
    await option.tap();
    assert.equal(await option.isChecked(),false);
    await form.locator('.ei-more summary').tap();
    await reveal(field('scoreMode'));
    await tapButton(3,'incomplete selection');
    const alert=form.getByRole('alert');
    assert.equal(await alert.innerText(),'再选科目请选择 2 门');
    assert(await alert.evaluate(n=>{
     const r=n.getBoundingClientRect();
     return r.top>=0&&r.bottom<=innerHeight&&n.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    }));
    await inspect('validation');await shot('incomplete');
    assert.deepEqual(await page.evaluate(()=>GaojiuAdmissions.getProfile()),profile);
    await option.tap();
    assert.equal(await option.isChecked(),true);
    assert.equal(await alert.count(),0);
    assert.equal(await form.locator('[role=alert]').textContent(),'');
    assert.equal(await form.locator('[role=alert]').isVisible(),false);
    await field('rank').evaluate(n=>n.focus());
    await form.locator('.exam-range').filter({hasText:'18876'}).waitFor();
    await inspect('corrected');await shot('corrected');
   }
   if(action==='rotate'){
    const score=field('score');
    const editing=async stage=>{
     const result=await score.evaluate(async n=>{
      await new Promise(resolve=>{
       const observer=new ResizeObserver(()=>{observer.disconnect();requestAnimationFrame(resolve)});
       observer.observe(n);
      });
      const r=n.getBoundingClientRect();
      const hint=n.ownerDocument.querySelector('#ei-rank-source'),h=hint.getBoundingClientRect();
      const source=[3,h.height/2,h.height-3].every(y=>hint.contains(document.elementFromPoint(h.x+h.width/2,h.y+y)));
      return {source,focused:n===document.activeElement,visible:[2,r.height/2,r.height-2].every(y=>n.contains(document.elementFromPoint(r.x+r.width/2,r.y+y)))};
     });
     steps.push({stage,...result});
     assert.deepEqual(result,{source:true,focused:true,visible:true},'keep score and the source year in view '+stage);
    };
    await reveal(score);await score.tap();
    assert(await score.evaluate(n=>n===document.activeElement));
    await page.setViewportSize({width:height,height:width});
    await editing('after resize');
    await inspect('rotated');await shot('rotated');
    await score.fill('601');
    await form.locator('.exam-range').filter({hasText:'18383'}).waitFor();
    assert.equal(await field('rank').inputValue(),'18383');
    await page.setViewportSize({width,height});
    await editing('after return');
    await inspect('returned');await shot('returned');
    assert.equal(await score.inputValue(),'601');
   }
   if(action==='save'){
    const score=field('score');
    await score.fill('601');
    await form.locator('.exam-range').filter({hasText:'18383'}).waitFor();
    assert.equal(await field('rank').inputValue(),'18383');
    await inspect('score revised');await shot('revised');
    await form.locator('.ei-more summary').tap();
    await reveal(field('scoreMode'));
   }
   const id=action==='save'?1:action==='custom'?2:3;
   await tapButton(id,'submit');
   await page.waitForURL('**/#admissions/plans');
   await form.waitFor({state:'hidden'});
   if(action==='custom')await page.locator('.exam-picks article').first().waitFor();
   else if(action==='vocational'){
    await page.getByText('当前条件可整理志愿草稿。模拟推荐限湘鄂赣新高考普通类本科批。',{exact:true}).waitFor();
    assert.equal(await page.locator('.ad-recommend,.exam-picks').count(),0);
   }else await page.locator('.ad-recommend').getByText(/未使用其他年份替代/).waitFor();
   const saved=await page.evaluate(()=>GaojiuAdmissions.getProfile());
   assert.equal(saved.province,'湖南');assert.equal(saved.year,year);
   assert.deepEqual(saved.subjects,profile.subjects);
   assert.equal(saved.customize,action==='custom');
   assert.equal(saved.batch,action==='vocational'?'专科批':'本科批');
   assert.equal(saved.score,['save','rotate'].includes(action)?'601':'600');
   assert.equal(saved.rank,year==='2029'?'':'18876');
   await shot('plans');
   if(action==='save'){
    await page.reload({waitUntil:'domcontentloaded'});
    await page.goto(base+'#admissions/profile');
    await form.locator('.exam-range').filter({hasText:'18383'}).waitFor();
    assert.equal(await field('rank').inputValue(),'18383');
    await inspect('restored');await shot('restored');
   }
  }
  assert.deepEqual(errors,[]);
  for(const s of steps)if(s.buttons?.[2].hidden){
   assert(s.buttons[3].w>=s.buttons[1].w-1&&s.buttons[3].w>width*0.75,'single start action should span the available row');
  }
  for(const s of steps)for(const b of s.buttons||[]){
   if(b.hidden){assert.equal(b.label,'定制方案');continue}
   const min=36;
   assert(b.h>=min&&b.w>=min,b.label+' hit target too small');
  }
  console.log('PASS','exam-actions-'+key);
 }catch(error){await reportFailure('exam-actions-'+key,error,steps,()=>shot('failed'))}
 finally{
  if(dir)fs.writeFileSync(path.join(dir,key+'.json'),JSON.stringify({base,key,errors,steps}));
  await ctx.close();
 }
}
module.exports=async function examActions(browser,options){
 assert.equal(cases.length,57);
 for(const c of cases)await run(browser,options,c);
};
if(require.main===module){
 const {chromium}=require('playwright');
 (async()=>{
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||(process.platform==='win32'?'chrome':undefined)});
  try{await module.exports(browser,{evidence:process.env.GRADE_EVIDENCE})}
  finally{await browser.close()}
 })().catch(e=>{console.error(e);process.exitCode=1});
}
