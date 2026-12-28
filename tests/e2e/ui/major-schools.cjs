const {chromium}=require('@playwright/test');
const {createServer}=require('node:http');const fs=require('node:fs/promises');const path=require('node:path');const assert=require('node:assert/strict');
const root=path.resolve(process.env.SITE_ROOT||'.');
// Synchronous VM coverage for every entry point, followed by actual browser navigation below.
function checkLinks(folder){
  const vm=require('node:vm');
  const classes=new Set(['vs-plans']);
  const classList={
    add(...names){for(const name of names)classes.add(name)},
    toggle(name,on=!classes.has(name)){if(on)classes.add(name);else classes.delete(name);return classes.has(name)}
  };
  const root={addEventListener(){},classList,querySelector(){return null},querySelectorAll(){return []}};
  const location={hash:''},profile={province:'湖南',year:'2026'},window={GaojiuChoices:{getItem:key=>key.includes('admissions-profile')?JSON.stringify(profile):null,describe:()=>''}};
  const context=vm.createContext({URL,URLSearchParams,window,location,document:{baseURI:'http://localhost/',addEventListener(){},getElementById:()=>root}});
  for(const f of ['admissions-data.js','admissions-facts.js','exam-years.js','simulation.js', 'admissions.js'])vm.runInContext(require('node:fs').readFileSync(path.join(folder,f),'utf8'),context);
  const {schools,majors}=window.GaojiuAdmissionsData;
  function readHref(item,key,title){
   location.hash='#admissions/'+key+'?id='+encodeURIComponent(item.id);
   window.GaojiuAdmissions.render();
   assert.ok(classes.has('ad')&&!classes.has('vs-plans'),'school and major pages must leave planning styles');
   const m=[...root.innerHTML.matchAll(/<a [^>]*href="([^"]+)"[^>]*>([^<]+)<\/a>/g)].filter(a=>a[2]===title);
   assert.equal(m.length,1);return m[0][1].replaceAll('&amp;','&')
  }
  const provinces='北京 天津 河北 山西 内蒙古 辽宁 吉林 黑龙江 上海 江苏 浙江 安徽 福建 江西 山东 河南 湖北 湖南 广东 广西 海南 重庆 四川 贵州 云南 西藏 陕西 甘肃 青海 宁夏 新疆'.split(' ');
  let links=0,ok=0,official=0;
  for(const [i,s] of schools.entries()){
   profile.province=provinces[i%31];
   const h=readHref(s,'school','查询该校招生记录'),q=new URLSearchParams(h.split('?')[1]);
   assert.ok(h.startsWith('#admissions/data?'));assert.equal(q.get('school'),s.name);assert.equal(q.get('province'),profile.province);
   assert.equal(q.has('year'),false,h);links++;
   if(root.innerHTML.includes('前往官方招生网</a>'))official++;
  }
  const wrong={};
  for(const [i,m] of majors.entries()){
   profile.province=provinces[i%31];
   const h=readHref(m,'major','查询目标院校'),q=new URLSearchParams(h.split('?')[1]);
   if(h.startsWith('#admissions/data?')&&q.get('major')===m.code&&q.get('province')===profile.province&&q.get('type')==='plan'&&!q.has('year'))ok++;
   else wrong[h]=(wrong[h]||0)+1;
  }
  console.log({schoolLinks:links,official,majors:majors.length,ok,wrong:Object.keys(wrong).slice(0,3)});assert.equal(links,2952);assert.equal(majors.length,2033);
  for(const [level,total] of [['bachelor',883],['college',811],['vocational-bachelor',339]])assert.equal(majors.filter(m=>m.level===level).length,total);
  assert.equal(ok,majors.length);
}
checkLinks(root);
(async()=>{
 const server=createServer(async(req,res)=>{try{const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname);const f=path.resolve(root,'.'+(name==='/'?'/index.html':name));if(!f.startsWith(root+path.sep))throw Error('outside root');const data=await fs.readFile(f);res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css'})[path.extname(f)]||'application/octet-stream'});res.end(data)}catch{res.writeHead(404);res.end()}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${server.address().port}/`;
 const browser=await chromium.launch({headless:true,...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:process.env.BROWSER_CHANNEL?{channel:process.env.BROWSER_CHANNEL}:{})});
 try{const page=await browser.newPage({viewport:{width:1280,height:960}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  // UI-only test: no production APIs, authentication, email or external network calls.
  await page.route('**/*',route=>route.request().url().startsWith(base)?route.continue():route.abort());
  await require('./six-history.cjs')(page,base);
  await page.goto('about:blank');
  await page.goto(base+'#admissions/major?id=major-040117TK');
  const button=page.getByRole('link',{name:'查询目标院校',exact:true});
  await button.waitFor({timeout:6000});
  console.log('入口',await button.getAttribute('href'));
  await button.click();
  console.log('点击后',decodeURIComponent(page.url()),await page.locator('#admissionsApp h2').allTextContents());
  assert.match(page.url(),/#admissions\/data\?/);
  const query=new URL(page.url()).hash.split('?')[1];
  assert.equal(new URLSearchParams(query).get('major'),'040117TK');

  const scope=page.locator('[data-major-scope]'), results=page.locator('.ad-facts-results');
  await scope.waitFor({timeout:6000});
  assert.match(await scope.innerText(),/人工智能教育.*040117TK/);
  assert.match(await scope.innerText(),/湖南/);
  assert.match(await scope.innerText(),/其他生源地/);
  const fromBeijing=scope.getByRole('link',{name:/北京.*2026/});
  await fromBeijing.click();
  await results.getByText('首都师范大学',{exact:true}).waitFor({timeout:8000});
  assert.equal(await results.locator('tbody tr').count(),2);
  for(const [school,seats] of [['首都师范大学',15],['北京师范大学',2]]){
    const match=results.locator('tbody tr').filter({hasText:school});
    assert.ok((await match.innerText()).includes(seats+' 人'));
    assert.match(await match.innerText(),/人工智能教育/);
  }
  await scope.getByText('更多生源地与年份',{exact:true}).click();
  const fromFujian=scope.getByRole('link',{name:/福建.*2026/});
  await fromFujian.click();
  await results.getByText('宁夏大学',{exact:true}).waitFor({timeout:8000});
  await results.getByText('北京师范大学',{exact:true}).waitFor({timeout:8000});
  assert.equal(await results.locator('tbody tr').count(),3);
  for (const [school,n] of [['北京师范大学',2],['宁夏大学',4],['安徽师范大学',3]]) {
    const row=results.locator('tbody tr').filter({hasText:school});
    assert.ok((await row.innerText()).includes(n+' 人'));
    assert.match(await row.locator('.ad-facts-origin a').first().getAttribute('href'),/^https:\/\/www.eeafj.cn\//);
  }
  await page.reload();
  await results.getByText('宁夏大学',{exact:true}).waitFor({timeout:8000});
  await page.locator('[data-facts-form] [name=province]').selectOption('黑龙江');
  await results.getByText('江南大学',{exact:true}).waitFor({timeout:8000});
  assert.equal(await results.locator('tbody tr').count(),2);
  assert.doesNotMatch(await results.innerText(),/上海师范大学天华学院|东北师范大学/);
  const form=page.locator('[data-facts-form]');
  const yearFilter=form.locator('[name=year]');
  const profile={province:'天津',year:'2027'};
  await page.evaluate(p=>localStorage.setItem('gaojiu:admissions-profile:1',JSON.stringify(p)),profile);
  await page.goto(base+'#admissions/major?id=major-080717T');
  await button.click();
  await scope.waitFor({timeout:6500});
  assert.equal(await form.locator('[name=province]').inputValue(),'天津');
  assert.equal(await yearFilter.inputValue(),'','档案高考年份不能限定招生数据年份');
  assert.equal(await yearFilter.locator('option:checked').innerText(),'全部已收录年份');
  assert.match(await scope.innerText(),/人工智能.*080717T/);
  const status=results.getByRole('status');
  // 天津 080717T。独立校表清单另列 4、3、8 条大类，旧版 71 条单列计划仍逐年验证。
  assert.match(await status.innerText(),/共 86 条/);
  await results.getByRole('button',{name:'大类包含 15',exact:true}).click();
  await status.filter({hasText:'共 15 条'}).waitFor();
  const memberLines=await results.locator('tbody tr[data-member-plan]').evaluateAll(rows=>rows.map(r=>{
    const values=Object.fromEntries([...r.querySelectorAll('dt')].map(dt=>[dt.textContent,dt.nextElementSibling.textContent]));
    return [r.cells[0].querySelector('strong').textContent.split(' ')[0],r.cells[1].querySelector('strong').textContent,values.专业名称,values.大类合计];
  }));
  assert.deepEqual(memberLines.sort(),[
    ['2026', '北京科技大学', '理科试验班（拔尖人才计划）', '2'],
    ['2026', '北京理工大学', '工科试验班（卓越班）', '2'],
    ['2026', '北京理工大学', '工科试验班（未来精工技术）', '4'],
    ['2026', '北京理工大学', '工科试验班（徐特立英才班）', '10'],
    ['2026', '北京理工大学', '工科试验班（拔尖计划）', '2'],
    ['2026', '北京理工大学', '工科试验班（信息科学技术）', '10'],
    ['2026', '北京语言大学', '计算机类', '12'],
    ['2026', '哈尔滨工程大学', '自动化类', '1'],
    ['2025', '中南大学', '自动化类（自动化与电气类）', '4'],
    ['2025', '华中科技大学', '电子信息类(未来技术实验班)', '2'],
    ['2025', '北京科技大学', '理科试验班（拔尖人才计划）', '3'],
    ['2024', '中南大学', '自动化类（自动化与电气类）', '4'],
    ['2024', '华中科技大学', '自动化类', '7'],
    ['2024', '武汉大学', '计算机类(计算机学院)', '3'],
    ['2024', '云南大学', '计算机类', '5']
  ].sort());
  await results.getByRole('button',{name:'专业单列 71',exact:true}).click();
  await status.filter({hasText:'共 71 条'}).waitFor();
  assert.equal(await results.locator('tbody tr[data-member-plan]').count(),0);
  assert.match(await status.innerText(),/共 71 条/);
  const rowYears=results.locator('tbody tr td:first-child strong');
  const years=await rowYears.allTextContents();
  await results.getByRole('button',{name:'下一页'}).click();
  await results.getByText('第 2 / 2 页',{exact:true}).waitFor();
  years.push(...await rowYears.allTextContents());
  const counts={};
  for(const year of years)counts[year]=(counts[year]||0)+1;
  assert.deepEqual(counts,{'2024 年':11,'2025 年':23,'2026 年':37});
  await yearFilter.selectOption('2024');
  await status.filter({hasText:'共 11 条'}).waitFor();
  const bjut=results.locator('tbody tr').filter({hasText:'北京工业大学'}).filter({hasText:'人工智能'});
  assert.match(await bjut.innerText(),/(?:^|[^0-9])3 人/);
  await yearFilter.selectOption('2025');
  await status.filter({hasText:'共 23 条'}).waitFor();
  assert.match(await bjut.innerText(),/(?:^|[^0-9])3 人/);
  await yearFilter.selectOption('2026');
  await status.filter({hasText:'共 37 条'}).waitFor();
  await page.reload();
  await scope.waitFor({timeout:6500});
  assert.equal(await yearFilter.inputValue(),'2026');
  assert.deepEqual(await rowYears.allTextContents(),Array(37).fill('2026 年'));
  assert.match(await bjut.innerText(),/(?:^|[^0-9])3 人/);
  const pilot=results.locator('tbody tr').filter({hasText:'北京航空航天大学'}).filter({hasText:'人工智能（卓越人才培养试验班）'});
  assert.match(await pilot.innerText(),/(?:^|[^0-9])3 人/);
  for(const school of ['河北工程技术学院','武昌理工学院','曲靖师范学院']){
    const added=results.locator('tbody tr').filter({hasText:school});
    assert.match(await added.innerText(),/(?:^|[^0-9])2 人/);
  }
  const normal=results.locator('tbody tr').filter({hasText:'天津师范大学'}).filter({hasText:'人工智能（师范）'});
  assert.match(await normal.innerText(),/(?:^|[^0-9])18 人/);
  await yearFilter.selectOption('');
  await status.filter({hasText:'共 71 条'}).waitFor();
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('gaojiu:admissions-profile:1'))),profile);

  for(const [code,n] of [['340102',1],['120902',2]]){
    await page.goto(base+'#admissions/data?province=云南&type=plan&year=2026&school=曲靖师范学院&major='+code);
    await status.filter({hasText:'共 '+n+' 条'}).waitFor({timeout:7000});
    const rows=results.locator('tbody tr').filter({hasText:'曲靖师范学院'}).filter({hasText:'酒店管理'});
    assert.equal(await rows.count(),n);
    assert.equal(await rows.filter({hasText:'单独考试'}).count(),code==='340102'?1:0);
    if(code==='340102')assert.match(await rows.innerText(),/59 人/);
  }

  // Explicit year links still select that year, including a year with no data.
  await page.evaluate(()=>localStorage.setItem('gaojiu:admissions-profile:1',JSON.stringify({province:'广东',year:'2027'})));
  await page.goto(base+'#admissions/data?province=广东&year=2027&type=plan&major=040117TK');
  await scope.waitFor({timeout:6500});
  assert.equal(await form.locator('[name=province]').inputValue(),'广东');
  assert.equal(await form.locator('[name=year]').inputValue(),'2027');
  assert.match(await results.innerText(),/不代表.*不招生/);
  await scope.getByText('更多生源地与年份',{exact:true}).click();
  await scope.getByRole('link',{name:/黑龙江.*2026/}).click();
  await results.getByText('江南大学',{exact:true}).waitFor({timeout:8000});
  assert.equal(await form.locator('[name=year]').inputValue(),'2026');
  assert.equal(JSON.parse(await page.evaluate(()=>localStorage.getItem('gaojiu:admissions-profile:1'))).province,'广东');
  await page.setViewportSize({width:360,height:790});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await scope.getByRole('button',{name:'取消专业限定'}).click();
  await page.waitForURL(url=>!url.hash.includes('major='),{timeout:5000});
  await page.goto(base+'#admissions/data?province=湖南&year=2026&major=100201K&type=plan');
  await scope.waitFor({timeout:7000});
  const clinical=results.locator('tbody tr').filter({hasText:'中南大学'});
  assert.equal(await clinical.count(),3,'中南大学原表三条临床医学专业须可查');
  for (const [name,count] of [['五年制',40],['八年制',25],['卓越医生培养计划实验班',6]]) {
    const row=clinical.filter({hasText:'▲临床医学（'+name+'）'});
    assert.ok((await row.innerText()).includes(count+' 人'));
    await row.locator('summary').click();
    assert.match(await row.innerText(),/▲体检要求/);
  }
  await page.route('**/major-coverage.json',r=>r.fulfill({json:{version:'stale',byCode:{'040117TK':[['湖南',2026,1,['错配学校']]]}}}));
  await page.goto(base+'#admissions/data?province=福建&major=040117TK&year=2026&type=plan');
  await scope.getByText(/索引暂不可用/).waitFor({timeout:8000});
  assert.doesNotMatch(await scope.innerText(),/错配学校/);
  assert.equal(await results.locator('tbody tr').count(),3);
  await page.unroute('**/major-coverage.json');
  const published=JSON.parse(await fs.readFile(path.join(root,'admissions-db/manifest.json'),'utf8'));
  for(const bad of [{},[null],[['浙江',2026,1,'浙江大学']]]){
    await page.route('**/major-coverage.json',r=>r.fulfill({json:{version:published.version,byCode:{'040117TK':bad}}}));
    await page.reload();
    await page.locator('[data-facts-view] :is(.ad-facts-results,[role=alert])').first().waitFor({timeout:8000});
    assert.equal(await results.locator('tbody tr').count(),3,'损坏的辅助索引不能遮住本地计划');
    assert.match(await scope.innerText(),/索引暂不可用/);
    await page.unroute('**/major-coverage.json');
  }
  await page.goto(base+'#admissions/data?province=福建&major=invalid-code&type=plan');
  await page.locator('[data-facts-view] [role=alert]').waitFor({timeout:5000});
  assert.equal(await results.count(),0);
  await page.goto(base+'#admissions/data?province=湖南&major=040117TK&year=2026&type=plan');
  await scope.waitFor({timeout:7000});
  await form.locator('[name=type]').selectOption('rank');
  await page.waitForURL(url=>url.hash.includes('type=rank'),{timeout:4000});
  assert.equal(new URLSearchParams(new URL(page.url()).hash.split('?')[1]).has('major'),false,'一分一段按考生成绩统计，必须解除对专业名称的限定');
  const selectedSchool=await page.evaluate(()=>window.GaojiuAdmissionsData.schools.find(s=>s.name==='中国地质大学（武汉）'));
  await page.evaluate(()=>localStorage.setItem('gaojiu:admissions-profile:1',JSON.stringify({province:'福建',year:'2026'})));
  await page.goto(base+'#admissions/school?id='+selectedSchool.id);
  await page.getByRole('link',{name:'查询该校招生记录',exact:true}).click();
  await results.waitFor({timeout:8000});
  await form.locator('[name=type]').selectOption('plan');
  await results.waitFor({timeout:8000});
  await form.locator('[name=year]').selectOption('2026');
  await page.waitForURL(url=>url.hash.includes('year=2026'),{timeout:4000});
  await results.waitFor({timeout:8000});
  const names=await results.locator('tbody td[data-label="院校 / 对象"] strong').allTextContents();
  assert.ok(names.length>0,'福建2026计划的半角武汉校名必须能从武汉院校详情查到');
  const regular=names.filter(name=>!name.includes('(中外合作')&&!name.includes('(高校专项)'));
  assert.equal(regular.length,30,'原有 30 条普通校名均须保留');
  assert.ok(regular.every(name=>name==='中国地质大学(武汉)'),'保留原文，不得混入北京校区');
  const annotated=names.filter(name=>!regular.includes(name));
  assert.deepEqual(annotated.sort(),[
    ...Array(3).fill('中国地质大学(武汉)(高校专项)'),
    ...[1,2,3,4,5,6].map(n=>'中国地质大学(武汉)(中外合作'+n+')'),
  ].sort(),'按第522页原表完整显示所有附注，不跨校区');
  assert.match(await results.innerText(),/工商管理类/);
  await page.goto(base+'#admissions/data?province=福建&type=plan&year=2026&q='+encodeURIComponent(selectedSchool.name));
  await results.waitFor({timeout:8000});
  const original=results.locator('tbody tr').filter({hasText:'工商管理类'}).filter({hasText:'中国地质大学(武汉)'});
  assert.equal(await original.count(),2,'同一专业按科类各列一条');
  for(const subject of ['历史类','物理类']){
    const one=original.filter({hasText:subject});
    assert.equal(await one.count(),1,'从关键词查询官方全名也能找到对应科类');
    assert.match(await one.innerText(),/3 人/);
  }
  assert.doesNotMatch(await results.innerText(),/中国地质大学[(（]北京/);
  for(const [school,count] of [['南方科技大学',3],['上海科技大学',8]]){
    await page.goto(base+'#admissions/data?province=福建&type=plan&year=2026&school='+encodeURIComponent(school));
    await results.getByText(school+'(综合评价)',{exact:true}).first().waitFor({timeout:8000});
    const printed=await results.locator('tbody td[data-label="院校 / 对象"] strong').allTextContents();
    assert.equal(printed.length,count);
    assert.equal(printed.filter(n=>n===school+'(综合评价)(中外合作)').length,school==='南方科技大学'?2:0);
    assert.ok(printed.every(n=>n.startsWith(school+'(综合评价)')));
  }
  await page.goto(base+'#admissions/majors');
  await page.locator('#ad-search').fill('电子商务');
  for(const [level,code,label] of [['college','530701','高职专科'],['vocational-bachelor','330701','职业本科'],['bachelor','120801','普通本科']]){
    await page.locator('#ad-level-filter').selectOption(level,{timeout:5000});
    const card=page.locator('#ad-directory-results').getByRole('link',{name:'电子商务',exact:true});
    assert.equal(await card.count(),1);
    assert.equal(await card.getAttribute('href'),'#admissions/major?id=major-'+code);
    assert.match(await card.locator('xpath=ancestor::article').innerText(),new RegExp(label));
  }
  for(const [code,province,name,school,level] of [
    ['510209','河北','人工智能技术应用','重庆财经职业学院','高职专科'],
    ['310209','黑龙江','人工智能工程技术','上海中侨职业技术大学','职业本科'],
    ['530701','天津','电子商务','天津海运职业学院','高职专科'],
    ['120801','天津','电子商务','江西农业大学南昌商学院','普通本科'],
    ['330701','黑龙江','电子商务','兰州石化职业技术大学','职业本科']
  ]){
    await page.goto(base+'#admissions/major?id=major-'+code);
    await page.getByRole('heading',{name,exact:true}).first().waitFor({timeout:5000});
    const button=page.getByRole('link',{name:'查询目标院校',exact:true});
    await button.click();
    await page.waitForURL(u=>u.hash.includes('major='+code));
    await scope.getByText(new RegExp(level)).first().waitFor({timeout:6000});
    await page.goto(base+'#admissions/data?province='+province+'&type=plan&year=2026&major='+code+'&school='+encodeURIComponent(school));
    await results.getByText(school,{exact:true}).first().waitFor({timeout:6000});
    assert.match(await results.innerText(),new RegExp(name));
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
  }
  await page.goto(base+'#admissions/data?province=黑龙江&type=plan&year=2025&school=安徽科技工程大学');
  await results.getByText('安徽科技学院',{exact:true}).first().waitFor({timeout:6000});
  await page.goto(base+'#admissions/data?province=河南&type=plan&year=2024&school=平顶山工业职业技术学院&q=计算机应用技术');
  const variants=results.locator('tbody tr').filter({hasText:'计算机应用技术'}).filter({hasText:'文理'});
  await variants.first().waitFor({timeout:6000});
  assert.equal(await variants.count(),2);
  for(const [fee,length,places] of [['4800','3年',98],['8000','2年',40]]){
    const row=variants.filter({hasText:fee});
    assert.ok((await row.textContent()).includes(length));
    assert.ok((await row.innerText()).includes(places+' 人'));
  }
  for(const [province,code,places] of [['福建','130510TK',8],['黑龙江','350113',2]]){
    await page.goto(base+'#admissions/data?province='+province+'&type=plan&year=2026&major='+code+'&school=景德镇艺术职业大学');
    await results.getByText('景德镇艺术职业大学',{exact:true}).first().waitFor({timeout:6000});
    assert.equal(await results.locator('tbody tr').count(),1);
    assert.match(await results.innerText(),/陶瓷艺术设计/);
    assert.ok((await results.innerText()).includes(places+' 人'));
    assert.equal(await scope.locator('[data-unresolved-level]').count(),0);
  }
  const predecessor=page.locator('[data-printed-directory]');
  for(const [province,year,count] of [['黑龙江',2024,5],['黑龙江',2025,3],['福建',2024,5],['福建',2025,3],['河北',2025,11],['湖南',2024,25]]){
    await page.goto(base+'#admissions/data?province='+province+'&type=plan&year='+year+'&school=湖北三峡职业技术大学');
    await predecessor.locator('summary').waitFor({timeout:5000});
    assert.equal(await results.getByText('湖北三峡职业技术学院',{exact:true}).count(),0);
    assert.equal(await predecessor.evaluate(el=>el.open),true);
    const link=predecessor.getByRole('link').first();
    assert.equal(await link.innerText(),'湖北三峡职业技术学院 · '+province+' · '+year+' 年 · '+count+' 条');
    await link.click();
    await results.getByText('湖北三峡职业技术学院',{exact:true}).first().waitFor({timeout:6000});
    assert.equal(await results.locator('tbody tr').count(),count);
  }
  await page.goto(base+'#admissions/data?province=湖南&type=plan&school=湖北三峡职业技术大学');
  await predecessor.locator('summary').waitFor({timeout:5000});
  assert.equal(await predecessor.evaluate(el=>el.open),true);
  const localHistory=await predecessor.getByRole('link').allTextContents();
  assert.deepEqual(localHistory.slice(0,2).sort(),[
    '湖北三峡职业技术学院 · 湖南 · 2024 年 · 25 条',
    '湖北三峡职业技术学院 · 湖南 · 2025 年 · 13 条'
  ]);
  for(const query of ['province=福建&type=plan&year=2026','province=湖南&type=plan&year=2023','province=北京&type=plan&year=2025']){
    await page.goto(base+'#admissions/data?'+query+'&school=湖北三峡职业技术大学');
    await predecessor.locator('summary').waitFor({timeout:5000});
    assert.equal(await predecessor.evaluate(el=>el.open),false);
  }
  await page.goto(base+'#admissions/data?province=湖南&type=plan&year=2026&school=昆明科技职业大学');
  const printed=page.locator('[data-printed-directory]');
  await printed.locator('summary').waitFor({timeout:5000});
  assert.equal(await results.getByText('云南经贸外事职业学院',{exact:true}).count(),0);
  await printed.locator('summary').click();
  await printed.getByRole('link',{name:/云南经贸外事职业学院.*黑龙江.*2025/}).click();
  await results.getByText('云南经贸外事职业学院',{exact:true}).first().waitFor({timeout:6000});
  assert.equal(await results.locator('tbody tr').count(),2);
  await printed.locator('summary').click();
  const originSearch=printed.getByRole('searchbox');
  await originSearch.fill('合肥工业大学');
  await printed.getByRole('link',{name:/合肥工业大学\[宣城校区\].*黑龙江.*2026/}).click();
  await results.getByText('合肥工业大学[宣城校区]',{exact:true}).first().waitFor({timeout:6000});
  assert.equal(await results.locator('tbody tr').count(),7);
  // 原名链接只看当行题头，普通校区查询同时返回专项。两个入口的口径必须可见。
  const campusName='北京师范大学(珠海校区)';
  const afterChange=async action=>{
    const prev=await results.elementHandle();
    await action();
    await page.waitForFunction(old=>!old.isConnected,prev,{timeout:8000});
    await prev.dispose();
    await status.waitFor({timeout:8000});
  };
  for(const [province,all,plain,suffix,special] of [['福建',13,9,'(高校专项)',4],['西藏',8,7,'(公费)',1]]){
    await afterChange(()=>page.goto(base+'#admissions/data?'+new URLSearchParams({school:campusName,type:'plan',province,year:'2026'})));
    assert.equal(await results.locator('tbody tr').count(),all);
    for(const [name,n] of [[campusName,plain],[campusName+suffix,special]]){
      await printed.locator('summary').click();
      await originSearch.fill(campusName);
      const link=printed.getByRole('link',{name:name+' · '+province+' · 2026 年 · '+n+' 条',exact:true});
      await afterChange(()=>link.click({timeout:5000}));
      const labels=await results.locator('tbody td[data-label="院校 / 对象"] strong').allTextContents();
      assert.deepEqual(labels,Array(n).fill(name));
      assert.match(await page.locator('.ad-facts-scope').innerText(),/原名/);
      assert.equal(new URLSearchParams(page.url().split('?')[1]).get('printed'),'1');
    }
    await afterChange(()=>page.locator('[data-facts-clear-school]').click());
    assert.equal(new URLSearchParams(page.url().split('?')[1]).has('printed'),false);
  }
  // Simulate a different, unverified edition of the provincial publication.
  await page.route('**/major-coverage.json*',async route=>{
    const index=JSON.parse(await fs.readFile(path.join(root,'major-coverage.json'),'utf8'));
    for(const code of ['130502','350102'])index.unresolved[code]=[['黑龙江',2025,1,['景德镇艺术职业大学']]];
    await route.fulfill({json:index});
  });
  await page.route('**/province-23-plan-2025-*.json*',async route=>{
    const name=path.basename(new URL(route.request().url()).pathname);
    const data=JSON.parse(await fs.readFile(path.join(root,'admissions-db',name),'utf8'));
    for(const row of data.records)if(row.schoolName==='景德镇艺术职业大学')row.id='new-'+row.id;
    await route.fulfill({json:data});
  });
  await page.goto(base+'#admissions/majors');
  await page.reload();
  for(const code of ['130502','350102']){
    await page.goto(base+'#admissions/data?province=黑龙江&type=plan&year=2025&major='+code+'&school=景德镇艺术职业大学');
    const unresolved=scope.locator('[data-unresolved-level]');
    await unresolved.waitFor({timeout:5000});
    assert.equal(await results.locator('tbody tr').count(),0);
    const lead=unresolved.getByRole('link',{name:/黑龙江.*2025.*景德镇艺术职业大学/});
    await lead.click();
    await results.getByText('景德镇艺术职业大学',{exact:true}).first().waitFor({timeout:5000});
    assert.match(await results.innerText(),/视觉传达设计/);
  }
  // Compare both views. A provincial filing notice must never inflate the independent plan count.
  await page.goto(base+'#admissions/data?province=浙江&year=2026&type=plan&school=湖南科技大学&q=安全工程');
  const filing=page.locator('[data-filing-link]');
  await filing.waitFor({timeout:6000});
  // Both majors are offered by 资源环境与安全工程学院, so text search returns two plan rows.
  assert.equal(await results.locator('tbody tr').count(),2);
  const safety=results.locator('tbody tr').filter({has:page.getByText('安全工程',{exact:true})});
  assert.equal(await safety.count(),1);
  assert.match(await safety.innerText(),/招生人数\s*3 人/);
  await filing.click();
  await page.locator('[data-filing-view]').waitFor({timeout:6000});
  assert.match(await results.innerText(),/投档表列计划数\s*3 人/);
  assert.equal(await results.locator('tbody tr').count(),1);
  assert.match(await results.innerText(),/湖南科技大学/);
  assert.match(await results.innerText(),/安全工程/);
  await page.reload();
  await page.locator('[data-filing-view]').waitFor({timeout:6000});
  assert.equal(await page.locator('[data-facts-form] select[name=type]').inputValue(),'quota');
  await page.locator('[data-plan-link]').click();
  await filing.waitFor({timeout:6000});
  assert.doesNotMatch(await results.innerText(),/投档表列计划数/);
  await page.goto(base+'#admissions/data?province=山东&year=2025&type=quota&school=清华大学&q=文科试验班类');
  await results.getByText(/原表最低位次.*前50名/).first().waitFor({timeout:6000});
  assert.match(await results.innerText(),/投档表列计划数\s*3 人/);
  await page.goto(base+'#admissions/data?province=山东&year=2026&type=quota');
  await results.locator('.ad-empty').waitFor({timeout:6000});
  assert.equal(await results.locator('tbody tr').count(),0);
  await page.goto(base+'#admissions/data?province=浙江&year=2025&type=plan&school=中央民族大学&category=综合');
  await filing.waitFor({timeout:6000});
  assert.equal(await results.locator('tbody tr').count(),25);
  await filing.click();
  await page.locator('[data-filing-view]').waitFor({timeout:6000});
  assert.equal(await results.locator('tbody tr').count(),25);
  assert.equal(await page.locator('[data-facts-form] select[name=category]').inputValue(),'');
  await page.locator('[data-facts-form] select[name=province]').selectOption('山东');
  await page.waitForFunction(()=>new URLSearchParams(location.hash.split('?')[1]).get('province')==='山东');
  await page.locator('[data-filing-view]').waitFor({timeout:6000});
  assert.equal(await page.locator('[data-facts-form] select[name=type]').inputValue(),'quota');
  assert.equal(await results.locator('tbody tr').count(),24);
  await page.goto(base+'#admissions/data?province=浙江&year=2025&type=plan&major=080901');
  await filing.waitFor({timeout:6000});
  await filing.click();
  await page.locator('[data-filing-view]').waitFor({timeout:6000});
  assert.equal(await page.locator('[data-facts-form] input[name=q]').inputValue(),'计算机科学与技术');
  await page.locator('[data-plan-link]').click();
  await scope.waitFor({timeout:6000});
  assert.equal(new URLSearchParams(new URL(page.url()).hash.split('?')[1]).get('major'),'080901');
  assert.equal(await page.locator('[data-facts-form] input[name=q]').inputValue(),'');
  assert.deepEqual(errors,[]);
  console.log('通过专业入口、福建及黑龙江逐校计划、刷新、切省、广东未来年份、档案隔离及窄屏回归');
 }finally{await browser.close();await new Promise(r=>server.close(r))}
})().catch(e=>{console.error(e);process.exitCode=1});
