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
 await page.addScriptTag({path:'admissions.js'});
 await page.evaluate(()=>GaojiuAdmissions.render());
 const field=n=>page.locator('[name="'+n+'"]');
 assert.equal(await page.locator('#ad-profile-form').count(),1,'首次模拟应直接填写档案');
 await field('province').selectOption('湖南');
 await field('year').selectOption('2027');
 await field('score').fill('555');
 await page.click('#ad-profile-form button[type=submit]');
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
 await page.click('[data-ad-move=down]:enabled');
 assert.deepEqual(await page.locator('.ad-entry h3').allTextContents(),['甲大学','乙大学']);
 await page.click('[data-ad-remove]');
 assert.equal(await page.locator('.ad-entry h3').innerText(),'乙大学');
 console.log('PASS');
 }finally{await browser.close()}
})();
