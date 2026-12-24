const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
 for(const [folder,width] of [['',1280],['dist/',375]]){
   const page=await browser.newPage({viewport:{width,height:820},serviceWorkers:'block'});
   const errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/*',r=>{
     const url=new URL(r.request().url()),path=folder+(url.pathname.slice(1)||'index.html');
     if(url.host!=='example.test'||!fs.existsSync(path)||!fs.statSync(path).isFile())return r.abort();
     return r.fulfill({path});
   });
   page.setDefaultTimeout(5000);
   await page.goto('http://example.test/#admissions/plans');
   const f=n=>page.locator('#ad-profile-form [name='+n+']');
   await f('province').selectOption('湖南');
   await f('year').selectOption('2026');
   await f('track').selectOption('新高考选科');
   for(const s of ['物理','化学','生物'])await page.locator('#ad-profile-form input[value="'+s+'"]').check();
   await f('score').fill('600');
   await page.click('#ad-profile-form button[type=submit]');
   await page.fill('#ad-create-plan input','演练');
   await page.click('#ad-create-plan button');
   assert.equal(await page.locator('.ad-recommend').count(),1,'建表后展示推荐');
   const box=page.locator('.ad-recommend');
   await box.locator('[data-rec-search]').waitFor();
   assert.match(await box.innerText(),/18384–18876/);
   await box.getByText('按专业',{exact:true}).click();
   await box.locator('[data-rec-search]').fill('大数据管理与应用');
   const row=box.locator('article').filter({hasText:'武汉大学'}).filter({hasText:'107 组'});
   assert.match(await row.innerText(),/642 分/);
   assert.match(await row.innerText(),/高风险/);
   await row.getByText('加入志愿表').click();
   await box.locator('[data-rec-search]').waitFor();
   assert.equal(await box.locator('[data-rec-search]').inputValue(),'大数据管理与应用','加入后保留筛选');
   assert.equal(await row.getByText('已加入',{exact:true}).count(),1);
   await page.reload();
   await page.locator('.ad-entry').waitFor();
   assert.match(await page.locator('.ad-entry').innerText(),/大数据管理与应用/);
   assert.equal(await page.locator('.ad-entry [name=groupCode]').inputValue(),'107');
   await box.locator('[data-rec-search]').waitFor();
   assert.match(await box.innerText(),/高风险 1 项/);
   await box.locator('[data-rec-search]').fill('武汉大学');
   await box.locator('[data-band="保"]').click();
   assert.match(await box.innerText(),/未匹配/);
   assert.equal(await box.locator('article').count(),0);
   await box.locator('[data-band="高风险"]').click();
   assert.ok(await box.locator('article').count()>0);
   assert.equal(await box.locator('article:not(:has([data-tier="高风险"]))').count(),0);
   await page.evaluate(()=>location.hash='admissions/profile');
   await f('year').selectOption('2027');
   await page.click('#ad-profile-form button[type=submit]');
   await page.evaluate(()=>location.hash='admissions/plans');
   await box.getByText(/未使用其他年份替代/).waitFor();
   assert.equal(await box.locator('article').count(),0);
   assert.equal(await page.locator('.ad-entry').count(),1);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
   // Resolve the prior request last. It must never replace the newer target.
   const finalTitle=await page.evaluate(async()=>{
     const host=document.createElement('section');
     let release;
     const paused=new Promise(resolve=>{release=resolve});
     const options={profile:{province:'湖南',year:'2026',track:'新高考选科',subjects:['物理','生物','化学']},
       filters:{},entries:[],canAdd:false,schools:[],majors:[],load:()=>paused};
     const dispose=GaojiuSimulation.mountRecommendations(host,options);
     dispose();
     const packet={records:[],sources:[],version:'fixture'};
     const stop=GaojiuSimulation.mountRecommendations(host,{...options,
       profile:{...options.profile,province:'江西'},load:async()=>packet});
     await Promise.resolve();
     release(packet);
     await paused;
     const title=host.querySelector('h2').textContent;
     stop();
     return title;
   });
   assert.match(finalTitle,/江西 2026/);
   assert.deepEqual(errors,[]);
   console.log('PASS',width);
 }
 }finally{await browser.close()}
})();
