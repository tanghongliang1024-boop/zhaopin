'use strict';
const assert=require('node:assert/strict');
const role=(root,role,name)=>root.getByRole(role,{name,exact:true});
async function priority(root,value){
  const mode=role(root,'combobox','推荐模式');
  await mode.selectOption(value);assert.equal(await mode.inputValue(),value);
  // These older scenarios set both dimensions intentionally. Independent switching has separate browser coverage.
  const scope=role(root,'combobox','搜索范围');
  await scope.selectOption(value);assert.equal(await scope.inputValue(),value);
}
async function filter(page,panel,option,tab=''){
  await role(page.locator('.ad-recommend'),'button',panel).click();
  const dialog=role(page,'dialog',panel==='意向'?'填报意向':panel+'筛选');
  await role(dialog,'button','清空已选').click();
  if(tab)await role(dialog,'tab',tab).click();
  if(option){
    const check=role(dialog,'checkbox',option);
    await check.check();assert.ok(await check.isChecked());
  }
  await role(dialog,'button','确定').click();
  await dialog.waitFor({state:'detached'});
}
async function savePick(page,position){
  const picker=role(page,'dialog','可填专业');
  await picker.waitFor();
  await role(picker,'button','专业'+position).waitFor();
  await role(picker,'button','保存志愿').click();
  await picker.waitFor({state:'detached'});
}
module.exports={priority,filter,savePick};
