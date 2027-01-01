'use strict';
// A narrow browser with a mouse cannot prove a tap. Record the pointer and its target,
// and use viewport coordinates for the first count so locator scrolling cannot help.
const {chromium}=require('playwright');
const withBrowser=require('./voluntary-browser.cjs');
const watchSheetResources=require('./voluntary-responses.cjs');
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

async function rotateTo(page,width,height){
  const turn=await page.evaluateHandle(({width,height})=>{
    const state={document,event:null};
    const listener=e=>{
      if(!e.isTrusted||innerWidth!==width||innerHeight!==height)return;
      state.event=[innerWidth,innerHeight,devicePixelRatio,e.isTrusted];
      window.removeEventListener('resize',listener);
    };
    window.addEventListener('resize',listener);
    return state;
  },{width,height});
  try{
    await page.setViewportSize({width,height});
    // The browser can deliver resize several frames later. Only the event
    // qualifies. Never wait for a button to become visible or to move.
    const ready=await page.waitForFunction(state=>!!state.event,turn);
    await ready.dispose();
    const {same,event}=await turn.evaluate(s=>({same:s.document===document,event:s.event}));
    assert.equal(same,true);
    return event;
  }finally{await turn.dispose()}
}

async function run(browser,width,height,pointer,entrance,remove,rotate=false,deviceScaleFactor=1,adjustment='',targetHeight=0,viewports=[],options={}){
  const {hostScale=1,scrollbar=false,checkSteps=false}=options;
  assert.ok(!targetHeight||(!rotate&&targetHeight>0&&targetHeight!==height));
  assert.ok(!viewports.length||(!rotate&&!targetHeight&&!remove));
  const start=[width,height],resize=rotate||targetHeight>0||viewports.length>0;
  const route=viewports.map(([w,h])=>'-to'+w+'x'+h).join('');
  const key=(scrollbar?'bar-':'')+(hostScale===1?'':'host'+hostScale+'-')+[width,height,pointer,entrance].join('-')+route+(rotate?'-rotate':targetHeight?'-height'+targetHeight:'')+(deviceScaleFactor===1?'':'-dpr'+deviceScaleFactor)+
    (adjustment==='服从'?'-accept':adjustment==='不服从'?'-decline':'');
  const touch=pointer==='touch',turns=[];
  const ctx=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch,deviceScaleFactor,
    serviceWorkers:'block',reducedMotion:'reduce'});
  const page=await ctx.newPage(),errors=[],actions=[],screens=[],states=[],hits=[],waypoints=[],swipes=[],responses=[];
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
  const audit=watchSheetResources(page,{base,responses,errors,timeout:site?45000:9000});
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
    const savedAdjustment=list.find(e=>e.groupCode==='213')?.adjustment||'';
    states.push({stage,selected,savedAdjustment});
    if(expected.some(([group])=>group==='213'))assert.equal(savedAdjustment,adjustment,stage+' 保存的专业服从');
    assert.deepEqual(selected,expected,stage);
    const ids=list.map(e=>e.id);
    assert.ok(ids.every(Boolean)&&new Set(ids).size===ids.length,stage);
    return ids;
  };
  const first=async (stage,filledGroups,measureOnly=false)=>{
    const target=btn(row(1),'已填专业1');
    await target.waitFor();
    assert.equal(page.url(),sheetURL);
    assert.equal(await target.getAttribute('aria-expanded'),'false');
    assert.match(await row(1).innerText(),/武汉大学中外合作.*213/);
    const hit=await target.evaluate(e=>{
      const b=e.getBoundingClientRect(),x=b.left+b.width/2,y=b.top+b.height/2;
      const visible=(element,r)=>[r.top+2,(r.top+r.bottom)/2,r.bottom-2].map(v=>
        element.contains(document.elementFromPoint((r.left+r.right)/2,v)));
      return {xy:[x,y],edges:[b.top,b.bottom],viewport:[innerWidth,innerHeight],clientWidth:document.documentElement.clientWidth,
        header:document.querySelector('.vs-nav').getBoundingClientRect().bottom,
        sheet:document.querySelector('.vs-sheet').getBoundingClientRect().top,
        bands:['.vs-bar','.vs-labels','.vs-tip','.vs-warning'].map(sel=>{
          const item=document.querySelector(sel),r=item.getBoundingClientRect();
          return {sel,top:r.top,bottom:r.bottom,text:item.textContent,points:visible(item,r)};
        }),
        school:(()=>{
          const box=e.closest('.vs-row-head').querySelector('.vs-school');
          return [...box.querySelectorAll('.vs-facts span,.vs-adjust')].map(item=>{
            const {left,right,top,bottom}=item.getBoundingClientRect();
            const front=document.elementFromPoint((left+right)/2,(top+bottom)/2);
            return {choice:item.matches('.vs-adjust'),text:item.textContent,left,right,top,bottom,
              hit:!!front&&item.contains(front)};
          });
        })(),
        capacity:(()=>{
          const counter=document.querySelector('.vs-capacity'),r=counter.getBoundingClientRect();
          return {points:visible(counter,r),text:counter.textContent,top:r.top,bottom:r.bottom,left:r.left,right:r.right};
        })(),
        profile:(()=>{
          const line=document.querySelector('.vs-title p'),rect=line.getBoundingClientRect();
          const bar=document.querySelector('.gj-bottom-nav')?.getBoundingClientRect();
          return {points:visible(line,rect),text:line.innerText,top:rect.top,bottom:rect.bottom,limit:bar?.height?bar.top:innerHeight};
        })(),
        tools:[...document.querySelectorAll('.vs-switcher label,.vs-actions button,.vs-heading')].map(item=>{
          const r=item.getBoundingClientRect();
          return [item.innerText,r.top,r.bottom];
        }),
        points:[b.top+2,y,b.bottom-2].map(v=>{
          const top=document.elementFromPoint(x,v);
          return e.contains(top)?'hit':top?.innerText?.slice(0,12)||'miss';
        })};
    });
    (measureOnly?waypoints:hits).push({stage,...hit});
    await shot(stage);
    assert.deepEqual(hit.viewport,[width,height]);
    if(scrollbar)assert.ok(hit.clientWidth>0&&hit.clientWidth<width,'a real scrollbar must take up layout space');
    assert.deepEqual(hit.points,['hit','hit','hit'],stage+' '+JSON.stringify(hit));
    if(height>=640)assert.ok(Math.abs(hit.header-hit.sheet)<=1,'高屏保留顶部摘要 '+JSON.stringify(hit));
    for(const band of hit.bands){
      assert.ok(band.bottom>band.top,'分布和提示行须实际渲染 '+band.sel);
      assert.ok(band.top>=hit.header-0.5||band.bottom<=hit.header+0.5,
        stage+' 分布和提示不可被页签截断 '+JSON.stringify({band,header:hit.header}));
    }
    assert.match(hit.bands[1].text,/冲.*稳.*保/);
    assert.match(hit.bands[2].text,/填报提醒.*主表.*专业组.*分档.*演练.*专业限制.*调剂意愿/);
    assert.match(hit.bands[2].text,/考试院/);
    assert.match(hit.bands[2].text,/正式填报/);
    assert.match(hit.bands[3].text,/重要提示.*中外合作/);
    if(width>=560&&height>=320&&filledGroups===1){
      assert.ok(hit.bands[1].top>=hit.header-0.5,stage+' 横屏应能直接看清冲稳保数字 '+JSON.stringify(hit.bands[1]));
      assert.deepEqual(hit.bands[1].points,[true,true,true],stage+' 冲稳保不得被遮盖');
      assert.equal(hit.bands[1].text.replace(/\s+/g,''),'冲1组100%稳0组0%保0组0%');
    }
    const summary=hit.profile;
    const choices=hit.school.filter(c=>c.choice);
    assert.deepEqual(choices.map(c=>c.text),adjustment?['专业服从：'+adjustment]:[],stage);
    if(adjustment){
      const facts=hit.school.filter(c=>!c.choice),choice=choices[0];
      assert.equal(facts.length,3);
      for(const item of hit.school){
        assert.ok(item.left>=0&&item.right<=width+0.5&&item.right>item.left&&item.hit&&
          item.top>=hit.header-0.5&&item.bottom<=summary.limit+0.5&&item.bottom>item.top,
          stage+' 院校信息和专业服从须完整可见 '+JSON.stringify(item));
      }
      for(const fact of facts)assert.ok(fact.right<=choice.left||choice.right<=fact.left||
        fact.bottom<=choice.top||choice.bottom<=fact.top,'专业服从不能遮挡招生人数、代码或选科');
    }
    assert.match(summary.text,/湖南.*2026.*600.*18876/);
    assert.ok(summary.top>=hit.header-0.5||summary.bottom<=hit.header+0.5,
      stage+' 高考信息概况行不可被吸顶栏截断 '+JSON.stringify({summary,header:hit.header,edges:hit.edges}));
    assert.equal(hit.capacity.text.replace(/\s+/g,''),filledGroups+'/45已填/可填',stage+' 只计非空的专业组');
    assert.ok(hit.capacity.left>=0&&hit.capacity.right<=width+0.5,'已填计数不能超出屏幕');
    assert.ok(hit.capacity.top>=hit.header-0.5||hit.capacity.bottom<=hit.header+0.5,
      stage+' 已填计数不可被吸顶栏截断 '+JSON.stringify({capacity:hit.capacity,header:hit.header}));
    if(width>=640&&height>=360){
      assert.ok(hit.capacity.top>=hit.header-0.5&&hit.capacity.bottom<=summary.limit,
        stage+' 横屏须显示完整计数 '+JSON.stringify({capacity:hit.capacity,header:hit.header}));
      assert.ok(summary.top>=hit.header-0.5&&summary.bottom<=summary.limit,
        stage+' 横屏须显示完整概况 '+JSON.stringify({summary,header:hit.header}));
      assert.deepEqual(hit.capacity.points,[true,true,true],stage+' 已填计数不得被遮盖');
      assert.deepEqual(summary.points,[true,true,true],stage+' 高考信息不得被遮盖');
    }
    assert.ok(hit.edges[1]<=summary.limit+0.5,'底部操作不应被导航栏遮住');
    assert.equal(hit.tools.length,8);
    for(const [name,top,bottom] of hit.tools){
      assert.ok(top>=hit.header-0.5||bottom<=hit.header+0.5,
        name+' 不可被吸顶栏截断 '+JSON.stringify({top,bottom,header:hit.header}));
    }
    if(measureOnly)return;
    await press(target,stage+' 已填专业1',hit.xy);
    assert.equal(page.url(),sheetURL);
    assert.equal(await target.getAttribute('aria-expanded'),'true');
    assert.equal(await row(1).locator('.vs-major').count(),6);
    assert.match(await row(1).locator('.vs-major').first().innerText(),/药学.*中外合作办学.*078/s);
  };
  const revealSummary=async()=>{
    const cdp=await ctx.newCDPSession(page);
    const events=await page.evaluateHandle(()=>{
      const state={moved:false,lifted:false,settled:false};
      for(const [field,type] of [['moved','touchmove'],['lifted','touchend'],['settled','scrollend']]){
        document.addEventListener(type,e=>{state[field]=e.isTrusted},{once:true,passive:true});
      }
      return state;
    });
    try{
      const touch=(type,y)=>cdp.send('Input.dispatchTouchEvent',{type,
        touchPoints:y?[{x:Math.floor(width/2),y}]:[]});
      await touch('touchStart',78);
      for(let y=82;y<=182;y+=4)await touch('touchMove',y);
      await touch('touchEnd');
      await page.waitForFunction(e=>e.moved&&e.lifted&&e.settled,events);
      const result=await sheet.evaluate((sheet,e)=>{
        const header=document.querySelector('.vs-nav').getBoundingClientRect().bottom;
        const bar=document.querySelector('.gj-bottom-nav')?.getBoundingClientRect();
        const footer=bar?.height?bar.top:innerHeight;
        const items=['.vs-title p','.vs-capacity'].map(sel=>{
          const item=sheet.querySelector(sel),r=item.getBoundingClientRect();
          return {sel,top:r.top,bottom:r.bottom,text:item.textContent};
        });
        return {header,footer,items,events:e};
      },events);
      swipes.push(result);
      await shot('profile-revealed');
      for(const item of result.items){
        assert.ok(item.top>=result.header-0.5&&item.bottom<=result.footer+0.5,
          '下滑须能读完整高考信息和计数 '+JSON.stringify(result));
      }
      assert.match(result.items[0].text,/湖南.*600.*18876/);
      assert.equal(result.items[1].text.replace(/\s+/g,''),'1/45已填/可填');
      assert.equal(page.url(),sheetURL);
    }finally{await events.dispose();await cdp.detach()}
  };
  const turn=async()=>{
    const next=turns.length?[start]:viewports.length?viewports:
      [targetHeight?[width,targetHeight]:[height,width]];
    for(const [w,h] of next){
      assert.ok(w!==width||h!==height,'each step must really resize');
      const event=await rotateTo(page,w,h);
      assert.deepEqual([event[0],event[1],event[3]],[w,h,true]);
      // Emulating DPR 1 at host scale 1.25 yields 1.0000000149011612 in Chromium.
      if(hostScale===1)assert.equal(event[2],deviceScaleFactor);
      else assert.ok(Math.abs(event[2]-deviceScaleFactor)<1e-6,'emulated DPR');
      turns.push(event);
      width=w;height=h;
      if(checkSteps&&turns.length<viewports.length)await first('step-'+turns.length,1,true);
    }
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
  const manifest=JSON.parse(fs.readFileSync('dist/admissions-db/manifest.json','utf8'));
  const verify=scope=>audit.finish(watchSheetResources.requiredFiles(manifest,scope));
  const reload=async scope=>{
    await verify(scope);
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
    const adjust=picker.getByRole('combobox',{name:'专业服从',exact:true});
    assert.equal(await adjust.inputValue(),'');
    if(adjustment){
      await adjust.selectOption({label:adjustment});
      assert.equal(await adjust.inputValue(),adjustment);
    }
    assert.equal(await raw(),before,'仅加入不入库');
    await save();
    const saved=page.locator('.rec-saved');
    await saved.waitFor();
    const one=[['213',drug]];
    const [original]=await stored('首次保存',one);
    if(entrance==='receipt')await press(btn(saved,'查看志愿表'),'查看志愿表');
    else await press(btn(nav,'志愿表(1)'),'志愿表(1)');
    if(resize){
      const initial=btn(row(1),'已填专业1');
      await initial.waitFor();
      assert.equal(page.url(),sheetURL);
      assert.equal(await initial.getAttribute('aria-expanded'),'false');
      assert.ok(await initial.evaluate(n=>{
        const r=n.getBoundingClientRect();
        return r.bottom<innerHeight&&n.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
      }),'改变视口前确认志愿表已打开且首项可点');
      await shot(rotate?'portrait':'before-height-change');
      await turn();
    }
    await first('open',1);
    await reload('history');
    await first('reload',1);
    assert.deepEqual(await stored('刷新',one),[original]);
    if(touch&&width>height&&height<360){
      await revealSummary();
      assert.deepEqual(await stored('下滑查看概况',one),[original]);
    }
    if(resize){
      // A second rotation must not interrupt a user who scrolled down to other choices.
      const scrolled=await page.evaluateHandle(()=>{
        const state={wheel:false,end:false,start:scrollY};
        document.addEventListener('wheel',e=>{state.wheel=e.isTrusted},{once:true,passive:true});
        document.addEventListener('scrollend',e=>{if(state.wheel)state.end=e.isTrusted},{passive:true});
        return state;
      });
      await page.mouse.move(width/2,height/2);
      await page.mouse.wheel(0,1200);
      await page.waitForFunction(s=>s.wheel&&s.end&&scrollY>s.start+500,scrolled);
      await scrolled.dispose();
      await turn();
      const firstCount=btn(row(1),'已填专业1');
      assert.ok(await firstCount.evaluate(n=>n.getBoundingClientRect().bottom<0),'旋转不得打断用户翻阅后续志愿');
      assert.equal(await firstCount.getAttribute('aria-expanded'),'true');
      assert.equal(page.url(),sheetURL);
      assert.deepEqual(await stored('原页旋转',one),[original]);
      await shot('rotated-while-reading');
    }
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
      await reload('history');await first('after-major',2);
      assert.deepEqual(await stored('删专业刷新',both),[original,ids[2]]);
      await press(btn(row(2),'已填专业1'),'复查 107 剩余专业');
      assert.match(await row(2).locator('.vs-major').first().innerText(),/大数据管理与应用/);
      assert.doesNotMatch(await row(2).innerText(),/法学/);
      await confirm(row(2),'删除志愿2','删除志愿',/删除志愿2的武汉大学.*107组.*已选的 1 个专业/,'group');
      await btn(row(2),'添加').waitFor();
      assert.deepEqual(await stored('删除 107',one),[original]);
      await reload('current');await first('after-group',1);
      assert.deepEqual(await stored('删组刷新',one),[original]);
      await btn(row(2),'添加').waitFor();
      await confirm(row(1),'删除专业1','删除专业',/删除志愿1的药学.*中外合作办学/,'last');
      await btn(row(1),'添加').waitFor();
      await stored('清空',[]);
      await reload('current');
      await btn(row(1),'添加').waitFor();
      await stored('清空刷新',[]);
      assert.equal(await sheet.locator('.vs-expand').count(),0);
      assert.equal(await sheet.locator('.vs-main .vs-empty').count(),45);
      assert.match(await sheet.locator('.vs-summary').innerText(),/0\s*\/\s*45/);
      await shot('empty');
    }
    await verify(remove?'empty':'current');
  }catch(e){
    console.error('FAIL',key,errors,e);
    await shot('failure').catch(extra=>console.error('Failure screenshot:',extra));
    throw new Error(key+' '+e.message,{cause:e});
  }finally{
    await ctx.close();
    await audit.drain();
    if(out)fs.writeFileSync(path.join(out,'sheet-'+key+'.json'),
      JSON.stringify({base,hostScale,width,height,pointer,entrance,remove:!!remove,rotate,targetHeight,deviceScaleFactor,adjustment,turns,hits,waypoints,swipes,states,actions,screens,responses,errors},null,2));
  }
  // Closing the context can surface a late request, a page error or an unread response.
  // Preserve the raw record first. Only a fully closed, clean visit may report success.
  assert.deepEqual(errors,[]);
  if(viewports.length){
    assert.deepEqual(turns.map(([w,h,,trusted])=>[w,h,trusted]),
      [...viewports,start].map(([w,h])=>[w,h,true]));
  }else assert.equal(turns.length,resize?2:0);
  const loads=remove?5:2;
  assert.equal(audit.visit,loads);
  assert.ok(responses.every(r=>r.visit>=1&&r.visit<=loads&&r.sha256));
  for(let i=1;i<=loads;i++){
    const files=responses.filter(r=>r.visit===i).map(r=>r.file);
    for(const name of ['index.html','voluntary.js','voluntary.css','simulation.js','admissions.js']){
      assert.equal(files.filter(f=>f===name).length,1,key+' navigation '+i+' '+name);
    }
    // The final empty sheet is drawn without a catalog. Each populated view needs its own plan.
    assert.ok(!files.includes('admissions-db/manifest.json'),key+' unexpected full manifest '+i);
    assert.equal(files.includes('simulation-index.json'),!remove||i<loads,key+' catalog scope '+i);
    if(!remove||i<loads){
      assert.ok(files.some(f=>f.startsWith('admissions-db/province-43-plan-2026-')),key+' plan '+i);
    }
  }
  if(checkSteps)assert.equal(waypoints.length,viewports.length-1);
  console.log(scrollbar?'BAR-SHEET':checkSteps?'CROSS-SHEET':hostScale===1?'PASS':'SCALE-SHEET',key,'trusted actions',actions.length,'direct opens',hits.length,
    'stored states',states.length,'removal',!!remove,base);
}

// The site header changes height at 1040px. The browser can adjust scrollY
// before resize, even with no user input. Never click between the two sizes.
async function viewportChanges(browser){
  if(out)fs.mkdirSync(out,{recursive:true});
  for(const [width,height,pointer,entry,scale,choice,targets] of [
    [1030,360,'mouse','receipt',1,'不服从',[[1041,360],[640,360]]],
    [1024,768,'touch','nav',2,'不服从',[[1280,820],[640,360]]],
    [1024,768,'mouse','nav',1,'服从',[[1280,820],[640,360]]],
    [1040,768,'touch','receipt',1,'服从',[[1041,320]]],
    [1024,768,'mouse','receipt',1,'不服从',[[1280,320]]],
    [1041,768,'mouse','nav',1,'不服从',[[1040,320]]],
    [1280,820,'touch','receipt',2,'服从',[[1024,768],[640,360]]],
    [1041,768,'touch','nav',1,'',[[1040,768],[1041,768],[568,320]]]
  ])await run(browser,width,height,pointer,entry,false,false,scale,choice,0,targets);
}

// Host scaling changes scroll quantization independently of emulated
// screen DPR. Use sizes with integral physical pixels for each case.
async function atScale(hostScale,scrollbar,check){
  assert.ok(!site,'host scaling uses only the local mirror');
  if(out)fs.mkdirSync(out,{recursive:true});
  const channel=process.env.BROWSER_CHANNEL||(process.platform==='win32'?'chrome':undefined);
  const browser=await chromium.launch({channel,args:['--force-device-scale-factor='+hostScale],
    ignoreDefaultArgs:scrollbar?['--hide-scrollbars']:[]});
  await withBrowser(browser,async()=>{
    const probe=await browser.newPage({viewport:null});
    try{assert.equal(await probe.evaluate(()=>devicePixelRatio),hostScale,'actual host scale')}finally{await probe.close()}
    await check(browser);
  });
}

async function hostScales(){
  for(const hostScale of [1.25,1.5,1.75])await atScale(hostScale,false,async browser=>{
    for(const [w,h,pointer,entry,choice,targets] of [
      [1024,768,'touch','nav','',[[1280,820],[640,360]]],
      [1280,820,'mouse','nav','',[[1024,768],[640,360]]],
      [764,360,'touch','receipt','服从',[[760,360],[640,360]]],
      [1040,768,'mouse','receipt','不服从',[[1044,768],[640,320]]]
    ])await run(browser,w,h,pointer,entry,false,false,1,choice,0,targets,{hostScale});
  });
}

// Check each intermediate layout without user input, including the short
// desktop layout where the sticky tab and its normal position differ.
async function repeatedWidths(){
  await atScale(1.25,false,async browser=>{
    for(const [dpr,entry,choice,extra] of [[1,'nav','',false],[2,'nav','不服从',true],[1,'receipt','服从',true]]){
      const targets=[[1280,820],[640,360],...(extra?[[820,360]]:[]),[812,360],[1044,360],[1040,360],
        ...(extra?[[1024,360]]:[]),[640,360]];
      await run(browser,1024,768,'touch',entry,false,false,dpr,choice,0,targets,{hostScale:1.25,checkSteps:true});
    }
  });
}

async function pinnedTabs(){
  await atScale(1.75,false,async browser=>{
    for(const [entry,choice,targets] of [
      ['nav','服从',[[1280,320],[560,360]]],
      ['nav','服从',[[1280,320],[640,360]]],
      ['receipt','不服从',[[1040,320],[1044,320],[640,360]]]
    ])await run(browser,1024,768,'touch',entry,false,false,1,choice,0,targets,{hostScale:1.75,checkSteps:true});
  });
}

async function withScrollbar(){
  for(const [hostScale,routes] of [
    [1,[[560,320,'服从','receipt'],[561,320,'不服从','nav'],[568,320,'','receipt'],
        [640,360,'不服从','nav'],[760,320,'服从','receipt'],[761,320,'不服从','nav']]],
    [1.25,[[764,320,'不服从','nav'],[764,360,'不服从','receipt'],[560,320,'服从','nav']]],
    [1.5,[[762,320,'不服从','receipt'],[766,360,'不服从','nav']]]
  ])await atScale(hostScale,true,async browser=>{
    for(const [w,h,choice,entry] of routes){
      await run(browser,w,h,'mouse',entry,false,false,1,choice,0,[],{scrollbar:true,hostScale});
    }
  });
}

async function suite(browser){
  if(out)fs.mkdirSync(out,{recursive:true});
  for(const args of [
    [320,568,'touch','nav',true],[320,640,'touch','receipt',true],[375,812,'touch','nav',true],
    [320,568,'mouse','nav'],[320,568,'touch','receipt'],[320,500,'touch','nav'],
    [320,622,'touch','nav'],[360,540,'touch','nav'],[360,600,'touch','nav'],[375,600,'touch','nav'],[640,360,'touch','nav'],
    [640,360,'touch','receipt'],[640,320,'touch','nav'],[640,350,'touch','receipt'],[568,320,'touch','receipt'],
    [667,375,'touch','nav'],[740,360,'touch','nav'],[720,340,'touch','receipt'],
    [640,332,'touch','receipt'],[568,330,'touch','nav'],[740,328,'touch','nav'],
    [761,360,'touch','nav'],[844,390,'touch','receipt'],
    [760,320,'touch','receipt'],[761,320,'touch','nav'],[812,320,'touch','receipt'],
    [896,320,'touch','nav'],[920,325,'touch','receipt'],[1024,320,'touch','nav'],
    [812,350,'touch','nav'],
    [360,640,'touch','nav',false,true],[390,844,'touch','receipt',false,true],
    [360,640,'touch','nav',false,true,2],[390,844,'touch','receipt',false,true,2],
    [320,568,'touch','receipt',false,true,2],[320,568,'mouse','nav',false,true,1],
    [320,568,'touch','nav',false,true,1,'不服从'],
    [640,360,'touch','receipt',false,false,1,'不服从'],[640,360,'touch','nav',false,false,1,'服从'],
    [360,640,'touch','nav',false,true,2,'不服从'],[360,640,'touch','receipt',false,true,1,'服从'],
    [640,320,'touch','nav',false,false,1,'不服从'],[640,320,'touch','receipt',false,false,1,'服从'],
    [760,320,'touch','nav',false,false,1,'不服从'],[761,320,'touch','receipt',false,false,1,'不服从'],
    [812,360,'touch','nav',false,false,1,'服从'],
    [640,360,'touch','receipt',false,false,1,'服从',320],
    [640,360,'touch','nav',false,false,2,'不服从',320],
    [640,360,'mouse','nav',false,false,1,'',320],
    [640,320,'touch','nav',false,false,1,'服从',360],
    [760,360,'touch','receipt',false,false,1,'不服从',320],
    [761,360,'touch','nav',false,false,1,'不服从',320],
    [812,390,'touch','receipt',false,false,2,'服从',320],
    [560,320,'touch','nav',false,false,1,'服从'],[567,320,'touch','receipt',false,false,1,'不服从'],
    [568,320,'touch','nav',false,false,1,'不服从'],[569,320,'touch','receipt',false,false,1,'不服从']
  ])await run(browser,...args);
  await viewportChanges(browser);
}
module.exports=suite;
module.exports.rotateTo=rotateTo;
module.exports.hostScales=async()=>{
  await hostScales();
  await repeatedWidths();
  await pinnedTabs();
  await withScrollbar();
};
if(require.main===module)(async()=>{
  if(process.argv[2]==='--scales')return hostScales();
  if(process.argv[2]==='--cross')return repeatedWidths();
  if(process.argv[2]==='--pinned')return pinnedTabs();
  if(process.argv[2]==='--scrollbar')return withScrollbar();
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||(process.platform==='win32'?'chrome':undefined)});
  await withBrowser(browser,process.argv[2]==='--viewports'?viewportChanges:suite);
})().catch(e=>{console.error(e);process.exitCode=1});
