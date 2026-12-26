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
   await page.goto('http://example.test/#admissions/profile');
   assert.equal(await page.locator('#ad-profile-form h2').innerText(),'高考信息');
   const f=n=>page.locator('#ad-profile-form [name='+n+']');
   await f('province').selectOption('湖南');
   await f('year').selectOption('2026');
   await f('track').selectOption('新高考选科');
   for(const s of ['物理','化学','生物'])await page.locator('#ad-profile-form input[value="'+s+'"]').check();
   assert.ok(await page.locator('#ad-profile-form input[value="地理"]').isDisabled());
   await f('score').fill('600');
   const hint=page.locator('.exam-range');
   await hint.filter({hasText:/18384.*18876/}).waitFor();
   await f('rank').fill('18500');
   await page.evaluate(()=>{
     const api=window.GaojiuAdmissionsFacts;
     const original=api.recommendationData;
     api.recommendationData=(...args)=>{
       api.recommendationData=original;
       return new Promise(resolve=>{window.finishOld=()=>resolve({records:[]})});
     };
   });
   await f('score').fill('601');
   assert.equal(await f('rank').inputValue(),'');
   await f('score').fill('600');
   await hint.filter({hasText:/18384.*18876/}).waitFor();
   await f('rank').fill('18500');
   await page.evaluate(()=>window.finishOld());
   assert.match(await hint.innerText(),/18384.*18876/,'旧分数迟到不得覆盖新位次');
   await page.getByRole('button',{name:'模拟填报',exact:true}).click();
   await page.waitForURL('**/#admissions/plans');
   assert.equal(await page.evaluate(()=>GaojiuAdmissions.getProfile().rank),'18500');
   const preview=page.locator('.ad-recommend');
   await page.waitForFunction(()=>document.querySelector('.ad-recommend')||document.body.innerText.includes('高考信息已保存'));
   assert.equal(await preview.count(),1,'从高考信息保存后直接生成推荐');
   for(const [value,label] of [['冲','冲击'],['稳','稳妥'],['保','保底'],['全部','全部院校']]){
     const toggle=preview.locator('[data-band="'+value+'"]');
     assert.ok((await toggle.innerText()).includes(label));
     await toggle.click();
     assert.equal(await toggle.getAttribute('aria-pressed'),'true');
     if(['冲','稳'].includes(value))assert.equal(await preview.locator('article').count(),0);
     if(value!=='全部')assert.equal(await preview.locator('article [data-tier]:not([data-tier="'+value+'"])').count(),0);
   }
   await preview.locator('[data-rec-search]').fill('武汉大学');
   const group=preview.locator('article').filter({hasText:'107 组'});
   assert.equal(await group.count(),1,'同一院校同一组仅一张卡');
   assert.match(await preview.locator('[data-band="全部"]').innerText(),/全部院校\s*1$/);
   assert.match(await group.innerText(),/4201/);
   assert.match(await group.innerText(),/4630/);
   await group.getByRole('button',{name:/匹配专业.*4/}).click();
   assert.match(await group.innerText(),/大数据管理与应用/);
   assert.match(await group.innerText(),/法学/);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
   await preview.getByLabel('院校地区',{exact:true}).selectOption('湖南');
   assert.equal(await preview.locator('article').count(),0);
   await preview.getByLabel('院校地区',{exact:true}).selectOption('湖北');
   await preview.getByLabel('排序',{exact:true}).selectOption('组线从高到低');
   assert.match(await preview.locator('article').first().innerText(),/655 分/);
   await preview.getByLabel('学科门类',{exact:true}).selectOption('法学');
   assert.match(await group.innerText(),/匹配专业（1）/);
   await preview.getByText('重置',{exact:true}).click();
   assert.equal(await preview.locator('[data-rec-search]').inputValue(),'');
   await preview.getByText('管理方案',{exact:true}).click();
   await page.fill('#ad-create-plan input','演练');
   await page.click('#ad-create-plan button');
   assert.equal(await page.locator('.ad-recommend').count(),1,'建表后展示推荐');
   const box=page.locator('.ad-recommend');
   await box.locator('[data-rec-search]').waitFor();
   assert.match(await box.innerText(),/18384–18876/);
   await box.locator('[data-rec-search]').fill('武汉大学');
   await group.getByRole('button',{name:/匹配专业.*4/}).click();
   await group.locator('.rec-major').filter({hasText:'法学'}).getByText('加入志愿表').click();
   await group.getByText('已加入',{exact:true}).waitFor();
   assert.match(await page.locator('.ad-entry').innerText(),/法学/);
   await page.click('[data-ad-remove]');
   await box.locator('[data-rec-search]').waitFor();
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
   await box.getByText('查看 2026 年历史演练').click();
   await box.locator('[data-rec-search]').fill('武汉大学');
   await group.getByRole('button',{name:/匹配专业.*4/}).click();
   assert.match(await box.innerText(),/历史演练/);
   assert.equal(await box.getByText('加入志愿表').count(),0);
   await box.getByText('返回高考信息年份').click();
   await box.getByText(/未使用其他年份替代/).waitFor();
   await page.evaluate(()=>location.hash='admissions/profile');
   await f('province').selectOption('江西');
   await f('year').selectOption('2026');
   await page.click('#ad-profile-form button[type=submit]');
   await box.locator('[data-rec-search]').waitFor();
   const mining=box.locator('article').filter({hasText:'中国矿业大学'});
   assert.equal(await mining.count(),1,'无组号的同校计划不可占满首屏');
   assert.match(await mining.innerText(),/未列组号.*逐项核验/);
   await mining.getByRole('button',{name:/匹配专业/}).click();
   assert.match(await mining.locator('.rec-major').filter({hasText:'人工智能'}).first().innerText(),/计划 3 人/);
   assert.match(await mining.locator('.rec-major').filter({hasText:'地球物理学'}).first().innerText(),/计划 2 人/);
   assert.equal(await mining.getByText('加入志愿表').count(),0,'省份不同时禁止写入');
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
   // 湖南物理类普通本科武汉大学 107 组最低分 642，按同年分差演练。
   for(const [score,band] of [['641','冲'],['642','稳'],['652','保']]){
     await page.evaluate(()=>location.hash='admissions/profile');
     await f('province').selectOption('湖南');
     await f('year').selectOption('2026');
     await f('score').fill(score);
     await page.locator('#ad-profile-form .exam-start').click();
     await preview.locator('[data-rec-search]').fill('武汉大学');
     await preview.locator('[data-band="'+band+'"]').click();
     const hit=preview.locator('article').filter({hasText:'107 组'});
     assert.equal(await hit.count(),1,score+' 必须命中 107 组');
     assert.equal(await hit.locator('[data-tier]').getAttribute('data-tier'),band);
     assert.match(await hit.innerText(),/642 分/);
     assert.equal(await preview.locator('article [data-tier]:not([data-tier="'+band+'"])').count(),0);
   }
   assert.deepEqual(errors,[]);
   console.log('PASS',width);
 }
 }finally{await browser.close()}
})();
