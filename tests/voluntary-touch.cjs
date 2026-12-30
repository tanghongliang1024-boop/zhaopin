'use strict';
// A narrow browser with a mouse cannot prove a tap. Record the pointer and its target,
// and use viewport coordinates for the first count so locator scrolling cannot help.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const site=process.env.SHEET_SITE,base=site||'http://sheet.test/',out=process.env.SHEET_EVIDENCE;
if(site)assert.ok(['https://139.199.78.12/zhaopin/','https://tanghongliang1024-boop.github.io/zhaopin/'].includes(site));
const profile={province:'湖南',year:'2026',batch:'本科批',examType:'普通类',track:'新高考选科',
  subjects:['物理','化学','生物'],score:'600',rank:'18876',scoreMode:'estimate'};
const btn=(root,name)=>root.getByRole('button',{name,exact:true});
const digest=data=>crypto.createHash('sha256').update(data).digest('hex');
const drug='药学(中外合作办学)',law='法学',data='大数据管理与应用';
const sheetURL=base+'#admissions/plans?view=sheet';

async function run(browser,width,height,pointer,entrance,remove){
  const key=[width,height,pointer,entrance].join('-'),touch=pointer==='touch';
  const ctx=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch,
    serviceWorkers:'block',reducedMotion:'reduce'});
  const page=await ctx.newPage(),errors=[],actions=[],screens=[],states=[],hits=[],responses=[],reading=[];
  page.setDefaultTimeout(site?45000:9000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>{
    const req=r.request(),u=new URL(req.url());
    const file=path.resolve('dist',decodeURIComponent(u.pathname.slice(new URL(base).pathname.length))||'index.html');
    if(!u.href.startsWith(base)||req.method()!=='GET'||!file.startsWith(path.resolve('dist')+path.sep)||
      !fs.existsSync(file)||!fs.statSync(file).isFile()){
      errors.push('unexpected request '+req.method()+' '+u.pathname);
      return r.abort();
    }
    if(site)return r.continue();
    return r.fulfill({path:file});
  });
  let visit=0;
  const visits=new Map();
  if(out||site)page.on('request',req=>{
    if(req.isNavigationRequest()&&req.frame()===page.mainFrame())visit++;
    visits.set(req,visit);
  });
  if(out||site)page.on('response',r=>{
    const url=r.url(),file=decodeURIComponent(url.slice(base.length).split(/[?#]/)[0])||'index.html';
    const row={file,url,status:r.status(),visit:visits.get(r.request())};responses.push(row);
    reading.push((async()=>{
      assert.ok(url.startsWith(base)&&!r.fromServiceWorker()&&r.status()===200,url);
      row.sha256=digest(await r.body());
      assert.equal(row.sha256,digest(fs.readFileSync(path.join('dist',file))),file);
    })().catch(e=>errors.push(e.message)));
  });
  await page.addInitScript(p=>{
    const k='gaojiu:admissions-profile:1';
    if(!localStorage.getItem(k))localStorage.setItem(k,JSON.stringify(p));
  },profile);

  const shot=async stage=>{
    if(!out)return;
    const file='sheet-'+key+'-'+stage+'.png';
    screens.push({stage,file,sha256:digest(await page.screenshot({path:path.join(out,file)}))});
  };
  const press=async (target,label,position)=>{
    await target.evaluate(el=>{
      const trail=window.sheetPointer=[];
      for(const type of ['pointerdown','pointerup','click']){
        el.addEventListener(type,e=>trail.push([e.type,e.isTrusted,e.pointerType,e.clientX,e.clientY]),
          {capture:true,once:true});
      }
    });
    if(position){
      if(touch)await page.touchscreen.tap(...position);
      else await page.mouse.click(...position);
    }else if(touch)await target.tap();
    else await target.click();
    const trail=await page.evaluate(()=>window.sheetPointer);
    actions.push({label,position,trail});
    assert.deepEqual(trail.map(e=>e.slice(0,3)),['pointerdown','pointerup','click'].map(name=>[name,true,pointer]),label);
  };
  const sheet=page.locator('.vs-sheet'),nav=page.locator('.vs-nav');
  const row=i=>sheet.locator('.vs-main .vs-row[data-index="'+i+'"]');
  const picker=page.getByRole('dialog',{name:'可填专业'});
  const save=async()=>{
    await press(btn(picker,'保存志愿'),'保存志愿');
    await picker.waitFor({state:'detached'});
  };
  const add=async name=>press(btn(picker.locator('.md-card').filter({hasText:name}),'加入志愿表'),'加入 '+name);
  const raw=()=>page.evaluate(()=>GaojiuChoices.getItem('gaojiu:admissions-plans:1'));
  const stored=async (stage,expected)=>{
    const book=JSON.parse(await raw());
    const list=Object.values(book.plans[book.activeId].entries).filter(Boolean).sort((a,b)=>a.order-b.order);
    const selected=list.map(e=>[e.groupCode,e.planMajor]);
    states.push({stage,selected});
    assert.deepEqual(selected,expected,stage);
    const ids=list.map(e=>e.id);
    assert.ok(ids.every(Boolean)&&new Set(ids).size===ids.length,stage);
    return ids;
  };
  const first=async stage=>{
    const target=btn(row(1),'已填专业1');
    await target.waitFor();
    assert.equal(page.url(),sheetURL);
    assert.equal(await target.getAttribute('aria-expanded'),'false');
    assert.match(await row(1).innerText(),/武汉大学中外合作.*213/);
    const hit=await target.evaluate(e=>{
      const b=e.getBoundingClientRect(),x=b.left+b.width/2,y=b.top+b.height/2;
      return {xy:[x,y],edges:[b.top,b.bottom],viewport:[innerWidth,innerHeight],
        header:document.querySelector('.vs-nav').getBoundingClientRect().bottom,
        sheet:document.querySelector('.vs-sheet').getBoundingClientRect().top,
        tools:[...document.querySelectorAll('.vs-switcher label,.vs-actions button,.vs-heading')].map(item=>{
          const r=item.getBoundingClientRect();
          return [item.innerText,r.top,r.bottom];
        }),
        points:[b.top+2,y,b.bottom-2].map(v=>{
          const top=document.elementFromPoint(x,v);
          return e.contains(top)?'hit':top?.innerText?.slice(0,12)||'miss';
        })};
    });
    hits.push({stage,...hit});
    await shot(stage);
    assert.deepEqual(hit.viewport,[width,height]);
    assert.deepEqual(hit.points,['hit','hit','hit'],stage+' '+JSON.stringify(hit));
    if(height>=640)assert.ok(Math.abs(hit.header-hit.sheet)<=1,'高屏保留顶部摘要 '+JSON.stringify(hit));
    assert.equal(hit.tools.length,8);
    for(const [name,top,bottom] of hit.tools){
      assert.ok(top>=hit.header-0.5||bottom<=hit.header+0.5,
        name+' 不可被吸顶栏截断 '+JSON.stringify({top,bottom,header:hit.header}));
    }
    await press(target,stage+' 已填专业1',hit.xy);
    assert.equal(page.url(),sheetURL);
    assert.equal(await target.getAttribute('aria-expanded'),'true');
    assert.equal(await row(1).locator('.vs-major').count(),6);
    assert.match(await row(1).locator('.vs-major').first().innerText(),/药学.*中外合作办学.*078/s);
  };
  const confirm=async (control,label,title,content,stage)=>{
    const initial=await raw();
    const dialog=page.getByRole('dialog',{name:title,exact:true});
    for(const answer of ['取消','确定']){
      await press(btn(control,label),label);
      assert.match(await dialog.innerText(),content);
      assert.equal(await raw(),initial,'弹窗未确认不能写入');
      if(answer==='取消')await shot(stage+'-confirm');
      await press(btn(dialog,answer),label+' '+answer);
      await dialog.waitFor({state:'detached'});
      assert.equal(page.url(),sheetURL);
      if(answer==='取消')assert.equal(await raw(),initial,'取消不能写入');
    }
  };
  const reload=async()=>{
    await page.reload({waitUntil:'domcontentloaded'});
    await row(1).waitFor();
    assert.equal(page.url(),sheetURL);
    assert.equal(await page.evaluate(()=>performance.getEntriesByType('navigation')[0].type),'reload');
  };
  try{
    await page.goto(base+'#admissions/plans',{waitUntil:'domcontentloaded'});
    await page.locator('[data-rec-search]').fill('武汉大学');
    await press(page.locator('[data-band="全部"]'),'全部');
    await press(page.locator('.rec-expand[data-group="213"]'),'可填专业 213');
    const before=await raw();
    await add('药学');
    assert.equal(await raw(),before,'仅加入不入库');
    await save();
    const saved=page.locator('.rec-saved');
    await saved.waitFor();
    const one=[['213',drug]];
    const [original]=await stored('首次保存',one);
    if(entrance==='receipt')await press(btn(saved,'查看志愿表'),'查看志愿表');
    else await press(btn(nav,'志愿表(1)'),'志愿表(1)');
    await first('open');
    await reload();
    await first('reload');
    assert.deepEqual(await stored('刷新',one),[original]);
    if(remove){
      assert.equal(pointer,'touch');
      await press(btn(row(1),'添加专业').first(),'添加专业');
      await press(picker.getByRole('tab',{name:/107/}),'切换 107');
      await add(law);await add(data);
      assert.deepEqual(await stored('待保存',one),[original]);
      await save();
      const second=btn(row(2),'已填专业2');
      await second.waitFor();
      const ids=await stored('两组',[...one,['107',law],['107',data]]);
      assert.equal(ids[0],original);
      if(await second.getAttribute('aria-expanded')!=='true')await press(second,'已填专业2');
      await row(2).locator('.vs-major').first().getByText(/法学/).first().waitFor();
      await confirm(row(2),'删除专业1','删除专业',/删除志愿2的法学吗/,'major');
      await btn(row(2),'已填专业1').waitFor();
      const both=[...one,['107',data]];
      assert.deepEqual(await stored('仅删法学',both),[original,ids[2]]);
      await reload();await first('after-major');
      assert.deepEqual(await stored('删专业刷新',both),[original,ids[2]]);
      await press(btn(row(2),'已填专业1'),'复查 107 剩余专业');
      assert.match(await row(2).locator('.vs-major').first().innerText(),/大数据管理与应用/);
      assert.doesNotMatch(await row(2).innerText(),/法学/);
      await confirm(row(2),'删除志愿2','删除志愿',/删除志愿2的武汉大学.*107组.*已选的 1 个专业/,'group');
      await btn(row(2),'添加').waitFor();
      assert.deepEqual(await stored('删除 107',one),[original]);
      await reload();await first('after-group');
      assert.deepEqual(await stored('删组刷新',one),[original]);
      await btn(row(2),'添加').waitFor();
      await confirm(row(1),'删除专业1','删除专业',/删除志愿1的药学.*中外合作办学/,'last');
      await btn(row(1),'添加').waitFor();
      await stored('清空',[]);
      await reload();
      await btn(row(1),'添加').waitFor();
      await stored('清空刷新',[]);
      assert.equal(await sheet.locator('.vs-expand').count(),0);
      assert.equal(await sheet.locator('.vs-main .vs-empty').count(),45);
      assert.match(await sheet.locator('.vs-summary').innerText(),/0\s*\/\s*45/);
      await shot('empty');
    }
    await Promise.all(reading);
    assert.deepEqual(errors,[]);
    if(out||site){
      const loads=remove?5:2;
      assert.equal(visit,loads);
      assert.ok(responses.every(r=>r.visit>=1&&r.visit<=loads&&r.sha256));
      for(let i=1;i<=loads;i++){
        const files=responses.filter(r=>r.visit===i).map(r=>r.file);
        for(const name of ['index.html','voluntary.js','voluntary.css','simulation.js','admissions.js']){
          assert.equal(files.filter(f=>f===name).length,1,key+' navigation '+i+' '+name);
        }
        // The final empty sheet is drawn without a catalog. Each populated view needs its own plan.
        if(!remove||i<loads){
          assert.ok(files.includes('admissions-db/manifest.json'),key+' manifest '+i);
          assert.ok(files.some(f=>f.startsWith('admissions-db/province-43-plan-2026-')),key+' plan '+i);
        }
      }
    }
    console.log('PASS',key,'trusted actions',actions.length,'direct opens',hits.length,
      'stored states',states.length,'removal',!!remove,base);
  }catch(e){
    await shot('failure');
    throw new Error(key+' '+e.message,{cause:e});
  }finally{
    await ctx.close();
    await Promise.all(reading);
    if(out)fs.writeFileSync(path.join(out,'sheet-'+key+'.json'),
      JSON.stringify({base,width,height,pointer,entrance,remove:!!remove,hits,states,actions,screens,responses,errors},null,2));
  }
}

async function suite(browser){
  if(out)fs.mkdirSync(out,{recursive:true});
  for(const args of [
    [320,568,'touch','nav',true],[320,640,'touch','receipt',true],[375,812,'touch','nav',true],
    [320,568,'mouse','nav'],[320,568,'touch','receipt'],[320,500,'touch','nav'],
    [320,622,'touch','nav'],[360,540,'touch','nav'],[360,600,'touch','nav'],[375,600,'touch','nav'],[640,360,'touch','nav']
  ])await run(browser,...args);
}
module.exports=suite;
if(require.main===module)(async()=>{
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||(process.platform==='win32'?'chrome':undefined)});
  try{await suite(browser)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
