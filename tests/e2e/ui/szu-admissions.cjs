const {chromium}=require('@playwright/test');
const path=require('node:path');
const assert=require('node:assert/strict');

(async()=>{
 const base='http://localhost:44871/',root=path.resolve(process.env.SITE_ROOT||'dist');
 const browser=await chromium.launch({headless:true,...(process.env.BROWSER_CHANNEL?{channel:process.env.BROWSER_CHANNEL}:{})});
 try {
  const page=await browser.newPage({viewport:{width:390,height:886}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    const file=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':decodeURIComponent(url.pathname)));
    if(url.origin+'/'!==base||!file.startsWith(root+path.sep))return route.abort();
    return route.fulfill({path:file}).catch(()=>route.abort());
  });
  const results=page.locator('.ad-facts-results');
  const form=page.locator('[data-facts-form]');
  const search=async(province,year,type,count,firstSchoolMarker)=>{
    await page.goto(base+'#admissions/data?'+new URLSearchParams({province,school:'深圳大学',year,type}));
    await results.locator('[role=status]').filter({hasText:'共 '+count+' 条'}).waitFor({timeout:8000});
    assert.equal(await form.locator('[name=province]').inputValue(),province);
    assert.equal(await form.locator('[name=year]').inputValue(),year);
    assert.equal(await form.locator('[name=type]').inputValue(),type);
    assert.match(await results.innerText(),firstSchoolMarker);
    assert.equal(await results.locator('tbody tr').count(),Math.min(40,count));
    console.log(province,year,type,count);
  };
  for(const [province,total] of [['湖南',37+35+37+5+5+5],['广东',705+30+7+28+8]]){
    await page.goto(base+'#admissions/schools');
    await page.evaluate(p=>localStorage.setItem('gaojiu:admissions-profile:1',JSON.stringify({province:p,year:'2026'})),province);
    await page.locator('#ad-search').fill('深圳大学');
    await page.getByRole('link',{name:'查看院校',exact:true}).first().click();
    await page.getByRole('link',{name:'查询该校招生记录',exact:true}).click();
    await results.locator('[role=status]').filter({hasText:'共 '+total+' 条'}).waitFor({timeout:8000});
    assert.equal(await form.locator('[name=province]').inputValue(),province);
    console.log(province,'院校页',total);
  }
  await search('河北','2026','admission',25,/深圳大学\[公办\]/);
  await search('福建','2026','plan',34,/深圳大学\(中外合作\)/);
  assert.equal(await results.locator('tbody tr').filter({hasText:'深圳大学(中外合作)'}).count(),3);
  assert.equal(await results.locator('tbody tr').count(),31+3);
  await search('湖南','2024','plan',37,/深圳大学/);
  await search('湖南','2025','plan',35,/人工智能（IEEE荣誉班）/);
  await search('湖南','2026','plan',37,/人工智能（IEEE荣誉班）/);
  assert.equal(await results.locator('a[href="https://zs.szu.edu.cn/info/1022/6412.htm"]').count(),37);
  await search('湖南','2026','admission',5,/专业组 105/);
  assert.doesNotMatch(await results.innerText(),/人工智能（IEEE荣誉班）/);
  for(const [year,count] of [['2024',137],['2025',147],['2026',165]])
    await search('广东',year,'plan',count,/新闻传播学类/);
  await form.locator('[name=q]').fill('人工智能');
  await form.getByRole('button',{name:'查询',exact:true}).click();
  const ai=results.locator('tbody tr').filter({hasText:'人工智能（253）'});
  await ai.waitFor({timeout:8000});
  assert.match(await ai.innerText(),/94 人/);
  assert.equal(await ai.locator('.ad-facts-origin a').first().getAttribute('href'),'https://zs.szu.edu.cn/images/22/gdjh.pdf');
  await search('广东','2024','admission',30+7,/深圳大学\(地方专项\)/);
  assert.equal(await results.locator('tbody tr').filter({hasText:'深圳大学(中外合作办学)'}).count(),1);
  for(const [year,count] of [['2025',111+28+8],['2026',145]])
    await search('广东',year,'admission',count,/网络与新媒体（传腾班）/);
  assert.deepEqual(errors,[]);
  console.log('招生静态页面与公开分片通过，隔离外部网络，无身份服务或数据库');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
