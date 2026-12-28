'use strict';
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
      const select=page.locator('.ad-recommend select').filter({has:page.locator('option[value="法学"]')}).first();
      await select.selectOption('法学');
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
(async()=>{
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||(process.platform==='win32'?'chrome':undefined)});
  try{
    const filter=new RegExp(process.env.FLOW_ONLY||'.');
    const selected=tests.filter(t=>filter.test(t.name));
    assert.ok(selected.length>0,'未选择任何志愿流程用例');
    for(const t of selected)await run(browser,t);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
