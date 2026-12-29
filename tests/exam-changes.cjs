'use strict';
// No real accounts. Two pages in one browser context receive actual storage events.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const evidence=process.env.EXAM_EVIDENCE;
const key='gaojiu:admissions-profile:1';
const saved={examType:'普通类',province:'湖南',year:'2026',track:'新高考选科',
  subjects:['物理','化学','生物'],score:'600',rank:'18876',scoreMode:'estimate',batch:'本科批'};
const cases=['change-year','change-province','initial','other-rank','both-years','before-event','unrelated','save-guangdong','save-landscape','plans-landscape','cancel-escape','cancel-close','cancel-escape-landscape','cancel-close-landscape','replace-feedback'];
async function run(browser,name,i){
  const landscape=name.endsWith('-landscape');
  const width=landscape?568:[1280,375,320][i%3];
  const c=await browser.newContext({viewport:{width,height:landscape?320:780},serviceWorkers:'block'});
  c.setDefaultTimeout(9000);
  const errors=[];
  await c.route('**/*',r=>{
    const req=r.request(),url=new URL(req.url());
    const file=path.join(width===1280?'.':'dist',url.pathname.substring(1)||'index.html');
    if(url.origin!=='http://term.test'||req.method()!=='GET'||!fs.existsSync(file)||!fs.statSync(file).isFile()){
      errors.push([req.method(),url.pathname]);return r.abort();
    }
    return r.fulfill({path:file});
  });
  const form=p=>p.locator('#ad-profile-form');
  const field=(p,n)=>form(p).locator('[name='+n+']');
  const save=p=>form(p).getByRole('button',{name:'保存高考信息',exact:true});
  const state=p=>p.evaluate(()=>GaojiuAdmissions.getProfile());
  const init=async()=>{
    const p=await c.newPage();
    p.on('pageerror',e=>errors.push(e.message));
    await p.clock.setFixedTime(new Date('2026-12-28T07:39:36Z'));
    await p.goto(name==='plans-landscape'?'http://term.test/#admissions/plans':'http://term.test/#admissions/profile');
    await form(p).waitFor();
    return p;
  };
  const first=async(p,score)=>{
    await field(p,'province').selectOption('湖南');
    for(const s of saved.subjects)await form(p).locator('input[value="'+s+'"]').check();
    await field(p,'score').fill(score);
  };
  const snap=async (p,suffix)=>{
    if(evidence){fs.mkdirSync(evidence,{recursive:true});await p.screenshot({path:path.join(evidence,name+'-'+suffix+'.png')})}
  };
  let a;
  try{
    a=await init();
    if(name==='plans-landscape')await first(a,'600');
    else if(name!=='initial'){
      const before=['other-rank','both-years'].includes(name)?{...saved,year:'2027',rank:''}:saved;
      await a.evaluate(({key,before})=>{GaojiuChoices.setItem(key,JSON.stringify(before));GaojiuAdmissions.render()},{key,before});
    }
    if(name==='replace-feedback'){
      await field(a,'year').selectOption({label:'高一2029年高考'});
      await save(a).click();
      const feedback=a.locator('.ad-status span');
      await feedback.filter({hasText:'高考信息已保存'}).waitFor();
      const b=await init();
      await field(b,'year').selectOption({label:'高二2028年高考'});
      await save(b).click();
      await b.locator('.ad-status span').filter({hasText:'高考信息已保存'}).waitFor();
      await a.locator('.ad-profile').filter({hasText:'2028 年高考'}).waitFor();
      assert.equal((await state(a)).year,'2028');
      await snap(a,'remote');
      assert.doesNotMatch(await feedback.innerText(),/高考信息已保存/,'另一页更新后不能显示本页旧保存回执');
      return;
    }
    if(name.startsWith('cancel-')){
      await field(a,'year').selectOption({label:'高一2029年高考'});
      if(landscape)await field(a,'province').selectOption('广东');
      await save(a).click();
      await form(a).waitFor({state:'hidden'});
      const before=await state(a);
      assert.deepEqual([before.year,before.score],['2029','600']);
      await a.locator('.ad-status span').filter({hasText:'高考信息已保存'}).waitFor();
      await a.getByRole('link',{name:'修改高考信息',exact:true}).first().click();
      await field(a,'year').selectOption({label:'高二2028年高考'});
      await field(a,'score').fill('580');
      if(name.startsWith('cancel-escape'))await a.keyboard.press('Escape');
      else await form(a).locator('[data-exam-close]').click();
      await form(a).waitFor({state:'hidden'});
      await a.waitForURL('**/#admissions');
      assert.deepEqual(await state(a),before);
      await snap(a,'cancelled');
      assert.equal(await a.getByText('高考信息已保存。',{exact:true}).count(),0,'放弃修改不能再报保存成功');
      await a.getByRole('link',{name:'修改高考信息',exact:true}).first().click();
      assert.equal(await field(a,'score').inputValue(),'600');
      assert.equal(await field(a,'year').inputValue(),'2029');return;
    }
    if(name==='save-guangdong'||landscape){
      await field(a,'province').selectOption('广东');
      await save(a).click();
      assert.equal((await state(a)).province,'广东');
      await form(a).waitFor({state:'hidden'});
      assert.ok(await form(a).isHidden(),'保存成功应关闭弹窗');
      const status=a.locator('.ad-status span').filter({hasText:'高考信息已保存'});
      await status.waitFor();
      assert.equal(await status.count(),1);
      assert.ok(await status.evaluate(el=>{
        const r=el.getBoundingClientRect();
        return r.top>=0 && r.bottom<=innerHeight && document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===el;
      }),'保存成功必须在首屏显示且无遮挡');
      if(name==='save-landscape'){
        const edit=a.getByRole('link',{name:'修改高考信息',exact:true}).first();
        assert.ok(await edit.evaluate(el=>{
          const r=el.getBoundingClientRect();
          return [r.top+2,r.bottom-2].every(y=>el.contains(document.elementFromPoint(r.x+r.width/2,y)));
        }),'横屏保存后修改按钮不得被底栏挡住');
      }
      await snap(a,'done');return;
    }
    const b=await init();
    if(name==='initial')await first(a,'600');
    else if(['other-rank','both-years'].includes(name))await field(a,'year').selectOption('2029');
    else{
      await field(a,'score').fill('601');
      await form(a).locator('.exam-range').filter({hasText:/18383/}).waitFor();
      assert.equal(await field(a,'rank').inputValue(),'18383');
    }
    const draft=()=>form(a).evaluate(f=>['year','province','score','rank'].map(k=>f.elements[k].value));
    if(['initial','other-rank','both-years'].includes(name)){
      await form(a).locator('.exam-range').filter({hasText:/2026 年.*18876/}).waitFor();
      assert.equal(await field(a,'rank').inputValue(),'18876','等位次回填完成再比较两页草稿');
    }
    const previous=await draft();
    if(name==='before-event'){
      // Same owner, no storage notification yet. Recheck immediately before the write.
      const newer={...saved,year:'2027',rank:''};
      await a.evaluate(({key,newer})=>{
        GaojiuChoices.setItem(key,JSON.stringify(newer));
        document.querySelector('#ad-profile-form').requestSubmit();
      },{key,newer});
      assert.deepEqual(await state(a),newer);
    }else{
      await a.evaluate(watch=>{
        window.otherWrite=new Promise(resolve=>window.addEventListener('storage',function onUpdate(e){
          if(e.key===watch){window.removeEventListener('storage',onUpdate);resolve()}
        }));
      },name==='unrelated'?'gaojiu:admissions-favorites:1':key);
      if(name==='unrelated'){
        await b.evaluate(()=>GaojiuChoices.setItem('gaojiu:admissions-favorites:1','{"schools":{}}'));
        await a.evaluate(()=>window.otherWrite);
        await save(a).click();
        const actual=await state(a);
        assert.deepEqual([actual.year,actual.score,actual.rank],['2026','601','18383']);
        return;
      }
      if(name==='initial'){await first(b,'560');await field(b,'year').selectOption('2029')}
      if(name==='other-rank')await field(b,'rank').fill('17835');
      if(name==='both-years')await field(b,'year').selectOption('2028');
      if(name==='change-year')await field(b,'year').selectOption('2027');
      if(name==='change-province')await field(b,'province').selectOption('广东');
      await save(b).click();
      await a.evaluate(()=>window.otherWrite);
    }
    const remote=await state(b);
    if(name!=='before-event' && await save(a).isEnabled())await save(a).click();
    assert.deepEqual(await state(a),remote,'旧稿不能覆盖或拼进其他页面的新资料');
    assert.deepEqual(await draft(),previous,'保留旧稿供用户核对');
    assert.match(await form(a).getByRole('alert').innerText(),/高考信息已更新/);
    assert.deepEqual(await form(a).locator('button[type=submit]').evaluateAll(bs=>bs.map(b=>b.disabled)),[true,true,true]);
    await snap(a,'blocked');
    await a.evaluate(()=>GaojiuAdmissions.render());
    assert.deepEqual(await draft(),previous,'重绘时不能使用新资料填补旧稿');
    await form(a).getByRole('button',{name:'放弃草稿并载入最新信息'}).click();
    // The remote record keeps the selected exam year and any manually entered rank.
    // A cross-year estimate is recomputed for display only, even after a real storage event.
    let shown=remote.rank;
    if(['change-year','initial','both-years','before-event'].includes(name)){
      assert.equal(remote.rank,'','其他页面写入的记录不带跨年参考位次');
      shown=name==='initial'?'43928':'18876';
      await form(a).locator('.exam-range').filter({hasText:new RegExp('2026 年.*'+shown)}).waitFor();
    }
    if(name==='other-rank')assert.equal(shown,'17835');
    assert.deepEqual(await draft(),[remote.year,remote.province,remote.score,shown]);
    assert.deepEqual(await state(a),remote);
    assert.ok(await save(a).isEnabled());
    await snap(a,'reloaded');
  }catch(err){
    if(a)await snap(a,'failure').catch(e=>console.error('screenshot failed',e.message));
    throw err;
  }finally{
    await c.close();
    assert.deepEqual(errors,[]);
  }
}
(async()=>{
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||(process.platform==='win32'?'chrome':undefined)});
  const failures=[];
  try{
    for(const [i,name] of cases.entries()){
      try{await run(browser,name,i);console.log('PASS',name)}
      catch(e){console.error('FAIL',name,e.message);failures.push(e)}
    }
  }finally{await browser.close()}
  if(failures.length)throw new AggregateError(failures,'高考信息冲突与反馈检查未通过');
})().catch(err=>{console.error(err);process.exitCode=1});
