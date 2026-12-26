const {chromium}=require('@playwright/test');
const {createServer}=require('node:http');const fs=require('node:fs/promises');const path=require('node:path');const assert=require('node:assert/strict');const vm=require('node:vm');
const root=path.resolve(process.env.SITE_ROOT||'.');
(async()=>{
 const server=createServer(async(req,res)=>{try{const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname);const f=path.resolve(root,'.'+(name==='/'?'/index.html':name));if(!f.startsWith(root+path.sep))throw Error('outside root');const data=await fs.readFile(f);res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css'})[path.extname(f)]||'application/octet-stream'});res.end(data)}catch{res.writeHead(404);res.end()}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${server.address().port}/`;
 const browser=await chromium.launch({headless:true,...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:process.env.BROWSER_CHANNEL?{channel:process.env.BROWSER_CHANNEL}:{})});
 try{const page=await browser.newPage({viewport:{width:1280,height:960}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  // UI-only test: no production APIs, authentication, email or external network calls.
  await page.route('**/*',route=>route.request().url().startsWith(base)?route.continue():route.abort());
  const c={window:{}};vm.runInNewContext(await fs.readFile(path.join(root,'admissions-data.js'),'utf8'),c);const schools=c.window.GaojiuAdmissionsData.schools;
  const panel=page.locator('[data-school-profile]');
  await page.goto(base+'#admissions/schools');await page.locator('.ad-school-card').first().waitFor();
  await page.locator('#ad-search').fill('中南大学');await page.getByRole('link',{name:'查看院校',exact:true}).first().click();
  await panel.getByRole('heading',{name:'院校概况',exact:true}).waitFor({timeout:5000});
  const intro=panel.locator('[data-school-introduction]');
  assert.match(await panel.innerText(),/2000年/,'中南大学建校史应直接可读');
  assert.ok(await intro.isVisible());
  assert.equal(await panel.getByRole('link',{name:/百度百科/}).getAttribute('href'),'https://baike.baidu.com/item/'+encodeURIComponent('中南大学')+'/143850');
  assert.equal(await panel.getByRole('link',{name:/百度百科/}).getAttribute('rel'),'noopener noreferrer');

  for(const key of ['project985','project211','doubleFirstClass'])assert.equal(await panel.locator(`[data-designation=${key}]`).getAttribute('data-status'),'yes');
  assert.ok((await panel.innerText()).includes('教育部直属'));
  assert.equal(await panel.locator('details').getAttribute('open'),null);
  assert.ok(!/历史建设项目|年来源|未列入该名单|待核实/.test(await panel.innerText()));
  assert.deepEqual(await panel.locator('.ad-school-badge').allTextContents(),['双一流','985','211','强基计划','全国重点','教育部直属','湖南省世界一流大学建设高校（2018年）']);
  assert.deepEqual(await panel.locator('.ad-school-basic').allTextContents(),['湖南','综合类','公办','本科']);
  await page.locator('[data-ad-favorite="schools"]').first().click();await page.reload();await panel.waitFor();assert.equal(await page.locator('[data-ad-favorite="schools"]').first().getAttribute('aria-pressed'),'true');
  const fixtures=[['南昌大学',['no','yes','yes']],['湘潭大学',['no','no','yes']],['长沙学院',['no','no','no']],['南昌大学科学技术学院',['no','no','no']]];
  for(const [name,states] of fixtures){const school=schools.find(s=>s.name===name);assert.ok(school,`catalogue missing ${name}`);await page.goto(base+'#admissions/school?id='+encodeURIComponent(school.id));await panel.waitFor();assert.ok((await intro.innerText()).includes(name),name);assert.ok(!(await intro.innerText()).includes('中南大学'));for(const [i,key] of ['project985','project211','doubleFirstClass'].entries())assert.equal(await panel.locator(`[data-designation=${key}]`).count(),states[i]==='yes'?1:0,name+key);assert.ok(!(await panel.innerText()).includes('非重点'));}
  assert.equal(await intro.getByRole('link',{name:/百度百科/}).getAttribute('href'),'https://baike.baidu.com/item/'+encodeURIComponent('南昌大学科学技术学院'));
  assert.ok(await intro.getByRole('link',{name:'2022 年词条存档'}).isVisible());
  const school=schools.find(s=>s.name==='中南大学');await page.goto(base+'#admissions/school?id='+school.id);await panel.waitFor();assert.match(await intro.innerText(),/中南大学/);assert.ok(await panel.locator('a[href^="http"]').count()>0);
  assert.equal(await intro.getByRole('link',{name:'2022 年词条存档'}).count(),0);
  for(const width of [320,390,768,1280]){await page.setViewportSize({width,height:960});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`overflow ${width}`);if(width===390){await panel.evaluate(el=>el.scrollIntoView({block:'center'}));await fs.mkdir('test-results',{recursive:true});await panel.screenshot({path:'test-results/school-profile-mobile.png'});}}
  const localKey=schools.find(s=>s.name==='湖北大学');assert.ok(localKey);await page.goto(base+'#admissions/school?id='+localKey.id);await panel.waitFor();assert.ok((await panel.locator('.ad-school-badge').allTextContents()).includes('省重点'));
  const shenzhen=schools.find(s=>s.name==='深圳大学');
  await page.goto(base+'#admissions/school?id='+shenzhen.id);
  await panel.getByText('广东省高水平大学重点建设高校（2021—2025年）',{exact:true}).waitFor();
  assert.equal(await panel.locator('[data-designation=doubleFirstClass]').count(),0);
  await panel.locator('summary').click();
  assert.ok(await panel.locator('a[href*="sz.gov.cn"]').first().isVisible());
  const jianghan=schools.find(s=>s.code==='4142011072');
  assert.equal(jianghan.name,'江汉大学');
  await page.goto(base+'#admissions/school?id='+jianghan.id);
  await panel.getByText(/^湖北省重点建设高校（.*2023.*）$/).waitFor({timeout:5000});
  await panel.locator('summary').click();
  assert.ok(await panel.getByText(/核对日期：2026-12-20/).isVisible());
  assert.ok(await panel.locator('a[href*="jdxxgk.jhun.edu.cn/73/ad/c5206a160685/"]').isVisible());
  await page.goto(base+'#admissions/majors');
  await page.locator('#ad-search').fill('0502107TK');
  const major=page.getByRole('link',{name:'语言智能',exact:true});
  await major.waitFor({timeout:5000});
  await major.click();
  await page.getByRole('heading',{level:2,name:'语言智能',exact:true}).waitFor({timeout:5000});
  assert.ok(await page.locator('[data-ad-major="major-0502107TK"]').isVisible());
  await page.goto(base+'#admissions/school?id=missing');await page.getByRole('heading',{name:'这条资料暂未收录'}).waitFor();assert.equal(await panel.count(),0);
  assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:true,scope:'UI mock flow on local static files; external network blocked; no auth/database E2E',scenarios:['Baike introduction and exact link','profile switch','list-to-detail','direct links','985/211/double-first-class combinations','independent college','sources','favorite reload regression','unknown school','responsive 320/390/768/1280'],errors}));
 }finally{await browser.close();await new Promise(r=>server.close(r))}
})().catch(e=>{console.error(e);process.exitCode=1});
