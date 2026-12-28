const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
 const page=await browser.newPage({viewport:{width:375,height:800}});
 page.setDefaultTimeout(2200);
 await page.setContent('<main id="admissionsApp"></main>');
 await page.evaluate(()=>{
   location.hash='admissions/plans';
   window.GaojiuChoices=new Map();
   GaojiuChoices.getItem=GaojiuChoices.get;
   GaojiuChoices.setItem=GaojiuChoices.set;
   window.GaojiuAdmissionsData={schools:[{id:'1',name:'甲大学',province:'湖南'},{id:'2',name:'乙大学',province:'湖北'}],majors:[{id:'a',name:'软件工程'},{id:'b',name:'数学'}]};
 });
 await page.addStyleTag({path:'admissions.css'});
 await page.addScriptTag({path:'exam-years.js'});
 await page.addScriptTag({path:'simulation.js'});
 await page.addScriptTag({path:'voluntary.js'});
 await page.addScriptTag({path:'admissions.js'});
 await page.evaluate(()=>GaojiuAdmissions.render());
 const field=n=>page.locator('[name="'+n+'"]');
 assert.equal(await page.locator('#ad-profile-form').count(),1,'首次模拟应直接填写高考信息');
 await field('province').selectOption('湖南');
 await field('year').selectOption('2027');
 await page.locator('#ad-profile-form summary').click();
 await field('track').selectOption('新高考选科');
 await page.locator('#ad-profile-form summary').click();
 const subject=value=>page.locator('[name=subjects][value="'+value+'"]');
 await subject('物理').check();
 await subject('历史').check();
 assert.equal(await subject('物理').isChecked(),false);
 await field('score').fill('555');
 await page.click('#ad-profile-form button[type=submit]');
 {
   assert.equal(await page.locator('#ad-profile-form').count(),1,'湖南新高考缺少再选时不可提交');
   await subject('物理').check();
   await subject('化学').check();
   await subject('生物').check();
   await page.click('#ad-profile-form button[type=submit]');
 }
 assert.match(await page.locator('.ad-simulation').innerText(),/555 分/);
 const injectConflict=()=>page.evaluate(()=>{
   const key='gaojiu:admissions-profile:1';
   const saved=GaojiuChoices.get(key);
   GaojiuChoices.set(key,JSON.stringify({...JSON.parse(saved),subjects:['物理','历史']}));
   return saved;
 });
 const valid=await injectConflict();
 await field('name').fill('冲突方案');
 await page.click('#ad-create-plan button');
 assert.equal(await page.locator('#ad-add-entry').count(),0,'提交前同步了冲突选科');
 await page.evaluate(()=>GaojiuAdmissions.render());
 assert.equal(await page.locator('#ad-create-plan').count(),0);
 assert.equal(await page.locator('#ad-profile-form').count(),1);
 await page.evaluate(saved=>{
   GaojiuChoices.set('gaojiu:admissions-profile:1',saved);
   GaojiuAdmissions.render();
 },valid);
 await field('name').fill('模拟一');
 await page.click('#ad-create-plan button');
 for(const [q,m] of [['乙','软件'],['甲','数学']]){
   await field('schoolSearch').fill('不存在');
   assert.equal(await page.locator('[name=schoolId] option:not([disabled]):not([value=""])').count(),0);
   await field('schoolSearch').fill(q);
   await field('majorSearch').fill(m);
   assert.equal(await field('schoolId').inputValue(),'');
   await field('schoolId').selectOption(q==='乙'?'2':'1');
   assert.equal(await page.locator('[name=majorId] option:enabled').count(),2);
   await page.click('#ad-add-entry button');
   assert.equal(await page.locator('.ad-entry').count(),q==='乙'?0:1);
   await field('schoolSearch').fill('无匹配');
   assert.equal(await field('schoolId').inputValue(),'');
   await field('schoolSearch').fill(q);
   await field('schoolId').selectOption(q==='乙'?'2':'1');
   await field('majorId').selectOption(m==='软件'?'a':'b');
   await page.click('#ad-add-entry button');
 }
 assert.deepEqual(await page.locator('.ad-entry h3').allTextContents(),['乙大学','甲大学']);
 assert.match(await page.locator('.ad-audit').innerText(),/专业组待核对 2/);
 await page.click('[data-ad-move=down]:enabled');
 assert.deepEqual(await page.locator('.ad-entry h3').allTextContents(),['甲大学','乙大学']);
 await field('schoolId').selectOption('1');
 await field('majorId').selectOption('b');
 await page.locator('#ad-add-entry [name=groupCode]').fill('101');
 await page.click('#ad-add-entry button');
 const last=page.locator('.ad-entry-form').last();
 await last.locator('[name=groupCode]').fill('');
 await last.locator('button').click();
 const saved=await page.evaluate(()=>Object.values(JSON.parse(GaojiuChoices.get('gaojiu:admissions-plans:1')).plans)[0].entries);
 assert.equal(Object.values(saved).filter(e=>e.groupCode==='101').length,1,'修改组号不可产生重复志愿');
 await page.locator('[data-ad-remove]').last().click();
 await page.click('[data-ad-remove]');
 assert.equal(await page.locator('.ad-entry h3').innerText(),'乙大学');
 await injectConflict();
 await page.evaluate(()=>GaojiuAdmissions.render());
 assert.equal(await page.locator('#ad-create-plan').count(),0);
 assert.equal(await page.locator('.ad-entry h3').innerText(),'乙大学');
 assert.match(await page.locator('.ad-profile-error').innerText(),/首选/);
 // Replay each stale write from the same editable view. After a rejected
 // year/province change the new view is intentionally read-only.
 const original=await page.evaluate(()=>GaojiuChoices.get('gaojiu:admissions-plans:1'));
 const restore=async()=>{
   await page.evaluate(original=>{GaojiuChoices.set('gaojiu:admissions-plans:1',original);GaojiuAdmissions.render()},original);
   assert.ok(await field('schoolId').isEnabled());
 };
 for(const patch of [{year:'2028'},{province:'江西'},{updatedAt:'2027-02-01T00:00:00Z'}]){
   await restore();
   const before=await page.evaluate(patch=>{
     const key='gaojiu:admissions-plans:1',state=JSON.parse(GaojiuChoices.get(key));
     Object.assign(state.plans[state.activeId],patch);
     GaojiuChoices.set(key,JSON.stringify(state));
     return GaojiuChoices.get(key);
   },patch);
   await field('schoolId').selectOption('1');
   await page.click('#ad-add-entry button');
   assert.equal(await page.evaluate(saved=>GaojiuChoices.get('gaojiu:admissions-plans:1')===saved,before),true,'同 ID 不同省年或版本不得串表');
 }
 await restore();
 const untouched=await page.evaluate(()=>{
   const key='gaojiu:admissions-plans:1';
   const state=JSON.parse(GaojiuChoices.get(key));
   const other={...state.plans[state.activeId],id:'other',entries:{}};
   state.plans={other};state.activeId='other';
   GaojiuChoices.set(key,JSON.stringify(state));
   return GaojiuChoices.get(key);
 });
 await field('schoolId').selectOption('1');
 await page.click('#ad-add-entry button');
 assert.equal(await page.evaluate(before=>GaojiuChoices.get('gaojiu:admissions-plans:1')===before,untouched),true,'旧页面不得写入替代方案');
 console.log('PASS');
 }finally{await browser.close()}
})();
