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
(async()=>{
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||(process.platform==='win32'?'chrome':undefined)});
  try{
    const filter=new RegExp(process.env.FLOW_ONLY||'.');
    const selected=tests.filter(t=>filter.test(t.name));
    assert.ok(selected.length>0,'未选择任何志愿流程用例');
    for(const t of selected)await run(browser,t);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
