'use strict';
const withBrowser=require('./voluntary-browser.cjs');
// Walk from the saved receipt. Scroll and focus must come from the app or real keys.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path');
const site=process.env.SHEET_SITE,base=site||'http://sheet.test/',out=process.env.SHEET_EVIDENCE;
if(site)assert.ok(['https://139.199.78.12/zhaopin/','https://tanghongliang1024-boop.github.io/zhaopin/'].includes(site));
const button=(root,name)=>root.getByRole('button',{name,exact:true});
async function check(browser,width,height,hr){
 const key=width+'x'+height+'-'+(hr?'hrbeu':'whu');
 const ctx=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',serviceWorkers:'block'});
 const page=await ctx.newPage(),errors=[],stops=[],blocked=[];
 const sheet=page.locator('.vs-sheet'),picker=page.getByRole('dialog',{name:'可填专业'});
 page.setDefaultTimeout(site?45000:7000);
 page.on('pageerror',e=>errors.push(e.message));
 page.on('response',r=>{if(r.status()>=400)errors.push([new URL(r.url()).pathname,r.status()])});
 await page.route('**/*',r=>{
  const req=r.request(),url=new URL(req.url());
  if(!req.url().startsWith(base)||!['GET','HEAD'].includes(req.method())){errors.push([req.method(),url.origin]);return r.abort()}
  if(site)return r.continue();
  const f=path.join(width===1280?'.':'dist',url.pathname.slice(1)||'index.html');
  return fs.existsSync(f)&&fs.statSync(f).isFile()?r.fulfill({path:f}):r.abort();
 });
 await page.addInitScript(()=>localStorage.setItem('gaojiu:admissions-profile:1',JSON.stringify({
   province:'湖南',year:'2026',batch:'本科批',examType:'普通类',track:'新高考选科',
   subjects:['物理','化学','生物'],score:'600',rank:'',scoreMode:'estimate'
 })));
 const shot=async label=>{
  if(out){fs.mkdirSync(out,{recursive:true});await page.screenshot({path:path.join(out,'keys-'+key+'-'+label+'.png')})}
 };
 const stop=async action=>{
  if(action!=='return')await page.keyboard.press(action);
  const entry=await page.evaluate(()=>{
   const el=document.activeElement,b=el.getBoundingClientRect(),x=b.left+b.width/2;
   const name=el.getAttribute('aria-label')||el.value||el.innerText.trim().slice(0,25);
   const hit=[b.top+3,b.top+b.height/2,b.bottom-3].map(y=>el.contains(document.elementFromPoint(x,y)));
   return {name,top:Math.round(b.top),bottom:Math.round(b.bottom),hit};
  });
  stops.push({action,...entry});
  if(!entry.hit.every(Boolean)){
   blocked.push(stops.at(-1));
   if(blocked.length===1)await shot('hidden');
  }
  return entry.name;
 };
 async function reach(name,max,action='Tab'){
  for(let i=0;i<max;i++)if(await stop(action)===name)return;
  assert.fail(key+' 没有到达 '+name+' '+JSON.stringify(stops.map(s=>s.name)));
 }
 await withBrowser.checkPage(ctx,page,errors,async()=>{
  await page.goto(base+'#admissions/plans',{waitUntil:'domcontentloaded'});
  await require('./recommendation-controls.cjs').priority(page,'专业');
  const name=hr?'人工智能（兴海领军班）':'机器人工程';
  const id=hr?'univ-4123010217-2026-18-11':'whu-whu-plan-18-2026-da39a3-37';
  await page.locator('[data-rec-search]').fill(name);await page.locator('[data-band="全部"]').click();
  const card=page.locator('article.rec-card[data-plan="'+id+'"]');
  const more=button(page,'显示更多');
  for(let n=0;n<30&&!await card.count()&&await more.count();n++)await more.click();
  assert.equal(await card.count(),1,id+' 唯一的计划');
  await button(card,'加入志愿表').click();await button(picker,'专业1').waitFor();
  await button(picker,'保存志愿').click();await button(page.locator('.rec-saved'),'查看志愿表').click();
  await sheet.getByRole('radio',{name:'精简模式'}).waitFor();
  await reach('精简模式',15,height<500?'Shift+Tab':'Tab');
  assert.deepEqual(stops.map(s=>s.name),height<500
    ?['查看院校详情','修改表名称','导出','复制','新建','切换','精简模式']
    :['模拟填报','定制方案','志愿表(1)','防掉档诊断','精简模式'],'进入志愿表后首段焦点顺序');
  assert.equal(await stop('ArrowRight'),'详细模式');
  assert.ok(await sheet.getByRole('radio',{name:'详细模式'}).isChecked());
  await reach('修改专业',12);
  const next=['移动志愿1','互换志愿1','删除志愿1','已填专业1'];
  for(const label of next)assert.equal(await stop('Tab'),label);
  const backToEdit=async()=>{
   for(const label of ['删除志愿1','互换志愿1','移动志愿1','修改专业'])assert.equal(await stop('Shift+Tab'),label);
   await page.keyboard.press('Enter');
   await button(picker,'专业1').waitFor();
   await page.keyboard.press('Escape');await picker.waitFor({state:'detached'});
   assert.equal(await stop('return'),'修改专业');
  };
  await shot('controls');
  await backToEdit();
  for(const label of next)assert.equal(await stop('Tab'),label);
  const expand=button(sheet,'已填专业1');
  if(await expand.getAttribute('aria-expanded')==='true')await page.keyboard.press('Enter');
  assert.equal(await expand.getAttribute('aria-expanded'),'false');
  await page.keyboard.press('Enter');
  assert.equal(await expand.getAttribute('aria-expanded'),'true');
  const selection=sheet.locator('.vs-major').filter({hasText:name});
  await selection.locator('.score-year[data-year="2025"]').filter({hasText:hr?'哈工程原表':'武汉大学原表'}).waitFor();
  await reach('删除专业1',5);
  await reach('已填专业1',5,'Shift+Tab');
  await backToEdit();
  await shot('return');
  assert.equal(await selection.count(),1,'退出编辑应保留原专业');
  await reach('详细模式',12,'Shift+Tab');
  assert.deepEqual(errors,[]);
  assert.deepEqual(blocked,[],key+' 焦点被遮挡 '+JSON.stringify(blocked));
 },{record:()=>{
  if(out){fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'keys-'+key+'.json'),JSON.stringify({stops,blocked,errors},null,2))}
 }});
 console.log('CHECK',key,stops.length,'正反向键盘、展开和编辑返回',base);
}
async function keyboard(browser){
 const failures=[];
 for(const [w,h,hr] of [[375,667,false],[375,667,true],[320,568,false],[640,360,true],[1280,820,false]]){
  try{await check(browser,w,h,hr)}catch(error){console.error('FAIL',w,h,hr,error.stack);failures.push([w,h,hr,error.message.slice(0,150)])}
 }
 if(!site&&!out)await require('./fixtures/admissions-closing.cjs')(browser,[
  ['keyboard',b=>check(b,375,667,false)],
 ]);
 assert.deepEqual(failures,[],'志愿表焦点回归失败 '+JSON.stringify(failures));
}
module.exports=keyboard;
if(require.main===module)(async()=>{
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||(process.platform==='win32'?'chrome':undefined)});
 await withBrowser(browser,keyboard);
})().catch(e=>{console.error(e);process.exitCode=1});
