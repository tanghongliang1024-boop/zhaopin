const assert = require('node:assert/strict');

// Use the released client and actual local shards. The caller blocks all external requests.
module.exports = async function checkSixHistory(page,base){
  const rows=page.locator('.ad-facts-results tbody tr');
  const input=async(province,year,type,school,q='')=>{
    const query=new URLSearchParams({province,year,type,school,q});
    await page.goto(base+'#admissions/data?'+query);
    await page.locator('[data-facts-form]').waitFor({timeout:15000});
    await page.waitForFunction(([p,y,k])=>{
      const form=document.querySelector('[data-facts-form]');
      return form && form.elements.province.value===p && form.elements.year.value===y &&
        form.elements.type.value===k && document.querySelector('.ad-facts-results tbody tr');
    },[province,year,type],{timeout:20000});
  };
  await input('贵州','2025','plan','安徽师范大学','生态学');
  assert.match(await rows.first().innerText(),/生态学/);
  const link=page.locator('[data-filing-link]');
  assert.equal(await link.count(),1,'贵州 2025 独立计划应能切到投档表');
  await link.click();
  await page.locator('[data-filing-view]').waitFor({timeout:15000});
  assert.match(await page.locator('[data-filing-view]').innerText(),/贵州.*含调整/);
  await input('贵州','2025','quota','清华大学','理科各专业');
  const tsinghua=rows.filter({hasText:'522'}).filter({hasText:'理科各专业'});
  assert.equal(await tsinghua.count(),1);
  const body=await tsinghua.innerText();
  assert.match(body,/投档表列计划数\s*29 人/);
  assert.match(body,/投档人数\s*31 人/);
  assert.match(body,/投档最低分\s*681 分/);
  await input('贵州','2024','admission','阿坝师范学院','数学与应用数学');
  const prior=await rows.filter({hasText:'501'}).first().innerText();
  assert.match(prior,/投档人数\s*1 人/);
  assert.doesNotMatch(prior,/投档表列计划数/);
  await input('广东','2025','admission','北京大学','');
  const gd=await rows.filter({hasText:'专业组 206'}).first().innerText();
  assert.match(gd,/专业组计划数\s*34 人/);
  assert.match(gd,/投档人数\s*35 人/);
  assert.doesNotMatch(gd,/投档表列计划数/);
  await input('湖北','2024','admission','北京体育大学');
  const hb=await rows.filter({hasText:'A04303'}).first().innerText();
  assert.match(hb,/批次线\s*432 分/);
  assert.doesNotMatch(hb,/最低分\s*432/);
  await input('江西','2024','admission','中国人民公安大学');
  assert.match(await rows.filter({hasText:'专业组 102'}).first().innerText(),/投档最低分\s*606 分/);
  await input('湖南','2024','admission','北京大学');
  assert.match(await rows.filter({hasText:'专业组 103'}).first().innerText(),/投档最低分\s*656 分/);
  await input('广西','2024','admission','北京大学');
  assert.match(await rows.filter({hasText:'专业组 102'}).first().innerText(),/投档最低分\s*682 分/);
  await input('湖南','2024','admission','北京大学','304');
  assert.match(await rows.filter({hasText:'专业组 304'}).first().innerText(),/第304组[（(]国家专项[）)]/);
  for(const [p,school,group,score] of [['湖南','北京大学','304','650'],['江西','北京师范大学','161','626']]){
    await input(p,'2024','admission',school,'国家专项');
    const target=rows.filter({hasText:'专业组 '+group});
    assert.equal(await target.count(),1);
    assert.match(await target.innerText(),new RegExp('第'+group+'组[（(]国家专项[）)]'));
    assert.match(await target.innerText(),new RegExp('投档最低分\\s*'+score+' 分'));
  }
  await input('江西','2025','plan','沈阳药科大学','药物制剂');
  const attachment=rows.first().getByRole('link',{name:'原始附件'});
  assert.equal(await attachment.count(),1);
  assert.equal(await attachment.getAttribute('href'),'https://zs.syphu.edu.cn/__local/D/87/5C/0BD46ABE27618932E75FCFD5288_3FCBBFF0_5D96C.jpg');
  await input('湖北','2025','admission','天津医科大学','F09501');
  assert.match(await rows.first().innerText(),/无投档考生/);
  await input('湖北','2025','admission','北京大学','A00106');
  const firstPage=rows.first();
  assert.match(await firstPage.innerText(),/投档最低分\s*668 分/);
  const picture=firstPage.getByRole('link',{name:'原表第 1 页'});
  assert.equal(await picture.count(),1);
  assert.equal(await picture.getAttribute('href'),'https://jyt.hubei.gov.cn/bmdt/ztzl/gxzs/zszy/zsfw/202507/W020250721739004353839_ORIGIN.jpg');
  console.log('六地历史招生计划、投档分数、组级及分专业口径检查通过');
};
