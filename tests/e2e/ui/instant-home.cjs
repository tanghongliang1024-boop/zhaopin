const {before, after, test} = require('node:test');
const assert = require('node:assert/strict');
const {chromium, webkit, expect} = require('@playwright/test');
const {readFile} = require('node:fs/promises');
const path = require('node:path');
const {gzipSync} = require('node:zlib');

const root = path.resolve(process.env.SITE_ROOT || '.');
const base = 'https://home.example.test/zhaopin/';
const board = ['jobs.js','positions.js','workbook.js','job-snapshot-client.js','updates.js','app.js'];
const catalogue = ['admissions-data.js','major-query.js','school-profile.js','admissions-db/manifest.json','admissions-db/simulation-index.json'];
const cold = [...board, ...catalogue, 'paper-catalog.js','growth.js','admissions.js','admissions-preview.js'];
let browser;
before(async () => {
  browser = process.env.BROWSER_CHANNEL==='webkit'?await webkit.launch():
    await chromium.launch({channel:process.env.BROWSER_CHANNEL});
});
after(async () => {await browser?.close();});

function gate() {
  let release;
  const pending = new Promise(resolve => {release = resolve;});
  return {pending, release};
}

async function visit(t, {hash='', js=true, intercept, saved, mobile=false}={}) {
  const page = await browser.newPage({javaScriptEnabled:js, serviceWorkers:'block',
    viewport:mobile ? {width:375,height:812} : {width:1280,height:900}});
  t.after(() => page.close());
  page.setDefaultTimeout(10000);
  const requests = [], errors = [];
  if (js) await page.clock.setFixedTime(new Date('2026-12-06T04:00:00Z'));
  let bytes = 0, gzip = 0;
  page.on('pageerror', err => errors.push(err.message));
  if (saved) await page.addInitScript(identity => localStorage.setItem('gaojiu:portal:1',JSON.stringify({identity})),saved);
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin==='https://raw.githubusercontent.com' && url.pathname.endsWith('/job-data/manifest.json')) {
      return route.fulfill({status:503,headers:{'access-control-allow-origin':'*'},body:'{}'});
    }
    if (!url.href.startsWith(base) || route.request().method()!=='GET') {
      errors.push('Unexpected request to '+url.origin+url.pathname);
      return route.abort();
    }
    const file = decodeURIComponent(url.pathname.slice('/zhaopin/'.length)) || 'index.html';
    assert.ok(path.resolve(root,file).startsWith(root+path.sep));
    requests.push(file);
    if (await intercept?.(file,route)) return;
    const body = await readFile(path.join(root,file));
    bytes += body.length;
    gzip += gzipSync(body).length;
    await route.fulfill({body,contentType:({html:'text/html',css:'text/css',js:'application/javascript',
      json:'application/json'})[path.extname(file).slice(1)]||'application/octet-stream'});
  });
  const noDownloads = files => assert.deepEqual(requests.filter(file => files.includes(file)),[]);
  const portal = page.locator('#portalApp');
  await page.goto(base+hash,{waitUntil:'commit'});
  return {page,portal,requests,noDownloads,errors,bytes:()=>bytes,gzip:()=>gzip};
}

test('HTML alone gives mobile visitors both working links and a real published snapshot',async t => {
  const {page,portal,requests} = await visit(t,{js:false,mobile:true});
  await page.waitForLoadState();
  assert.doesNotMatch(await portal.innerText(),/正在准备/);
  assert.equal(await portal.locator('h1').count(),1);
  assert.equal(await portal.locator('[data-entry-count]').count(),4);
  assert.equal(await portal.locator('[data-choose-identity]').count(),0);
  for (const target of ['admissions','positions']) {
    const link = portal.locator('a[href="#'+target+'"]');
    await expect(link).toBeVisible();
    await link.click();
    assert.equal(new URL(page.url()).hash,'#'+target);
  }
  assert.ok(requests.filter(file => file.endsWith('.css')).length <= 3);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),375);
});

test('mobile navigation fits in one row and does not cover either primary action',async t => {
  const {page,portal} = await visit(t,{mobile:true});
  await expect(portal.locator('[data-choose-identity]')).toHaveCount(2);
  for (const [width,height] of [[375,812],[390,844],[320,800],[375,667]]) {
    await page.setViewportSize({width,height});
    const layout=await page.evaluate(()=>{
      const nav=document.querySelector('.gj-bottom-nav');
      const box=nav.getBoundingClientRect();
      return {
        rows:new Set([...nav.children].map(a=>a.offsetTop)).size,
        blocked:[...document.querySelectorAll('#portalApp .gj-primary')].filter(a=>{
          const rect=a.getBoundingClientRect();
          return rect.bottom>box.top || rect.height<44 || rect.width<44;
        }).map(a=>a.textContent),
        overflow:document.documentElement.scrollWidth>innerWidth || nav.scrollWidth>innerWidth
      };
    });
    assert.deepEqual(layout,{rows:1,blocked:[],overflow:false},width+'px');
  }
});

// Project budgets cover the entire cold entry, including the shared account SDK.
for (const [hash,ready,maxRaw,maxGzip] of [
  ['#home','#portalApp [data-choose-identity]',400000,120000],
  ['#admissions','#admissionsApp [data-plan-years]',650000,180000],
  ['#positions','#careerLanding input[type=search]',480000,145000],
]) test(hash+' is useful on mobile without either full catalogue and stays within budget',async t => {
  const {page,requests,noDownloads,errors,bytes,gzip} = await visit(t,{hash,mobile:true});
  await page.waitForLoadState();
  await expect(page.locator(ready).first()).toBeVisible();
  if (hash==='#positions') await expect(page.locator('[data-career-tool=resume]')).toBeVisible();
  noDownloads([...catalogue,...board,'paper-catalog.js','growth.js']);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),375);
  console.log(hash+' '+requests.length+' resources, '+bytes()+' bytes, '+gzip()+' gzip bytes');
  assert.ok(bytes()<=maxRaw,bytes()+' > '+maxRaw);
  assert.ok(gzip()<=maxGzip,gzip()+' > '+maxGzip);
  assert.deepEqual(errors,[]);
});

test('lazy simulation preserves exam dates, loads once on demand and recovers from a failed request',async t => {
  let fail=true;
  const {page,requests,noDownloads,errors}=await visit(t,{hash:'#admissions',mobile:true,intercept:(file,route)=>{
    if(file==='simulation.js'&&fail){fail=false;return route.abort().then(()=>true)}
  }});
  await expect(page.locator('[data-plan-years]')).toBeVisible();
  noDownloads(['simulation.js','voluntary.js','admissions-data.js']);
  const navigate=hash=>page.evaluate(path=>location.hash=path,hash);
  await navigate('#admissions/profile');
  await expect(page.locator('#sectionStatus button')).toBeVisible();
  assert.equal(requests.filter(f=>f==='simulation.js').length,1);
  await page.locator('#sectionStatus button').click();
  const field=page.locator('#ad-profile-form [name=year]');
  await expect(field).toBeVisible();
  assert.ok((await field.locator('option').allTextContents()).includes('高一2029年高考'));
  await field.selectOption('2029');
  const form=page.locator('#ad-profile-form');
  await form.locator('[name=province]').selectOption('湖南');
  for(const s of ['物理','化学','生物'])await form.locator('input[value="'+s+'"]').check();
  await form.locator('[name=score]').fill('600');
  await form.getByRole('button',{name:'保存高考信息',exact:true}).click();
  await page.waitForURL('**/#admissions/plans');
  await expect(page.locator('#ad-manage')).toBeVisible();
  assert.equal(await page.evaluate(()=>GaojiuAdmissions.getProfile().year),'2029');
  assert.equal(requests.filter(f=>f==='simulation.js').length,2);
  assert.equal(requests.filter(f=>f==='voluntary.js').length,1);
  assert.deepEqual(errors,[]);
});

test('all 31 provincial previews and the national preview render the same totals, examples and links as the complete release',async t => {
  const {page,noDownloads,errors}=await visit(t,{hash:'#admissions'});
  await expect(page.locator('[data-plan-years]')).toBeVisible();
  noDownloads([...catalogue,...board]);
  const provinces=await page.evaluate(()=>{
    const preview=window.GaojiuAdmissionsPreview;
    const regions=['',...preview.manifest.provinces.map(row=>row.province)];
    const mount=province=>{
      const host=document.createElement('section');
      host.hidden=true;
      host.innerHTML=window.GaojiuAdmissionsFacts.summaryShell();
      document.body.append(host);
      window.GaojiuAdmissionsFacts.mountSummary(host,{province});
      return host;
    };
    for(const province of regions)mount(province).className='preview';
    // Compare the rendered links as well as totals against the old full-manifest path.
    delete window.GaojiuAdmissionsPreview;
    for(const province of regions)mount(province).className='complete';
    return regions;
  });
  assert.equal(new Set(provinces).size,32);
  await expect(page.locator('section.complete [data-plan-years]')).toHaveCount(32);
  const differences=await page.evaluate(()=>{
    const full=document.querySelectorAll('section.complete');
    return [...document.querySelectorAll('section.preview')].flatMap((section,index)=>
      section.innerHTML===full[index].innerHTML?[]:[index]);
  });
  assert.deepEqual(differences.map(i=>provinces[i]),[]);
  assert.deepEqual(errors,[]);
});

test('a landing-page visitor can open papers without the board and switch to preference filters',async t => {
  const {page,noDownloads,requests,errors}=await visit(t,{hash:'#positions',mobile:true});
  await page.locator('[data-career-tool=papers]').click();
  await expect(page.getByLabel('试卷地区')).toBeVisible();
  noDownloads([...catalogue,...board]);
  await page.getByRole('button',{name:'关闭求职工具'}).click();
  await page.locator('[data-career-tool=smart]').click();
  await expect(page.locator('#eligibilityPanel [name=year]')).toBeVisible();
  assert.equal(requests.filter(file=>file==='paper-catalog.js').length,1);
  assert.deepEqual(errors,[]);
});

test('a resume started before the account SDK arrives keeps its text and gains account controls',async t => {
  const sdk=gate();
  const {page,noDownloads,errors}=await visit(t,{hash:'#positions',mobile:true,
    intercept:async file=>{if(file.startsWith('supabase-'))await sdk.pending;}});
  const draft=page.locator('#ct-resume-text');
  try {
    await page.locator('[data-career-tool=resume]').click();
    await draft.fill('合成草稿：浏览器测试。');
  } finally {sdk.release();}
  await page.waitForLoadState();
  await expect(page.locator('#careerToolPanel').getByRole('button',{name:'登录或注册'})).toBeVisible();
  await expect(draft).toHaveValue('合成草稿：浏览器测试。');
  noDownloads(board);
  assert.deepEqual(errors,[]);
});

for (const hash of ['#positions','#my']) test(hash+' a late paper catalogue cannot replace a newer resume draft',async t => {
  const delay=gate();
  const {page,requests,noDownloads,errors}=await visit(t,{hash,mobile:true,
    intercept:async file=>{if(file==='paper-catalog.js')await delay.pending;}});
  const entry=name=>page.locator(hash==='#my'?'#myApp [data-shell-action="'+name+'"]':'[data-career-tool="'+name+'"]');
  const draft=page.locator('#ct-resume-text');
  try {
    await entry('papers').click();
    await expect.poll(()=>requests.includes('paper-catalog.js')).toBe(true);
    await entry('resume').click();
    await draft.fill('合成草稿：完成课程项目。');
  } finally {delay.release();}
  await page.waitForFunction(()=>typeof window.CareerTools?.papers==='function');
  await expect(page.locator('#careerToolTitle')).toHaveText('简历优化');
  await expect(draft).toHaveValue('合成草稿：完成课程项目。');
  noDownloads(board);
  assert.deepEqual(errors,[]);
});

test('presentation hints preserve stored filters on reload while explicit shared links reset them',async t => {
  const {page,errors}=await visit(t,{hash:'#positions'});
  await page.getByRole('link',{name:'浏览全部岗位',exact:true}).click();
  const deadline=page.locator('#deadlineFilter');
  await deadline.selectOption('future');
  await expect(deadline).toHaveValue('future');
  const count=await page.locator('#resultCount').innerText();
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('xiangqi:filters:1')).positions.deadline),'future');
  await page.reload();
  await expect(deadline).toHaveValue('future');
  await expect(page.locator('#resultCount')).toHaveText(count);
  await page.goto(base+'#positions?career=software-development');
  await expect(deadline).toHaveValue('');
  await expect(page.locator('#careerFilter')).toHaveValue('software-development');
  assert.deepEqual(errors,[]);
});

for (const switchJob of [false,true]) test('a failed exam request can retry only on its original job (switch='+switchJob+')',async t => {
  let attempt=0;
  const {page,errors}=await visit(t,{hash:'#positions?find=1',mobile:true,intercept:async(file,route)=>{
    if(file==='paper-catalog.js' && ++attempt===1){await route.abort();return true;}
  }});
  const jobs=page.locator('#cards .articlebtn');
  const prep=page.locator('#detail').getByRole('button',{name:'准备笔试',exact:true}).first();
  const retry=page.locator('#detail').getByRole('button',{name:'重试',exact:true});
  await jobs.first().click();
  const first=await page.locator('#dialogTitle').innerText();
  await prep.click();
  await expect(retry).toBeVisible();
  if (switchJob) {
    await page.getByRole('button',{name:'关闭详情',exact:true}).click();
    await jobs.nth(1).click();
    await expect(page.locator('#dialogTitle')).not.toHaveText(first);
    await expect(retry).toHaveCount(0);
    await prep.click();
  } else {
    await retry.click();
  }
  const expected=await page.locator('#dialogTitle').innerText();
  await expect(page.locator('#examPrepDialog')).toBeVisible();
  await expect(page.locator('#examPrepDialog')).toContainText(expected);
  assert.equal(attempt,2);
  assert.deepEqual(errors,[]);
});

test('late exam material never opens over another job, and preparation still works on demand',async t => {
  const delay=gate();
  const {page,noDownloads,requests,errors}=await visit(t,{hash:'#positions?find=1',
    intercept:async file=>{if(file==='paper-catalog.js')await delay.pending;}});
  const jobs=page.locator('#cards .articlebtn');
  const prep=page.locator('#detail').getByRole('button',{name:'准备笔试',exact:true}).first();
  try {
    await jobs.first().click();
    noDownloads(['paper-catalog.js','exam-prep.js']);
    await prep.click();
    await expect.poll(()=>requests.includes('paper-catalog.js')).toBe(true);
    await page.getByRole('button',{name:'关闭详情',exact:true}).click();
    await jobs.nth(1).click();
    await expect(prep).toBeVisible();
  } finally {delay.release();}
  await page.waitForFunction(()=>typeof window.ExamPrep?.match==='function');
  assert.equal(await page.locator('#examPrepDialog').isVisible(),false);
  await prep.click();
  await expect(page.locator('#examPrepDialog')).toBeVisible();
  assert.equal(requests.filter(file=>file==='paper-catalog.js').length,1);
  assert.deepEqual(errors,[]);
});

test('the board remains usable when artwork, exam files and career tools are unavailable',async t => {
  const {page,noDownloads,errors}=await visit(t,{hash:'#positions?find=1',intercept:async(file,route)=>{
    if(['art.js','career-tools.js','paper-catalog.js'].includes(file)){await route.abort();return true;}
  }});
  await expect(page.locator('#cards .articlebtn').first()).toBeVisible();
  noDownloads(['paper-catalog.js','tool-papers.js']);
  await page.locator('#search').fill('软件');
  await expect(page.locator('#cards .articlebtn').first()).toBeVisible();
  assert.deepEqual(errors,[]);
});

test('a career shortcut reveals filtered results above the mobile navigation',async t => {
  const {page,noDownloads,errors}=await visit(t,{hash:'#positions',mobile:true});
  await page.locator('#careerLanding').getByRole('link',{name:'软件开发'}).click();
  await expect(page.locator('#careerFilter')).toHaveValue('software-development');
  await expect(page.locator('#cards .articlebtn').first()).toBeVisible();
  await expect(page.locator('#resultCount')).toBeInViewport();
  assert.ok(await page.evaluate(()=>document.getElementById('resultCount').getBoundingClientRect().bottom <
    document.querySelector('.gj-bottom-nav').getBoundingClientRect().top));
  noDownloads([...catalogue,'paper-catalog.js']);
  assert.deepEqual(errors,[]);
});

test('employment search goes directly to the matching board and can return to its landing page',async t => {
  const {page,noDownloads,errors} = await visit(t,{hash:'#positions',mobile:true});
  const form = page.locator('#careerLanding form');
  await form.getByRole('searchbox').fill('软件 测试');
  noDownloads([...catalogue,...board]);
  await form.getByRole('button',{name:'搜索岗位'}).click();
  await expect(page.locator('#cards .articlebtn').first()).toBeVisible();
  await expect(page.locator('#search')).toHaveValue('软件 测试');
  await expect(page.locator('#resultCount')).toBeInViewport();
  assert.ok(await page.evaluate(()=>document.getElementById('resultCount').getBoundingClientRect().bottom <
    document.querySelector('.gj-bottom-nav').getBoundingClientRect().top));
  await page.goBack();
  await expect(form).toBeVisible();
  await expect(page.locator('#workspace')).toBeHidden();
  noDownloads(catalogue);
  assert.deepEqual(errors,[]);
});

test('a settled home fetches no detail datasets, and the counts agree with the real offline catalogues',async t => {
  const {page,portal,requests,noDownloads,errors,bytes} = await visit(t);
  await page.waitForLoadState();
  await expect(portal.locator('[data-choose-identity]')).toHaveCount(2);
  noDownloads(cold);
  assert.ok(bytes() < 500000,'Home including HTML, styles and account code was '+bytes()+' bytes');
  const snapshot = await portal.locator('[data-entry-count]').allTextContents();
  await portal.locator('a[href="#admissions"]').click();
  const admissions = page.locator('#admissionsApp');
  await expect(admissions.locator('.ad-school-card')).toHaveCount(4);
  await expect(admissions.locator('[data-plan-years]')).toBeVisible();
  noDownloads([...catalogue,...board]);
  await admissions.locator('a[href="#admissions/schools"]').first().click();
  await expect(admissions.locator('#ad-search')).toBeEditable();
  noDownloads([...board,'major-query.js','school-profile.js']);
  await page.locator('a.brand').click();
  await portal.locator('a[href="#positions"]').click();
  noDownloads(board);
  await page.locator('#careerLanding a[href="#positions?find=1"]').click();
  await expect(page.locator('#cards .articlebtn').first()).toBeVisible();
  const actual = await page.evaluate(() => [
    GaojiuAdmissionsData.schools.length, GaojiuAdmissionsData.majors.length,
    new Set(RECRUITMENT.map(row => row.company).filter(Boolean)).size, POSITIONS.length
  ].map(n => n.toLocaleString('zh-CN')));
  assert.deepEqual(snapshot,actual);
  await page.locator('#identitySwitch').click();
  await expect(page.locator('#identityDialog [data-entry-count]')).toHaveText(actual);
  for (const file of [...board,'admissions-data.js']) assert.equal(requests.filter(x => x===file).length,1,file);
  assert.deepEqual(errors,[]);
});

test('browsing while login is unresolved beats a late default without overwriting it',async t => {
  const account = gate();
  const {page,portal,noDownloads,errors} = await visit(t,{saved:'careers',mobile:true,
    intercept:async file => {if (file.startsWith('supabase-')) await account.pending;}});
  try {
    await expect(portal.locator('[data-choose-identity]')).toHaveCount(0);
    await portal.getByRole('link',{name:'先看高考志愿'}).click({timeout:4000});
    await expect(page.locator('#admissionsApp .ad-start')).toBeVisible();
    noDownloads([...catalogue,...board]);
  } finally {account.release();}
  await page.waitForLoadState();
  await page.waitForFunction(() => window.GaojiuIdentity?.state().canChoose);
  assert.equal(new URL(page.url()).hash,'#admissions');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('gaojiu:portal:1')).identity),'careers');
  await page.locator('a.brand').click();
  await expect(page.locator('#careerLanding form')).toBeVisible();
  noDownloads(board);
  assert.equal(new URL(page.url()).hash,'#positions');
  assert.deepEqual(errors,[]);
});

test('a slow directory cannot replace a newer route or initialize twice',async t => {
  const slow = gate();
  const {page,requests,noDownloads,errors} = await visit(t,{hash:'#admissions/schools',
    intercept:async file => {if (file==='admissions-data.js') await slow.pending;}});
  try {
    await expect.poll(() => requests.includes('admissions-data.js')).toBe(true);
    await page.locator('a.brand').click();
    await expect(page.locator('#portalApp a[href="#positions"]')).toBeVisible();
    await page.locator('#portalApp a[href="#admissions"]').click();
    await expect(page.locator('#admissionsApp .ad-start')).toBeVisible();
  } finally {slow.release();}
  await page.waitForFunction(() => !!window.GaojiuAdmissionsData);
  await expect(page.locator('#admissionsApp .ad-start')).toBeVisible();
  await page.locator('#admissionsApp a[href="#admissions/majors"]').first().click();
  await expect(page.locator('#ad-search')).toBeEditable();
  assert.equal(requests.filter(x => x==='admissions-data.js').length,1);
  noDownloads([...board,'major-query.js','school-profile.js']);
  assert.deepEqual(errors,[]);
});

test('abandoning a search before its base tables arrive avoids the workbook and job feed',async t => {
  const delay=gate();
  const {page,requests,noDownloads,errors}=await visit(t,{hash:'#positions?find=1',
    intercept:async file=>{if(file==='positions.js')await delay.pending;}});
  try {
    await expect.poll(()=>requests.includes('positions.js')).toBe(true);
    await page.locator('a.brand').click();
    await expect(page.locator('#portalApp a[href="#admissions"]')).toBeVisible();
  } finally {delay.release();}
  await page.waitForLoadState();
  await page.waitForFunction(()=>!!window.POSITIONS&&!!window.RECRUITMENT);
  noDownloads(['workbook.js','updates.js','app.js']);
  assert.deepEqual(errors,[]);
});

test('an account callback is not a board route',async t => {
  const {page,portal,noDownloads,errors}=await visit(t,{hash:'#error=access_denied&error_code=otp_expired&error_description=Expired'});
  await page.waitForLoadState();
  await expect(portal).toBeVisible();
  noDownloads(cold);
  assert.deepEqual(errors,[]);
});

test('growth waits for the requested board before exposing job results, and not before',async t => {
  const workbook = gate();
  const {page,noDownloads,requests,errors} = await visit(t,{hash:'#growth/targets',
    intercept:async file=>{if(file==='workbook.js')await workbook.pending;}});
  try {
    await page.getByRole('button',{name:'添加职业目标',exact:true}).click();
    await page.getByLabel('目标 1 · 职业').selectOption('electrical-automation');
    await page.getByRole('button',{name:'全选该目标的试点地区'}).click();
    noDownloads(board);
    await page.getByRole('link',{name:'真实岗位',exact:true}).click();
    await expect.poll(()=>requests.includes('workbook.js')).toBe(true);
    assert.equal(await page.getByLabel('岗位范围').isVisible(),false);
  } finally {workbook.release();}
  await page.getByLabel('岗位范围').selectOption('all');
  await expect(page.locator('.gr-job').first()).toBeVisible();
  assert.deepEqual(errors,[]);
});

test('a broken recruitment file has an in-place retry without replaying successful dependencies',async t => {
  let fail = true;
  const {page,requests,noDownloads,errors} = await visit(t,{hash:'#positions?find=1',intercept:async(file,route) => {
    if (file==='workbook.js' && fail) {fail=false;await route.abort();return true;}
  }});
  const retry = page.getByRole('button',{name:'重新加载',exact:true});
  await expect(retry).toBeVisible();
  noDownloads([...catalogue,'updates.js','app.js']);
  await retry.click();
  await expect(page.locator('#cards .articlebtn').first()).toBeVisible();
  for (const file of board) assert.equal(requests.filter(x => x===file).length,file==='workbook.js'?2:1,file);
  assert.deepEqual(errors,[]);
});
