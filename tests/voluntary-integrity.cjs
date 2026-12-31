'use strict';
const ui431=require('./recommendation-controls.cjs');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const base='http://flow.test/',proof=process.env.FLOW_EVIDENCE;
const key='gaojiu:admissions-plans:1',profileKey='gaojiu:admissions-profile:1';
const profile={province:'湖南',year:'2026',batch:'本科批',examType:'普通类',track:'新高考选科',subjects:['物理','化学','生物'],score:'600',rank:'18876',scoreMode:'estimate'};
const law={id:'e1',order:0,schoolId:'whu',majorId:'',groupCode:'107',planId:'whu-whu-plan-18-2026-da39a3-15',planMajor:'法学',note:'=合成备注',adjustment:'不服从'};
const pharmacy={...law,id:'e2',order:1,groupCode:'213',planId:'whu-whu-plan-18-2026-da39a3-74',planMajor:'药学(中外合作办学)'};
const plan={id:'a',name:'测试志愿',year:'2026',province:'湖南',entries:{e1:law,e2:pharmacy},createdAt:'fixed',updatedAt:'fixed'};
const btn=(p,name)=>p.getByRole('button',{name,exact:true});
const button=(p,name)=>p.getByRole('button',{name,exact:true});
const sheetRoute='admissions/plans?view=sheet',normal='admissions/plans';
const snapPlan={...plan,entries:{e1:{...law,sheetPosition:1},e2:{...pharmacy,reserve:true,sheetPosition:10}}};
const tests=[];
function test(name,width,fn,setup={}){tests.push({name,width,fn,setup})}
async function run(browser,{name,width,fn,setup}){
  const height=width===320?640:width===375?812:820;
  const ctx=await browser.newContext({viewport:{width,height},serviceWorkers:'block',reducedMotion:'reduce',hasTouch:!!setup.touch});
  ctx.setDefaultTimeout(7000);
  const errors=[];
  await ctx.route('**/*',r=>{
    const req=r.request(),url=new URL(req.url());
    const file=path.join(width===1280?'.':'dist',url.pathname.slice(1)||'index.html');
    if(!req.url().startsWith(base)||req.method()!=='GET'||!fs.existsSync(file)||!fs.statSync(file).isFile()){
      errors.push([req.method(),url.pathname]);return r.abort();
    }
    return r.fulfill({path:file});
  });
  const open=async(route=normal,seed=false)=>{
    const page=await ctx.newPage();
    page.on('pageerror',e=>errors.push(e.message));
    await page.clock.setFixedTime(new Date('2026-12-28T08:00:00Z'));
    if(seed){
      await page.goto(base+'#home');
      await page.evaluate(({key,profileKey,profile,plan})=>{
        localStorage.setItem(profileKey,JSON.stringify(profile));
        if(plan)localStorage.setItem(key,JSON.stringify({activeId:'a',plans:{a:plan}}));
      },{key,profileKey,profile:{...profile,...setup.profile},plan:setup.empty?null:setup.plan||snapPlan});
    }
    await page.goto(base+'#'+route);
    await page.locator(route===sheetRoute?'.vs-summary':'#ad-manage').waitFor();
    return page;
  };
  let page;
  const shot=async stage=>{
    if(proof&&page){fs.mkdirSync(proof,{recursive:true});await page.screenshot({path:path.join(proof,name+'-'+stage+'.png')})}
  };
  try{
    page=await open(setup.sheet?sheetRoute:normal,true);
    const sheet=page.locator('.vs-sheet'),nav=page.locator('.vs-nav');
    const row=(i,spare=false)=>sheet.locator((spare?'.vs-reserve':'.vs-main')+' .vs-row[data-index="'+i+'"]');
    const book=()=>page.evaluate(k=>JSON.parse(GaojiuChoices.getItem(k)),key);
    const dialog=name=>page.getByRole('dialog',{name,exact:true});
    const go=async path=>{
      await page.evaluate(route=>location.hash=route,path);
      await page.locator(path===sheetRoute?'.vs-summary':'#ad-manage').waitFor();
    };
    const card=code=>page.locator('.rec-expand[data-group="'+code+'"]').first();
    await fn({page,sheet,nav,card,row,book,dialog,shot,open,go});
    assert.deepEqual(errors,[]);
    console.log('PASS',name,width);
  }catch(e){
    console.error('FAIL',name,width,errors,e.stack);process.exitCode=1;
    await shot('failed').catch(extra=>console.error('Failure screenshot:',extra.message));
  }finally{await ctx.close()}
}
for(const [part,patch,width] of [
  ['grade',{year:'2029'},1280],['province',{province:'江西'},375],
  ['batch',{batch:'专科批'},375],['kind',{examType:'艺术类'},320]
]){
  test('context-'+part,width,async({page,sheet,row,book,go,shot})=>{
    const original=await book();
    const spare=row(10,true);
    assert.equal(await spare.count(),1,'备选10必须保留');
    assert.match(await spare.innerText(),/213/);
    assert.ok(await btn(spare,'移动备选10').isDisabled());
    assert.ok(await btn(row(1),'删除志愿1').isDisabled());
    assert.ok(await btn(sheet,'修改表名称').isDisabled());
    assert.ok(await btn(sheet,'导出').isEnabled());
    assert.match(await sheet.locator('.vs-tip').innerText(),/切换/);
    await spare.scrollIntoViewIfNeeded();await shot('sheet');
    await go(normal);
    const controls=page.locator('#ad-rename-plan button,#ad-add-entry button,[data-ad-remove],[data-ad-move],[data-ad-delete-plan],.ad-entry-form button');
    assert.equal(await controls.count(),11);
    const enabled=await controls.evaluateAll(els=>els.filter(e=>!e.disabled).map(e=>e.textContent));
    assert.deepEqual(enabled,[],'旧清单也要只读');
    assert.match(await page.locator('.ad-notice').innerText(),/只读/);
    assert.ok(await page.locator('[data-ad-export]').isEnabled());
    await page.locator('.ad-notice').scrollIntoViewIfNeeded();await shot('legacy');
    // Disabled controls alone are insufficient. Exercise the persistence guard too.
    await page.evaluate(()=>{
      for(const sel of ['[data-ad-remove]','[data-ad-move=down]','[data-ad-delete-plan]']){
        const b=document.querySelector(sel);b.disabled=false;b.click();
      }
      const form=document.querySelector('#ad-rename-plan');
      form.elements.name.disabled=false;form.elements.name.value='不应写入';form.requestSubmit();
    });
    assert.deepEqual(await book(),original);
    await page.reload();await page.locator('#ad-manage').waitFor();
    assert.deepEqual(await book(),original);
    await page.evaluate(({profileKey,profile})=>{GaojiuChoices.setItem(profileKey,JSON.stringify(profile));GaojiuAdmissions.render()},{profileKey,profile});
    assert.ok(await page.locator('[data-ad-remove]').first().isEnabled());
    await go(sheetRoute);assert.ok(await btn(spare,'移动备选10').isEnabled());
  },{sheet:true,profile:patch});
}
test('context-create',375,async({page,book,go,shot})=>{
  await page.locator('#ad-create-plan input').fill('本人艺术意向');
  await page.locator('#ad-create-plan button').click();
  await page.locator('#ad-rename-plan').waitFor();
  const value=await book(),created=value.plans[value.activeId];
  assert.deepEqual([created.province,created.year,created.examType,created.batch],['湖南','2026','艺术类','专科批']);
  assert.ok(!('score' in created));
  await page.reload();await page.locator('#ad-rename-plan').waitFor();
  assert.ok(await page.locator('#ad-add-entry button').isEnabled());
  await go(sheetRoute);await shot('artist');
  assert.match(await page.locator('.vs-sheet').innerText(),/专科批/);
  assert.equal(await page.locator('.vs-reserve .vs-row').count(),0);
},{empty:true,profile:{batch:'专科批',examType:'艺术类'}});
for(const [part,width] of [['note',1280],['rename',375],['other-entry',320],['before-event',375]]){
  test('draft-'+part,width,async({page,open,book,shot})=>{
    const target=(p,id='e1')=>p.locator(part==='rename'?'#ad-rename-plan':'form[data-entry-form="'+id+'"]');
    const field=f=>f.locator(part==='rename'?'[name=name]':'[name=note]');
    const f=target(page);
    const other=await open();
    await field(f).fill('本页核对稿');
    if(part==='before-event'){
      await page.evaluate(k=>{
        const v=JSON.parse(GaojiuChoices.getItem(k));v.plans.a.entries.e1.note='另页结果';
        GaojiuChoices.setItem(k,JSON.stringify(v));
        document.querySelector('[data-entry-form=e1]').requestSubmit();
      },key);
    }else{
      await page.evaluate(k=>{
        window.savedElsewhere=new Promise(resolve=>window.addEventListener('storage',function read(e){
          if(e.key===k){window.removeEventListener('storage',read);resolve()}
        }));
      },key);
      const next=target(other,part==='other-entry'?'e2':'e1');
      await field(next).fill('另页结果');await next.locator('button[type=submit]').click();
      await page.evaluate(()=>window.savedElsewhere);
    }
    const before=await book();
    const remote=before.plans.a;
    assert.equal(part==='rename'?remote.name:remote.entries[part==='other-entry'?'e2':'e1'].note,'另页结果');
    const submit=f.locator('button[type=submit]');
    if(part==='other-entry'){
      await submit.click();
      const actual=(await book()).plans.a.entries;
      assert.deepEqual([actual.e1.note,actual.e2.note],['本页核对稿','另页结果']);return;
    }
    assert.equal(await field(f).inputValue(),'本页核对稿');
    if(await submit.isEnabled())await submit.click();
    assert.deepEqual(await book(),before,'旧稿不能覆盖别页的新值');
    assert.ok(await submit.isDisabled());
    await page.evaluate(()=>GaojiuAdmissions.render());
    assert.ok(await submit.isDisabled());
    assert.match(await f.getByRole('alert').innerText(),/更新/);
    await field(f).scrollIntoViewIfNeeded();await shot('draft');
    await btn(f,'放弃草稿并载入最新内容').click();
    assert.equal(await field(f).inputValue(),'另页结果');assert.ok(await submit.isEnabled());
    assert.deepEqual(await book(),before);
  });
}
const whu=async(page,card,code='107')=>{
  await page.locator('[data-rec-search]').fill('武汉大学');
  const item=card(code);
  await item.waitFor();return item;
};
for(const [suffix,changes,paper,width] of [
  ['year',{},{...plan,year:'2029'},375],
  ['batch',{},{...plan,batch:'专科批'},320],
  ['history',{year:'2029'},plan,1280],
  ['changed',{},{...plan,entries:{e1:{...law,planMajor:'经济学类'}}},375]
]){
  test('label-'+suffix,width,async({page,card,book,shot,dialog})=>{
    const before=await book();
    if(suffix==='history')await page.getByText('查看 2026 年历史演练').click();
    const trigger=await whu(page,card);
    const actual=await trigger.innerText();
    await trigger.click();
    const view=page.locator('.md-picker[open]');
    await view.waitFor();
    assert.equal(await view.locator('.md-card').count(),4);
    assert.equal(await btn(view,'加入志愿表').count(),0);
    assert.ok(await btn(view,'保存志愿').isDisabled());
    await shot('view');
    assert.equal(actual,'查看专业(4)');
    assert.equal(await trigger.getAttribute('data-available'),'0');
    assert.equal(await dialog('查看专业').count(),1);
    await btn(view,'关闭').click();
    assert.deepEqual(await book(),before);
  },{profile:changes,plan:paper});
}
for(const [mode,width] of [['manual',1280],['mixed',375],['all-manual',320]]){
  test('label-'+mode,width,async({page,book,card,dialog,shot,go,row})=>{
    const form=page.locator('#ad-add-entry');
    for(const name of mode==='mixed'?['英语']:['法学']){
      await form.locator('[name=schoolId]').selectOption('whu');
      const major=form.locator('[name=majorId]'),choices=await major.locator('option').allTextContents();
      const index=choices.findIndex(text=>text.startsWith(name+'（')&&text.includes('本科'));
      assert.ok(index>0);await major.selectOption({index});
      await form.locator('[name=groupCode]').fill('107');await btn(form,'加入当前方案').click();
      await page.locator('.ad-entry').nth(1).waitFor();
    }
    const trigger=await whu(page,card);
    if(mode==='all-manual'){
      await ui431.filter(page,'专业','法学');
    }
    const label=await trigger.innerText();
    await trigger.click();
    const picker=page.locator('.md-picker[open]');await picker.waitFor();
    assert.equal(await picker.locator('.md-card').count(),mode==='all-manual'?1:4);
    if(mode!=='mixed'){
      const n=mode==='manual'?3:0;
      assert.equal(await btn(picker,'加入志愿表').count(),n);
      assert.ok(await btn(picker,'已手填').isDisabled());
      await shot('duplicate');
      assert.equal(label,n?'可填专业(3)':'查看专业(1)');
      assert.equal(await trigger.getAttribute('data-available'),String(n));
      assert.equal(await dialog(n?'可填专业':'查看专业').count(),1);
      assert.ok(await btn(picker,'保存志愿').isDisabled());
      await btn(picker,'关闭').click();return;
    }
    assert.equal(label,'可填专业(4)');
    await btn(picker.locator('.md-card').filter({hasText:'法学'}),'加入志愿表').click();
    assert.match(await picker.locator('.md-count').innerText(),/已选 2 \/ 6/);
    await btn(picker,'保存志愿').click();
    const saved=page.locator('.rec-saved');await saved.waitFor();
    const after=await trigger.innerText(),feedback=await saved.innerText();await shot('saved');
    await trigger.click();assert.match(await picker.locator('.md-count').innerText(),/已选 2 \/ 6/);
    await btn(picker,'关闭').click();await go(sheetRoute);
    const group=row(2);await btn(group,'已填专业2').click();await shot('sheet');
    assert.deepEqual(await group.locator('.vs-major-info h4').allTextContents(),['英语','法学']);
    assert.equal(Object.values((await book()).plans.a.entries).filter(Boolean).length,3);
    assert.equal(after,'志愿2·已选2');assert.match(feedback,/107 组 · 2 个专业/);
    await page.reload();await btn(group,'已填专业2').waitFor();await go(normal);
    assert.equal(await (await whu(page,card)).innerText(),'志愿2·已选2');
  },{plan:{...plan,entries:{e2:{...pharmacy,order:0,sheetPosition:1}}}});
}
for(const [width,delay,touch] of [[375,10,false],[320,90,false],[1280,10,false],[375,0,true]]){
  test('double-'+width+(touch?'-touch':''),width,async({page,card,dialog,shot,book,nav})=>{
    const trigger=await whu(page,card,'213');
    await trigger.click();const picker=dialog('可填专业');
    await btn(picker,'加入志愿表').click();
    const save=btn(picker,'保存志愿');
    if(touch){
      const {x,y,width:w,height:h}=await save.boundingBox();
      await page.touchscreen.tap(x+w/2,y+h/2);await page.touchscreen.tap(x+w/2,y+h/2);
    }else await save.dblclick({delay});
    await page.waitForLoadState('domcontentloaded');
    await shot('result');
    assert.equal(page.url(),base+'#'+normal,'第二击不应穿透跳转');
    await page.locator('.rec-saved').waitFor();
    const value=await book(),all=Object.values(value.plans).filter(Boolean);
    assert.equal(all.length,1);assert.equal(Object.values(all[0].entries).filter(Boolean).length,1);
    assert.deepEqual([all[0].batch,all[0].examType],['本科批','普通类']);
    await btn(nav,'志愿表(1)').click();
    await page.locator('.vs-summary').waitFor();
  },{empty:true,touch});
}
for(const [state,width] of [['clean',375],['dirty',1280],['confirm',320],['details',375],['reset',375],['other-owner',375],['other-version',320],['discard',320]]){
  test('navigation-'+state,width,async({page,card,book,dialog,row,shot})=>{
    const original=await book();
    if(state==='reset'){
      await btn(row(1),'修改专业').click();
    }else await (await whu(page,card,'213')).click();
    const picker=dialog('可填专业');await picker.waitFor();
    if(state==='reset')await btn(picker,'重置志愿').click();
    else if(state!=='clean'){
      await btn(picker,'加入志愿表').click();
      await picker.locator('.md-adjust select').selectOption('服从');
      if(state==='confirm')await btn(picker,'关闭').click();
      if(state==='details')await btn(picker,'院校详情').click();
      if(state==='discard'){
        await btn(picker,'关闭').click();await btn(dialog('提示'),'取消').click();
        await picker.waitFor({state:'detached'});
      }
    }
    await page.goBack();await page.waitForURL('**/#home');
    await page.locator('#admissionsApp').waitFor({state:'hidden'});
    assert.equal(await page.locator('#admissionsApp dialog[open]').count(),0);
    assert.notEqual(await page.evaluate(()=>getComputedStyle(document.documentElement).overflow),'hidden');
    assert.deepEqual(await book(),original);
    assert.doesNotMatch(await page.evaluate(()=>JSON.stringify(history.state)),/药学|物理|合成备注|whu-plan/);
    if(state==='other-owner')await page.evaluate(()=>document.dispatchEvent(new CustomEvent('gaojiu:choices-changed',{detail:{ownerChanged:true}})));
    if(state==='other-version')await page.evaluate(({key,plan})=>GaojiuChoices.setItem(key,JSON.stringify({activeId:'a',plans:{a:plan}})),{key,plan});
    const current=await book();
    await page.goForward();
    await page.waitForURL('**/#admissions/plans*');
    if(state==='reset')await page.locator('.vs-summary').waitFor();
    else await page.locator('[data-rec-search]').waitFor();
    await shot('returned');
    assert.deepEqual(await book(),current);
    assert.doesNotMatch(await page.evaluate(()=>JSON.stringify(history.state)),/药学|物理|合成备注|whu-plan/);
    if(['clean','discard','other-owner','other-version'].includes(state)){
      assert.equal(await picker.count(),0,'清洁、主动放弃或已失效的选择不得重放');
      await (await whu(page,card,'213')).click();
      assert.ok(await btn(picker,'保存志愿').isDisabled());return;
    }
    assert.equal(await picker.count(),1,'前进回到同一历史页必须找回未保存选择');
    assert.match(await picker.innerText(),/恢复.*未保存/);
    assert.ok(await btn(picker,'保存志愿').isEnabled());
    if(state!=='reset'){
      assert.equal(await btn(picker,'专业1').count(),1);
      assert.equal(await picker.locator('.md-adjust select').inputValue(),'服从');
    }
    await btn(picker,'保存志愿').click();await picker.waitFor({state:'detached'});
    const saved=await book(),list=Object.values(saved.plans[saved.activeId].entries).filter(Boolean);
    if(state==='reset')assert.deepEqual(list.map(e=>e.planMajor),['药学(中外合作办学)']);
    else assert.deepEqual(list.map(e=>[e.groupCode,e.planMajor,e.adjustment]),[['213','药学(中外合作办学)','服从']]);
    await page.goBack();await page.waitForURL('**/#home');
    await page.goForward();await page.locator(state==='reset'?'.vs-summary':'[data-rec-search]').waitFor();
    assert.equal(await picker.count(),0,'已成功保存，不得再次恢复');
    assert.deepEqual(await book(),saved);
  },state==='reset'?{sheet:true}:{empty:true});
}
for(const how of ['discipline','single-major','reserve','reserve-cancel','sheet']){
  test('review-restore-'+how,how==='reserve'?1280:320,async({page,card,row,book,nav,dialog,shot,go})=>{
    const dialogBox=dialog('可填专业'),tabs=()=>dialogBox.getByRole('tab').evaluateAll(bs=>bs.map(b=>b.dataset.group));
    const reselect=async()=>{
      const target=await whu(page,card,'213');
      await target.click();await btn(dialogBox,'加入志愿表').click();
    };
    const reserve=how.startsWith('reserve');
    if(reserve){
      await page.goto(base+'#admissions/profile');await page.locator('#ad-profile-form').waitFor();
      await go(normal);
      await go(sheetRoute);
      await btn(row(10,true),'添加').click();
      await page.locator('.vs-place').filter({hasText:'正为备选10'}).waitFor();await reselect();
    }else if(how==='sheet'){
      await btn(row(1),'修改专业').click();
      await btn(dialogBox.locator('.md-card').filter({hasText:'大数据管理与应用'}),'加入志愿表').click();
    }else if(how==='single-major'){
      await ui431.priority(page,'专业');await page.locator('[data-rec-search]').fill('药学(中外合作办学)');
      const first=page.locator('.rec-card').filter({hasText:'武汉大学'}).filter({hasText:'213 组'});
      await btn(first,'加入志愿表').click();await btn(dialogBox,'专业1').waitFor();
    }else{
      await ui431.filter(page,'专业','法学');
      await (await whu(page,card)).click();await btn(dialogBox,'加入志愿表').click();
    }
    const original=await book(),before=await tabs();
    if(how==='discipline')assert.deepEqual(before,['107']);
    if(how==='single-major')assert.deepEqual(before,['213']);
    const rewind=reserve?['.vs-summary','[data-rec-search]','#ad-profile-form']:['#portalApp'];
    const forward=reserve?['[data-rec-search]','.vs-summary','[data-rec-search]']:[how==='sheet'?'.vs-summary':'[data-rec-search]'];
    for(const selector of rewind){await page.goBack();await page.locator(selector).waitFor()}
    for(const selector of forward){await page.goForward();await page.locator(selector).waitFor()}
    await dialogBox.waitFor();await shot('restored');
    assert.deepEqual(await book(),original);
    assert.deepEqual(await tabs(),before,'恢复时不可放大或缩小原入口能切换的组');
    if(how==='discipline'){
      assert.deepEqual(await dialogBox.locator('.md-name').allTextContents(),['法学']);
      assert.equal(await page.locator('.rf-remove[aria-label="移除 法学"]').textContent(),'法学');
    }
    if(reserve){
      const hint=page.locator('.vs-place');
      assert.match((await hint.allInnerTexts()).join(''),/正为备选10.*取消指定位置/s);
      if(how==='reserve-cancel'){
        await btn(dialogBox,'关闭').click();await btn(dialog('提示'),'取消').click();
        await btn(hint,'取消指定位置').click();await hint.waitFor({state:'detached'});
        await reselect();
      }
    }
    await btn(dialogBox,'保存志愿').click();await dialogBox.waitFor({state:'detached'});
    const result=await book(),entries=Object.values(result.plans[result.activeId].entries).filter(Boolean);
    if(reserve){
      const e=entries.find(e=>e.groupCode==='213');
      assert.equal(!!e.reserve,how==='reserve');
      if(how==='reserve')assert.equal(e.sheetPosition,10);
      await btn(nav,how==='reserve'?'志愿表(1)':'志愿表(2)').click();
      await btn(row(how==='reserve'?10:2,how==='reserve'),'已填专业1').waitFor();
    }else assert.deepEqual(entries.map(e=>e.groupCode),how==='sheet'?['107','107']:[how==='discipline'?'107':'213']);
  },{empty:['discipline','single-major'].includes(how),sheet:how==='sheet',plan:{...plan,entries:{e1:law}}});
}
for(const [part,width,majors] of [['transport',1280,['交通运输']],['both',320,['交通工程','交通运输']]]){
  test('review-unnumbered-'+part,width,async({page,book,card,dialog,go,shot})=>{
    await page.locator('[data-rec-search]').fill('长沙理工大学');
    const item=card('');await item.click();const picker=dialog('可填专业');
    for(const name of majors)await btn(picker.locator('.md-card').filter({has:btn(page,name)}),'加入志愿表').click();
    assert.match(await picker.locator('.md-count').innerText(),new RegExp('已选 '+majors.length+' 个专业'));
    await btn(picker,'保存志愿').click();await page.locator('.rec-saved').waitFor();
    const message=await page.locator('.rec-saved').innerText();await shot('feedback');
    const result=await book();
    assert.deepEqual(Object.values(result.plans[result.activeId].entries).filter(Boolean).map(e=>e.planMajor),majors);
    await go(sheetRoute);assert.equal(await page.locator('.vs-main .vs-expand').count(),majors.length);
    assert.ok(message.includes(' · '+majors.length+' 个专业'),message);
  },{profile:{province:'江西'},empty:true});
}
test('review-deleted-note',375,async({page,book,open,go,shot,dialog,sheet})=>{
  const b=await open();
  const text='核对专业方向：本机草稿';
  await page.locator('.ad-entry-form [name=note]').fill(text);
  await b.locator('[data-ad-remove]').click();
  await page.locator('.ad-entry').waitFor({state:'detached'});
  const before=await book();
  assert.equal(before.plans.a.entries.e1,null);
  const notice=page.locator('[data-orphan-note]');
  assert.ok((await notice.allInnerTexts()).join('').includes(text),'已移除条目的旧笔记仍能核对');
  await go(sheetRoute);await notice.scrollIntoViewIfNeeded();await shot('deleted');
  await btn(notice,'放弃这份草稿').click();await notice.waitFor({state:'detached'});
  assert.deepEqual(await book(),before);
  await btn(sheet,'新建').click();await btn(dialog('新建志愿表'),'确定').click();
  await dialog('新建志愿表').waitFor({state:'detached'});
  const result=await book();assert.deepEqual(result.plans.a,before.plans.a);
  assert.notEqual(result.activeId,'a');assert.deepEqual(result.plans[result.activeId].entries,{});
},{plan:{...plan,entries:{e1:law}}});
test('review-note-owner',375,async({page,book,shot})=>{
  const note=page.locator('.ad-entry-form [name=note]');await note.fill('上个身份的未提交内容');
  const next={...plan,name:'另一用户表',entries:{e1:{...law,note:'新用户的已存笔记'}}};
  await page.evaluate(({key,next})=>{
    GaojiuChoices.setItem(key,JSON.stringify({activeId:'a',plans:{a:next}}));
    document.dispatchEvent(new CustomEvent('gaojiu:choices-changed',{detail:{ownerChanged:true}}));
  },{key,next});
  await shot('owner');
  assert.equal(await note.inputValue(),'新用户的已存笔记');
  assert.equal(await page.locator('[data-orphan-note]').count(),0);
  assert.deepEqual((await book()).plans.a,next);
},{plan:{...plan,entries:{e1:law}}});
test('review-profile-owner',320,async({page})=>{
  await page.goto(base+'#admissions/profile');
  const form=page.locator('#ad-profile-form');
  await form.locator('[name=score]').fill('601');
  const newer={...profile,province:'广东',year:'2029',score:'580',rank:''};
  await page.evaluate(({profileKey,newer})=>{
    GaojiuChoices.setItem(profileKey,JSON.stringify(newer));
    document.dispatchEvent(new CustomEvent('gaojiu:choices-changed',{detail:{ownerChanged:true}}));
  },{profileKey,newer});
  assert.deepEqual(await form.evaluate(f=>['province','year','score','rank'].map(k=>f.elements[k].value)),['广东','2029','580','']);
  assert.ok(await btn(form,'保存高考信息').isEnabled());
  assert.deepEqual(await page.evaluate(()=>GaojiuAdmissions.getProfile()),newer);
});
for(const [label,down,up,detail,prevent] of [
  ['fast',90,120,1,true],['held',450,540,1,true],['double',450,540,2,true],
  ['delayed-double',680,780,2,true],['late-frame',680,730,1,true],['new-click',900,930,1,false]
]){
  test('boundary-'+label,320,async({page,card,dialog,book,shot})=>{
    await (await whu(page,card,'213')).click();
    const picker=dialog('可填专业');
    await btn(picker,'加入志愿表').click();
    const rect=await btn(picker,'保存志愿').boundingBox();
    const x=rect.x+rect.width/2,y=rect.y+rect.height/2;
    await page.clock.install({time:new Date('2026-12-28T08:00:00Z')});
    await page.clock.pauseAt(new Date('2026-12-28T08:00:01Z'));
    await page.mouse.click(x,y);await page.locator('.rec-saved').waitFor();
    const after=await book();assert.equal(Object.values(after.plans[after.activeId].entries).filter(Boolean).length,1);
    // A busy rendering thread can only display the saved result at +400 ms.
    // The second gesture starts just 280 ms after the feedback first appears.
    if(label==='late-frame')await page.clock.fastForward(400);
    await page.clock.runFor(down-(label==='late-frame'?400:0));
    const exposed=await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('a')?.href,{x,y});
    assert.equal(exposed,base+'graduate.html');
    const navigations=[];
    page.on('request',r=>{if(r.isNavigationRequest())navigations.push(r.url())});
    await page.mouse.down({clickCount:detail});
    await page.clock.runFor(up-down);
    await page.mouse.up({clickCount:detail});
    if(!prevent||navigations.length)await page.waitForURL('**/graduate.html');
    await shot('outcome');
    assert.deepEqual(navigations,prevent?[]:[exposed]);
    assert.equal(page.url(),prevent?base+'#'+normal:exposed);
    if(prevent)assert.deepEqual(await book(),after);
  },{empty:true});
}
for(const [what,width] of [['entry',1280],['plan',320]]){
  test('cross-stale-'+what,width,async({page,open,book,card,dialog,go,shot})=>{
    const q=await open(),msg='只供复制的合成核验笔记';
    await page.locator('.ad-entry-form [name=note]').fill(msg);
    await (await whu(page,card)).click();
    const picker=dialog('可填专业');
    await btn(picker.locator('.md-card').filter({hasText:'法学'}),'加入志愿表').click();
    if(what==='plan')await q.locator('details.ad-delete-plan summary').click();
    await q.locator(what==='plan'?'[data-ad-delete-plan]':'[data-ad-remove]').click();
    await page.locator('dialog.md-picker[data-stale]').waitFor();
    await btn(picker,'关闭').click();await btn(dialog('提示'),'放弃并刷新').click();
    await picker.waitFor({state:'detached'});await page.locator('.ad-entry').waitFor({state:'detached'});
    await page.locator('[data-rec-search]').waitFor();
    const after=await book(),notice=page.locator('[data-orphan-note]');
    if(what==='plan')assert.equal(after.plans.a,null);else assert.equal(after.plans.a.entries.e2,null);
    const first=await notice.allInnerTexts();await shot('list');
    await go(sheetRoute);const second=await notice.allInnerTexts();await shot('sheet');
    assert.equal(second.length,1);assert.ok(second[0].includes(msg));
    assert.deepEqual(first,second);
    await btn(notice,'放弃这份草稿').click();await go(normal);
    assert.equal(await notice.count(),0);assert.deepEqual(await book(),after);
  },{plan:{...plan,entries:{e2:pharmacy}}});
}
// Six digits exercise the wrap just before the rank unit. The first row
// owns four merged cells, the second has none. Repeat with the group in reserve.
for(const [score,rank,reserve,gaps] of [
  ['500','103749',false,[101135,101791,100652,101019]],
  ['450','166333',true,[163719,164375,163236,163603]]
]){
  const e1={...law,sheetPosition:1,reserve};
  const e3={...e1,id:'e3',order:1,planId:'whu-whu-plan-18-2026-da39a3-16',planMajor:'大数据管理与应用'};
  test('grid-six-'+score,320,async({page,sheet,shot})=>{
    await sheet.getByRole('radio',{name:'表格模式'}).check();
    const area=sheet.locator(reserve?'.vs-reserve':'.vs-main');
    const region=area.getByRole('region',{name:'左右滑动查看各年专业数据'});
    await region.getByText(/647\s*\/\s*2614/).waitFor();
    await region.getByText(/653\s*\/\s*1958/).waitFor();
    const issues=[];
    for(const width of [320,375,1273,1274,1279,1280,1291,1292]){
      await page.setViewportSize({width,height:820});
      const layout=await region.evaluate(el=>{
        const rows=[...el.querySelectorAll('tbody tr')].slice(0,2);
        const lines=[],values=[];
        for(const row of rows){
          for(const td of row.querySelectorAll('td:nth-last-child(-n+2)')){
            const value=td.querySelector('.vs-score-value');
            values.push(value.innerText.replace(/\s/g,''));
            const range=new Range();
            range.selectNodeContents(value);
            const box=td.getBoundingClientRect();
            const shown=value.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})&&range.getClientRects().length>0;
            // A line break between label and comparison is fine, never inside the number or its unit.
            const tail=value.firstChild;
            range.setStart(tail,tail.data.search(/\d/));
            const rect=range.getBoundingClientRect();
            if(!shown||range.getClientRects().length!==1||rect.width<=0||rect.left<box.left||rect.right>box.right||
              rect.top<box.top||rect.bottom>box.bottom)lines.push(values.at(-1));
          }
        }
        return {values,lines,overflow:el.scrollWidth>el.clientWidth,outerOverflow:document.documentElement.scrollWidth>innerWidth+1};
      });
      assert.deepEqual(layout.values,gaps.map(n=>'比我位次靠前'+n+'名'));
      assert.equal(layout.overflow,width<1274,'表格横滚边界 '+width);
      assert.equal(layout.outerOverflow,false);
      assert.equal(await area.getByText('左右滑动表格，查看学费和各年专业数据。',{exact:true}).isVisible(),layout.overflow);
      assert.equal(await region.getByText('2025 · 法学',{exact:true}).isVisible(),layout.overflow);
      if(layout.lines.length)issues.push([width,layout.lines]);
      if(width===320||width===1280){
        await region.getByText(/647\s*\/\s*2614/).evaluate(el=>el.scrollIntoView({block:'center',inline:'end'}));
        await shot('years-'+width);
      }
    }
    assert.deepEqual(issues,[],'六位位次差和名必须同行');
  },{sheet:true,profile:{score,rank},plan:{...plan,entries:{e1,e3}}});
}
(async()=>{
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||(process.platform==='win32'?'chrome':undefined)});
  try{
    const filter=new RegExp(process.env.FLOW_ONLY||'.');
    const selected=tests.filter(t=>filter.test(t.name));
    assert.ok(selected.length>0,'未选择任何志愿流程用例');
    for(const t of selected)await run(browser,t);
    if(!process.env.FLOW_ONLY)await require('./sheet-late.cjs')(browser);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
