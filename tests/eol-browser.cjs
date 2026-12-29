'use strict';
// Independent UI expectations from the public filing, college and rank tables in score-metrics-430.md.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const evidence=process.env.METRICS_EVIDENCE,site=process.env.METRICS_SITE;
if(site)assert.ok(['https://139.199.78.12/zhaopin/','https://tanghongliang1024-boop.github.io/zhaopin/'].includes(site));
const base=site||'http://metrics.test/';
const profile={province:'湖南',year:'2026',batch:'本科批',examType:'普通类',track:'新高考选科',subjects:['物理','化学','生物'],score:'600',rank:'18876',scoreMode:'estimate'};
const btn=(p,name)=>p.getByRole('button',{name,exact:true});
async function run(browser,width,height,patch={},scenario='standard'){
 const ctx=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',serviceWorkers:'block'});
 const page=await ctx.newPage(),errors=[],attempts=[],p={...profile,...patch};
 page.setDefaultTimeout(site?50000:6000);
 page.on('pageerror',e=>errors.push(e.message));
 page.on('response',r=>{if(r.status()>=400)errors.push([new URL(r.url()).pathname,r.status()])});
 await page.route('**/*',r=>{
   const req=r.request(),u=new URL(req.url());
   if(!u.href.startsWith(base)||!['GET','HEAD'].includes(req.method())){attempts.push(req.method()+' '+u.origin);return r.abort()}
   if(site)return r.continue();
   const file=path.join(width===1280?'.':'dist',u.pathname.slice(1)||'index.html');
   return fs.existsSync(file)&&fs.statSync(file).isFile()?r.fulfill({path:file}):r.abort();
 });
 await page.addInitScript(data=>localStorage.setItem('gaojiu:admissions-profile:1',JSON.stringify(data)),p);
 try{
   await page.goto(base+'#admissions/plans',{waitUntil:'domcontentloaded'});
   if(p.year!=='2026')await btn(page,'查看 2026 年历史演练').click();
   const field=page.locator('[data-rec-search]'),cards=page.locator('article.rec-card');
   const search=async q=>{await field.fill(q);await page.locator('[data-band="全部"]').click()};
 await require('./recommendation-controls.cjs').priority(page,'专业');
 assert.ok(scenario.length,'按生源地和科类的非空样本');
 for(const {raw:r,id,major} of scenario){
  await search(major||r.sp_name)
  const plan=page.locator('article.rec-card[data-plan="'+id+'"]').filter({hasText:r.name});
  for(let n=0;n<30&&!await plan.count()&&await btn(page,'显示更多').count();n++)await btn(page,'显示更多').click();
  assert.equal(await plan.count(),1,id+' 目标计划唯一');
  const row=plan.locator('.score-year[data-level="major"][data-year="'+r.year+'"]').filter({hasText:'掌上高考'});
  await row.first().waitFor({timeout:site?50000:6000}).catch(async e=>{console.log(r.name,await cards.filter({hasText:r.name}).allInnerTexts());throw e})
  assert.equal(await row.count(),1,'一个专业年份只列一次 '+id);
  const lines=await row.allInnerTexts()
  assert(lines.some(l=>l.replace(/\s/g,'').includes(r.min+'分最低位次'+r.min_section+'名')),r.id+JSON.stringify(lines))
  console.log('PASS',r.id)
 }
 assert.deepEqual(attempts,[]);assert.deepEqual(errors,[])
 } finally {await ctx.close()}
}
;(async()=>{const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||(process.platform==='win32'?'chrome':undefined)});try{
const original=JSON.parse(fs.readFileSync('tests/data/eol-686.json'));
const additional=JSON.parse(fs.readFileSync('tests/data/eol-155.json'));
assert.equal(original.length,48);
assert.equal(additional.length,202);
const directions=JSON.parse(fs.readFileSync('tests/data/eol-230.json'));
assert.equal(directions.length,77);
const all=original.concat(additional,directions);
assert.equal(new Set(all.map(x=>x.raw.id)).size,327);
const excluded=new Set(['gkspecialscore20241416107','gkspecialscore2024887821','gkspecialscore20252651787',
 'gkspecialscore2025609537','gkspecialscore2025609536','gkspecialscore20241175569','gkspecialscore20252304402']);
for(const x of directions){
 assert.ok(x.major,'专业方向不可缺失');
 assert.equal(x.accepted,!excluded.has(x.raw.id),x.raw.id);
}
const data=all.filter(x=>!excluded.has(x.raw.id));
assert.equal(data.length,320);
assert.equal(new Set(data.map(x=>x.id+'/'+x.raw.year)).size,320);
const seen=[];
for(const province of ['湖南','湖北','江西'])for(const s of ['物理','历史']){
 const subset=data.filter(x=>x.raw.local_province_name===province&&x.raw.local_type_name===s+'类');
 assert.ok(subset.length,province+s+'样本为空');
 for(const elective of ['生物','思想政治']){
  const group=subset.filter(x=>x.raw.sg_info.includes('思想政治')===(elective==='思想政治'));
  if(!group.length)continue;
  await run(browser,375,812,{province,rank:'',subjects:[s,'化学',elective]},group);
  seen.push(...group.map(x=>x.raw.id));
 }
}
assert.deepEqual(seen.sort(),data.map(x=>x.raw.id).sort(),'每一条公开历史分均实测一次');
}finally{await browser.close()}})()
