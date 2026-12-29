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
 await btn(page,'按专业').click()
 for(const {raw:r,major,score} of scenario){
  await search(major||r.sp_name)
  const row=cards.filter({hasText:r.name}).locator('.score-year[data-level="major"][data-year="'+r.year+'"]').filter({hasText:'掌上高考'})
  while(!await row.count()&&await btn(page,'显示更多').isVisible())await btn(page,'显示更多').click()
  await row.first().waitFor({timeout:site?50000:6000}).catch(async e=>{console.log(r.name,await cards.filter({hasText:r.name}).allInnerTexts());throw e})
  const lines=await row.allInnerTexts()
  assert(lines.some(l=>l.replace(/\s/g,'').includes(r.min+'分最低位次'+r.min_section+'名')),r.id+JSON.stringify(lines))
  if(score)assert(lines.some(l=>l.includes(score.zymc)&&l.includes(score.zdfwc)),r.id)
  console.log('PASS',r.id)
 }
 assert.deepEqual(errors,[])
 } finally {await ctx.close()}
}
;(async()=>{const browser=await chromium.launch({channel:'chrome'});try{
const data=JSON.parse(fs.readFileSync('tests/data/eol-686.json')).filter(x=>x.raw.id!=='gkspecialscore20241416107').concat(JSON.parse(fs.readFileSync('tests/data/eol-155.json')).filter(x=>x.id!=='invschool-eab2e28847fa3bca-24'))
data.push(...JSON.parse(fs.readFileSync('tests/data/bjtu-449.json')))
data.push(...JSON.parse(fs.readFileSync('tests/data/eol-230.json')).filter(x=>x.accepted))
data.push(...JSON.parse(fs.readFileSync('tests/data/whu-482.json')).map(x=>({...x,major:x.current.zymc})))
data.push(...JSON.parse(fs.readFileSync('tests/data/bnu-452.json')))
data.push(...JSON.parse(fs.readFileSync('tests/data/hrbeu-475.json')).map(x=>({...x,major:x.official[4].replace('兴海领军','兴海领军班'),score:{zymc:x.official[4],zdfwc:x.official[6]}})))
for(const province of ['湖南','湖北','江西'])for(const s of ['物理','历史']){
 const subset=data.filter(x=>x.raw.local_province_name===province&&x.raw.local_type_name===s+'类')
 for(const elective of ['生物','思想政治']){
  const group=subset.filter(x=>x.raw.sg_info.includes('思想政治')===(elective==='思想政治'))
  if(group.length)await run(browser,375,812,{province,rank:'',subjects:[s,'化学',elective]},group)
 }
}
}finally{await browser.close()}})()
