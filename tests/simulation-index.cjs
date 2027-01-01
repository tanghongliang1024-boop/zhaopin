'use strict';
const withBrowser=require('./voluntary-browser.cjs');
// Isolated, static GET requests. Hold the full catalogue off the critical path
// and exercise the browser's actual fetch integrity check on invalid bytes.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {chromium}=require('playwright');
const site=process.env.SIMULATION_INDEX_SITE;
if(site)assert.ok(['https://139.199.78.12/zhaopin/','https://tanghongliang1024-boop.github.io/zhaopin/'].includes(site));
const base=site||'https://simulation.test/zhaopin/';
const compact='simulation-index.json',full='admissions-db/manifest.json';
const profile={province:'湖南',year:'2026',batch:'本科批',examType:'普通类',track:'新高考选科',
  subjects:['物理','化学','生物'],score:'600',rank:'18876',scoreMode:'estimate'};
const read=file=>fs.readFileSync(path.join('dist',file));
const history=require('./voluntary-responses.cjs').requiredFiles(JSON.parse(read(full)),'history');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const btn=(p,name)=>p.getByRole('button',{name,exact:true});
// A previous tab must not make a new lookup wait for its full directory.
// Keep the response pending until the new page has already shown a result.
async function switchDetail(browser,mode,width){
  const ctx=await browser.newContext({viewport:{width,height:812},serviceWorkers:'block'});
  const page=await ctx.newPage(),pending=Promise.withResolvers(),errors=[],catalogs=[];
  page.setDefaultTimeout(8000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{
    const req=route.request(),url=req.url();
    if(!url.startsWith(base)||req.method()!=='GET'){errors.push('unexpected destination or method '+req.method());return route.abort()}
    const file=url.slice(base.length).split(/[?#]/)[0]||'index.html';
    if(file===full||file===compact)catalogs.push(file);
    if(file===full){
      await pending.promise;
      return route.fulfill({status:503,body:''});
    }
    return route.fulfill({path:path.join('dist',file)});
  });
  await withBrowser.checkPage(ctx,page,errors,async()=>{
    await page.clock.setFixedTime(new Date('2026-12-29T02:00:00Z'));
    if(mode==='plans')await page.addInitScript(p=>localStorage.setItem('gaojiu:admissions-profile:1',JSON.stringify(p)),profile);
    await Promise.all([page.waitForRequest(base+full),page.goto(base+'#admissions/data?province=湖南&type=rank&year=2026')]);
    await page.locator('.ad-nav a[href="#admissions/'+mode+'"]').click();
    const dialog=page.getByRole('dialog',{name:'请填写您的高考信息'});
    if(mode==='profile'){
      await dialog.locator('[name=province]').selectOption('湖南');
      for(const name of profile.subjects)await dialog.getByRole('checkbox',{name,exact:true}).check();
      await dialog.getByRole('spinbutton',{name:'预估分数'}).fill('600');
    }
    const result=mode==='plans'?page.locator('[data-rec-search]'):dialog.locator('.exam-range').filter({hasText:/2026 年.*18876/});
    await result.waitFor();
    assert.deepEqual(catalogs,[full,compact]);
    const response=page.waitForResponse(base+full);
    pending.resolve();
    assert.equal((await response).status(),503);
    if(mode==='plans'){
      await result.fill('武汉大学');
      await page.locator('[data-band="全部"]').click();
      assert.equal(await page.locator('.rec-expand[data-group="213"]').innerText(),'可填专业(1)');
    }else{
      assert.equal(await dialog.getByRole('spinbutton',{name:'对应位次'}).inputValue(),'18876');
    }
    assert.deepEqual(catalogs,[full,compact]);
    assert.deepEqual(errors,[]);
  },{release:()=>pending.resolve()});
  console.log('PASS switch from held detail, late 503',mode,width);
}

// The year inferred from the directory must never change because an invalid
// copy made the newest file disappear. Never read an older year in that case.
async function corruptFallback(browser,mode,entryMode,detailFirst=false){
  let entry;
  if(entryMode){
    const html=read('index.html').toString();
    entry=html.replace(/ data-simulation-manifest="[^"]*"/,entryMode==='missing'?'':' data-simulation-manifest="broken"');
    assert.notEqual(entry,html);
    assert.match(entry,/data-simulation-index="sha256-[^"]+"/);
    assert.match(entry,/data-rank-integrity="[^"]+"/);
  }
  const ctx=await browser.newContext({viewport:{width:375,height:812},serviceWorkers:'block'});
  const page=await ctx.newPage(),errors=[],catalogs=[],rankFiles=[];
  page.setDefaultTimeout(8000);
  const manifest=JSON.parse(read(full)),hn=manifest.provinces.find(p=>p.province==='湖南');
  const part=hn.files.find(f=>f.type==='rank'&&f.year===2026);
  if(mode==='type')part.type=['rank'];
  else if(mode==='duplicate')hn.files.push(part);
  else{
    hn.files=hn.files.filter(f=>f!==part);
    hn.counts.rank-=part.records;
    hn.yearsByType.rank=hn.yearsByType.rank.filter(y=>y!==2026);
  }
  let recovered=false;
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
    const req=route.request(),url=req.url();
    if(!url.startsWith(base)||req.method()!=='GET'){errors.push('unexpected destination or method '+req.method());return route.abort()}
    const file=url.slice(base.length).split(/[?#]/)[0]||'index.html';
    if(file==='index.html'&&entry)return route.fulfill({body:entry,contentType:'text/html'});
    if(file.includes('-rank-'))rankFiles.push(file);
    if(file===compact||file===full)catalogs.push(file);
    if(!recovered&&!detailFirst&&file===compact)return route.fulfill({status:503,body:''});
    if(!recovered&&file===full)return route.fulfill({json:manifest});
    return route.fulfill({path:path.join('dist',file)});
  });
  await withBrowser.checkPage(ctx,page,errors,async()=>{
    await page.clock.setFixedTime(new Date('2027-01-01T03:00:00Z'));
    if(detailFirst){
      await page.goto(base+'#admissions/data?province=湖南&type=rank&year=2026');
      await page.locator('[data-facts-view] [data-facts-form],[data-facts-view] [role=alert]').first().waitFor();
    }else await page.goto(base+'#admissions/profile');
    const original=await page.evaluateHandle(()=>document);
    if(detailFirst){
      await page.locator('.ad-nav a[href="#admissions/profile"]').click();
    }
    const dialog=page.getByRole('dialog',{name:'请填写您的高考信息'});
    await dialog.locator('[name=province]').selectOption('湖南');
    for(const name of profile.subjects)await dialog.getByRole('checkbox',{name,exact:true}).check();
    const score=dialog.getByRole('spinbutton',{name:'预估分数'}),rank=dialog.getByRole('spinbutton',{name:'对应位次'});
    const hint=dialog.locator('.exam-range');
    await score.fill('600');
    await hint.filter({hasText:/查询失败|同分位次|未收录对应分数/}).waitFor();
    if(detailFirst){
      assert.equal(await rank.inputValue(),'18876');
      assert.match(await hint.innerText(),/2026 年.*18876/);
      assert.deepEqual(catalogs,[compact]);
    }else{
      assert.equal(await rank.inputValue(),'');
      assert.match(await hint.innerText(),/查询失败/);
      assert.deepEqual(catalogs,entry?[compact]:[compact,full]);
      assert.deepEqual(rankFiles,[]);
    }
    recovered=true;
    await score.fill('601');
    await hint.filter({hasText:/2026 年.*18383/}).waitFor();
    assert.equal(await rank.inputValue(),'18383');
    await score.fill('600');
    await hint.filter({hasText:/2026 年.*18876/}).waitFor();
    assert.equal(await rank.inputValue(),'18876');
    assert.deepEqual(catalogs,detailFirst?[compact]:entry?[compact,compact]:[compact,full,compact]);
    assert.equal(await original.evaluate(d=>d===document),true);
    assert.deepEqual(rankFiles,['admissions-db/province-43-rank-2026-01.json']);
    assert.deepEqual(errors,[]);
  });
  console.log('PASS rejected corrupt fallback and recovered',mode,entryMode||'pinned',detailFirst?'detail first':'score first');
}

// Keep both catalogues genuine. A faulty 200 can have the right shape,
// record count, year and score while still carrying the wrong rank.
async function corruptRank(browser,mode,fallback,indexOverride){
  let entry;
  if(indexOverride){
    const html=read('index.html').toString();
    entry=html.replace(/ data-simulation-index="[^"]*"/,indexOverride==='missing'?'':' data-simulation-index="sha256-invalid"');
    assert.notEqual(entry,html);
    assert.match(entry,/data-rank-integrity="[^"]+"/);
    assert.match(entry,/data-simulation-manifest="sha256-[^"]+"/);
  }
  const ctx=await browser.newContext({viewport:{width:fallback?1280:375,height:812},serviceWorkers:'block'});
  const page=await ctx.newPage(),errors=[],catalogs=[],rankFiles=[];
  page.setDefaultTimeout(8000);
  const rankFile='admissions-db/province-43-rank-2026-01.json';
  const source=JSON.parse(read(rankFile)),rows=source.records;
  const selected=rows.filter(r=>r.category==='物理类'&&r.score===600);
  assert.equal(selected.length,1);
  assert.equal(selected[0].cumulative,18876);
  let damaged;
  switch(mode){
    case 'wrongYear': damaged=read('admissions-db/province-43-rank-2025-01.json');break;
    case 'empty': damaged=JSON.stringify({records:[]});break;
    case 'missing': damaged=JSON.stringify({records:rows.filter(r=>r!==selected[0])});break;
    case 'sameSize': {
      const data=read(rankFile).toString(),marker=JSON.stringify(selected[0]);
      assert.equal(data.split(marker).length,2);
      damaged=data.replace(marker,JSON.stringify({...selected[0],cumulative:18875}));
      assert.equal(Buffer.byteLength(damaged),Buffer.byteLength(data));
      assert.notEqual(damaged,data);
      break;
    }
    case 'invalid': damaged='not json';break;
    case '503': damaged='';break;
    default: throw new Error('unknown mode');
  }
  let healthy=false;
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
    const req=route.request(),url=req.url();
    if(!url.startsWith(base)||req.method()!=='GET'){errors.push('unexpected destination or method '+req.method());return route.abort()}
    const file=url.slice(base.length).split(/[?#]/)[0]||'index.html';
    if(file===compact||file===full)catalogs.push(file);
    if(file==='index.html'&&entry)return route.fulfill({body:entry,contentType:'text/html'});
    if(fallback&&file===compact)return route.fulfill({status:503,body:''});
    if(file.includes('-rank-'))rankFiles.push(file);
    if(file===rankFile&&!healthy)return route.fulfill({status:mode==='503'?503:200,
      body:damaged,contentType:'application/json'});
    return route.fulfill({path:path.join('dist',file)});
  });
  await withBrowser.checkPage(ctx,page,errors,async()=>{
    await page.clock.setFixedTime(new Date('2027-01-01T03:00:00Z'));
    await page.goto(base+'#admissions/profile');
    const dialog=page.getByRole('dialog',{name:'请填写您的高考信息'});
    await dialog.locator('[name=province]').selectOption('湖南');
    for(const name of profile.subjects)await dialog.getByRole('checkbox',{name,exact:true}).check();
    const score=dialog.getByRole('spinbutton',{name:'预估分数'}),rank=dialog.getByRole('spinbutton',{name:'对应位次'});
    const hint=dialog.locator('.exam-range');
    const initial=await page.evaluateHandle(()=>document);
    await score.fill('600');
    await hint.filter({hasText:/查询失败|同分位次|未收录对应分数/}).waitFor();
    assert.equal(await rank.inputValue(),'','不得回填错误位次');
    assert.match(await hint.innerText(),/查询失败/);
    assert.deepEqual(rankFiles,[rankFile]);
    healthy=true;
    for(const [value,expected] of [['601','18383'],['600','18876'],['606','16047']]){
      await score.fill(value);
      await hint.filter({hasText:new RegExp('2026 年.*'+expected)}).waitFor();
      assert.equal(await rank.inputValue(),expected);
    }
    // An intact file only groups values below 100. This is not a failed
    // lookup and must not trigger retries or invent a rank for 99 points.
    await score.fill('99');
    await hint.filter({hasText:/2026 年.*未收录对应分数/}).waitFor();
    assert.equal(await rank.inputValue(),'');
    await score.fill('600');
    await hint.filter({hasText:/2026 年.*18876/}).waitFor();
    assert.equal(await rank.inputValue(),'18876');
    assert.deepEqual(catalogs,indexOverride?[full]:fallback?[compact,full]:[compact]);
    assert.deepEqual(rankFiles,[rankFile,rankFile]);
    assert.equal(await initial.evaluate(doc=>doc===document),true,'恢复不应重载原页面');
    await initial.dispose();
    assert.deepEqual(errors,[]);
  });
  console.log('PASS rank file recovery',mode,indexOverride||(fallback?'full':'compact'));
}

async function check(browser,mode,width){
  const ctx=await browser.newContext({viewport:{width,height:820},hasTouch:width<760,serviceWorkers:'block',reducedMotion:'reduce'});
  const page=await ctx.newPage(),requests=[],errors=[],checks=[];
  const failure=['missing','stale','tampered'].includes(mode);
  page.setDefaultTimeout(site?45000:8000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',req=>{
    const file=req.url().slice(base.length).split(/[?#]/)[0]||'index.html';
    if(failure&&file===compact)return;
    checks.push((async()=>{
      const r=await req.response();
      assert.ok(r,file+' missing response');
      assert.equal(r.status(),200,file);
      assert.equal(r.fromServiceWorker(),false);
      assert.equal(sha(await r.body()),sha(read(file)),file);
    })().catch(e=>errors.push(e.message)));
  });
  await page.route('**/*',r=>{
    const req=r.request(),url=req.url();
    if(!url.startsWith(base)||req.method()!=='GET'){errors.push('unexpected destination or method '+req.method());return r.abort()}
    const file=url.slice(base.length).split(/[?#]/)[0]||'index.html';
    requests.push(file);
    if(site)return r.continue();
    if(file===compact&&failure){
      if(mode==='missing')return r.fulfill({status:404,body:''});
      // Both bodies are valid JSON. One changes only whitespace. The other
      // removes the current province and is unusable if accepted as genuine.
      const body=read(file);
      if(mode==='tampered')return r.fulfill({body:Buffer.concat([body,Buffer.from(' ')]),contentType:'application/json'});
      const stale=JSON.parse(body);
      stale.provinces=stale.provinces.filter(p=>p.province!=='湖南');
      return r.fulfill({json:stale});
    }
    return r.fulfill({path:path.join(width===1280?'.':'dist',file)});
  });
  const calls=f=>requests.filter(s=>s===f).length;
  await withBrowser.checkPage(ctx,page,errors,async()=>{
    await page.clock.setFixedTime(new Date('2026-12-29T02:00:00Z'));
    await page.addInitScript(p=>localStorage.setItem('gaojiu:admissions-profile:1',JSON.stringify(p)),profile);
    const hash=mode==='detail'?'#admissions/data?province=湖南&type=rank&year=2026':'#admissions/plans';
    await page.goto(base+hash,{waitUntil:'domcontentloaded'});
    if(mode==='detail'){
      await page.getByText('查询结果',{exact:false}).first().waitFor();
      assert.ok(requests.includes('admissions-db/province-43-rank-2026-01.json'));
    }else{
      const field=page.locator('[data-rec-search]');
      await field.waitFor();
      const elapsed=await page.evaluate(()=>Math.round(performance.now()));
      console.log('SEARCH',mode,width,elapsed,'ms');
      assert.ok(elapsed<=45000,'search must be visible within 45s from navigation');
      assert.equal(calls(compact),1,'simulation directory');
      assert.equal(calls(full),failure?1:0,'full catalogue request');
      await field.fill('武汉大学');
      await page.locator('[data-band="全部"]').click();
      const button=page.locator('.rec-expand[data-group="213"]');
      assert.equal(await button.innerText(),'可填专业(1)');
      const card=page.locator('.rec-card').filter({has:button});
      assert.match((await card.innerText()).replace(/\s/g,''),/最低分606分最低位次16047名比我位次靠前2829名等效分606分等效分差高6分/);
      await button.click();
      const picker=page.getByRole('dialog',{name:'可填专业'});
      await btn(picker.locator('.md-card').filter({hasText:'药学'}),'加入志愿表').click();
      await btn(picker,'专业1').waitFor();
      assert.equal(await page.evaluate(()=>GaojiuChoices.getItem('gaojiu:admissions-plans:1')),null);
      await btn(picker,'保存志愿').click();
      await picker.waitFor({state:'detached'});
      await btn(page.locator('.vs-nav'),'志愿表(1)').click();
      const row=page.locator('.vs-main .vs-row[data-index="1"]');
      await btn(row,'已填专业1').click();
      assert.match(await row.locator('.vs-major').first().innerText(),/药学.*中外合作办学.*专业代码\s*078/s);
      // The UI must initiate the history requests itself.
      for(const file of history)assert.equal(calls(file),1,file);
    }
    await Promise.all(checks);
    assert.deepEqual(errors,[]);
    assert.equal(checks.length+(failure?1:0),requests.length);
    assert.equal(calls(full),mode==='detail'||failure?1:0);
    assert.equal(calls(compact),mode==='detail'?0:1);
  },{drain:()=>Promise.all(checks)});
  console.log('PASS',base,width,mode,'index',calls(compact),'full',calls(full),'verified',checks.length);
}
(async()=>{
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||(process.platform==='win32'?'chrome':undefined)});
  const scenarios=[['normal',1280],['normal',375],['detail',375]];
  if(!site)scenarios.push(['missing',375],['tampered',1280],['stale',375]);
  const failed=[];
  await withBrowser(browser,async()=>{
    if(!site)for(const override of ['missing','invalid']){
      try{await corruptRank(browser,'sameSize',override==='invalid',override)}
      catch(e){console.error('FAIL rank metadata',override,e.message);failed.push(e)}
    }
    if(!site)for(const viaFull of [false,true])for(const mode of ['503','invalid','wrongYear','empty','missing','sameSize']){
      try{await corruptRank(browser,mode,viaFull)}
      catch(e){console.error('FAIL rank file',mode,viaFull?'full':'compact',e.message);failed.push(e)}
    }
    if(!site)for(const entry of ['missing','broken'])for(const first of [false,true]){
      try{await corruptFallback(browser,'older',entry,first)}
      catch(e){console.error('FAIL full integrity',entry,first,e.message);failed.push(e)}
    }
    if(!site)for(const mode of ['type','duplicate','older'])try{await corruptFallback(browser,mode)}
    catch(e){console.error('FAIL recovery',mode,e.message);failed.push(e)}
    if(!site)for(const args of [['profile',375],['plans',1280]])try{await switchDetail(browser,...args)}
    catch(e){console.error('FAIL switch',...args,e.message);failed.push(e)}
    for(const args of scenarios)try{await check(browser,...args)}
    catch(e){console.error('FAIL',...args,e.message);failed.push(e)}
    if(!site)await require('./fixtures/admissions-closing.cjs')(browser,[
      ['directory',b=>check(b,'normal',375)],
      ['closing read',b=>check(b,'normal',1280),true],
      ['switch',b=>switchDetail(b,'profile',375)],
      ['fallback',b=>corruptFallback(b,'older')],
      ['rank file',b=>corruptRank(b,'sameSize',false)],
    ]);
    assert.equal(failed.length,0,'simulation index scenarios');
  });
})().catch(e=>{console.error(e);process.exitCode=1});
