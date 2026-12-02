import { test, expect, type Page, type Locator, type APIRequestContext } from '@playwright/test';
// @ts-expect-error Node-only synthetic JWT fixture; never included in production.
import { tokenFor } from '../../scripts/test/api-server.mjs';
import type { GrowthRecord } from '../../src/contracts/growth';

const A='00000000-0000-4000-8000-000000000001';
const B='00000000-0000-4000-8000-000000000002';
const session=(id:string)=>({access_token:tokenFor(id),refresh_token:'fixture',expires_at:Math.floor(Date.now()/1000)+3600,expires_in:3600,token_type:'bearer',user:{id,email:(id===A?'a':'b')+'@example.test',role:'authenticated',aud:'authenticated'}});
async function rpc(request:APIRequestContext,user:string,name:string,data:Record<string,unknown>={}):Promise<GrowthRecord>{
  const response=await request.post('/rest/v1/rpc/'+name,{headers:{Authorization:'Bearer '+tokenFor(user),'Content-Type':'application/json'},data});
  expect(response.ok(),name+' should succeed').toBe(true);
  return await response.json() as GrowthRecord;
}
async function installSession(page:Page,id:string):Promise<void>{
  await page.addInitScript(value=>{if(!localStorage.getItem('gaojiu-account-v1'))localStorage.setItem('gaojiu-account-v1',JSON.stringify(value));},session(id));
}
async function ready(page:Page):Promise<void>{
  await expect(page.locator('#growthApp').getByRole('heading',{name:'成长规划',exact:true})).toBeVisible();
  await expect(page.locator('#growthApp').getByRole('status')).toHaveText(/已读取|还没有成长档案|已保存|全部历史快照已删除/);
  await expect(page.locator('#growthApp').getByRole('alert')).toHaveCount(0);
}
test.beforeEach(async({request})=>{
  for(const id of [A,B]){const record=await rpc(request,id,'read_growth_profile');if(record.current||record.history.length)await rpc(request,id,'delete_growth_profile',{p_expected_revision:record.revision});}
});

test('actual page, SDK and PostgreSQL preserve goals, evidence, tasks, history and deletion across refresh',async({page,request})=>{
  test.setTimeout(90000);
  const external:string[]=[];
  await page.route(/^https?:\/\//,async route=>{const url=new URL(route.request().url());if(!['127.0.0.1','localhost'].includes(url.hostname)){external.push(url.origin+url.pathname);await route.abort();}else await route.continue();});
  await installSession(page,A);
  await page.goto('/#growth/profile');await ready(page);
  const ui=page.locator('#growthApp');
  await ui.getByLabel('当前阶段').selectOption('high-school');
  await ui.getByLabel('实际专业').fill('系统测试合成专业');
  await ui.getByLabel('当前学期').fill('2026 秋季');
  await ui.getByRole('link',{name:'职业目标',exact:true}).click();
  for(let count=0;count<3;count++){
    await ui.getByRole('button',{name:'添加职业目标',exact:true}).click();
    await ui.getByRole('button',{name:'全选该目标的试点地区',exact:true}).last().click();
  }
  await expect(ui.getByRole('group',{name:'选择就业地区',exact:true}).getByRole('checkbox')).toHaveCount(126);
  await expect(ui.getByRole('button',{name:'添加职业目标',exact:true})).toBeDisabled();
  await ui.getByLabel('我了解上述用途与存储位置，同意保存本次成长资料',{exact:true}).check();
  await ui.getByRole('button',{name:'保存档案与快照',exact:true}).click();
  await expect(ui.getByRole('status')).toContainText('已保存');
  const first=await rpc(request,A,'read_growth_profile');
  expect(first.current?.profile.goals).toHaveLength(3);
  expect(first.current?.profile.goals.every(goal=>goal.regionCodes.length===42)).toBe(true);
  expect(first.history).toHaveLength(1);
  await page.reload();await ready(page);
  await ui.getByRole('link',{name:'我的档案',exact:true}).click();
  await expect(ui.getByLabel('实际专业')).toHaveValue('系统测试合成专业');
  await ui.getByRole('link',{name:'能力证据',exact:true}).click();
  await ui.getByLabel('编程与调试基础 · 当前情况').selectOption('has');
  await ui.getByLabel('编程与调试基础 · 成果标题').fill('合成课程程序');
  await ui.getByLabel('编程与调试基础 · 证据说明').fill('本条为系统自动化测试使用的合成成果，完成了输入输出设计、边界处理、调试记录与结果核对。');
  await ui.getByLabel('测试用例与边界设计 · 当前情况').selectOption('lacks');
  await ui.getByLabel('我了解上述用途与存储位置，同意保存本次成长资料',{exact:true}).check();
  await ui.getByRole('button',{name:'保存档案与快照',exact:true}).click();
  await expect(ui.getByRole('status')).toContainText('已保存');
  await ui.getByRole('link',{name:'能力诊断',exact:true}).click();
  for(const label of ['已具备（自报）','待补齐','待确认','不适用（阶段规则）'])await expect(ui.getByText(label,{exact:true}).first()).toBeVisible();
  const second=await rpc(request,A,'read_growth_profile');
  expect(second.history).toHaveLength(2);
  expect(new Set(second.current?.assessment.items.map(item=>item.state))).toEqual(new Set(['met','gap','unknown','not_applicable']));
  await ui.getByRole('link',{name:'成长任务',exact:true}).click();
  await expect(ui.locator('.gr-task')).toHaveCount(5);
  await ui.locator('.gr-task select').first().selectOption('done');
  await ui.locator('.gr-task textarea').first().fill('系统测试：任务已打卡，能力证据仍需另行确认。');
  await ui.getByLabel('我了解上述用途与存储位置，同意保存本次成长资料',{exact:true}).check();
  await ui.getByRole('button',{name:'保存档案与快照',exact:true}).click();
  await expect(ui.getByRole('status')).toContainText('已保存');
  const third=await rpc(request,A,'read_growth_profile');
  expect(third.current?.assessment.items).toEqual(second.current?.assessment.items);
  expect(Object.values(third.current?.profile.taskStates||{})).toContain('done');
  expect(Object.values(third.current?.profile.taskNotes||{})).toContain('系统测试：任务已打卡，能力证据仍需另行确认。');
  expect(third.history).toHaveLength(3);
  await ui.getByRole('link',{name:'历史快照',exact:true}).click();
  await expect(ui.locator('.gr-snapshot')).toHaveCount(3);
  await ui.locator('.gr-snapshot summary').last().click();
  await expect(ui.locator('.gr-snapshot').last().getByText('系统测试合成专业',{exact:false})).toBeVisible();
  await ui.getByRole('link',{name:'真实岗位',exact:true}).click();
  await ui.getByLabel('岗位范围').selectOption('all');
  const bridge=ui.getByRole('link',{name:'查看站内岗位详情',exact:true}).first();
  await expect(bridge).toBeVisible();
  await bridge.click();
  await expect(page.locator('#detail')).toBeVisible();
  await page.goto('/#growth/tasks');await ready(page);
  await expect(ui.locator('.gr-task select').first()).toHaveValue('done');
  for(const width of [320,390,1280]){
    await page.setViewportSize({width,height:900});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.evaluate(()=>window.scrollTo(0,0));
    await page.screenshot({path:'test-results/growth-system-'+width+'.png',fullPage:false});
  }
  await ui.getByRole('link',{name:'历史快照',exact:true}).click();
  await ui.getByLabel('我确认删除成长档案及全部历史快照').check();
  await ui.getByRole('button',{name:'删除成长档案及历史',exact:true}).click();
  await expect(ui.getByText('暂无历史快照',{exact:true})).toBeVisible();
  const removed=await rpc(request,A,'read_growth_profile');expect(removed.deleted).toBe(true);expect(removed.current).toBeNull();expect(removed.history).toEqual([]);
  await page.goto('/#growth/profile');await ready(page);
  await ui.getByLabel('当前学期').fill('2027 春季');
  await ui.getByRole('link',{name:'职业目标',exact:true}).click();
  await ui.getByRole('button',{name:'添加职业目标',exact:true}).click();
  await ui.getByLabel('软件开发 · 长沙',{exact:true}).check();
  await ui.getByLabel('我了解上述用途与存储位置，同意保存本次成长资料',{exact:true}).check();
  await ui.getByRole('button',{name:'保存档案与快照',exact:true}).click();
  await expect(ui.getByRole('status')).toContainText('已保存');
  const rebuilt=await rpc(request,A,'read_growth_profile');expect(rebuilt.revision).toBeGreaterThan(removed.revision);expect(rebuilt.history).toHaveLength(1);expect(rebuilt.current?.profile.major).toBe('');
  expect(external).toEqual([]);
});

test('restoring a different signed session never inherits the former account growth data',async({page,request})=>{
  await installSession(page,A);await page.goto('/#growth/profile');await ready(page);
  const ui=page.locator('#growthApp');
  await ui.getByLabel('实际专业').fill('仅限合成账号 A 的专业');
  await ui.getByLabel('当前学期').fill('2026 秋季');
  await ui.getByRole('link',{name:'职业目标',exact:true}).click();
  await ui.getByRole('button',{name:'添加职业目标',exact:true}).click();
  await ui.getByLabel('软件开发 · 长沙',{exact:true}).check();
  await ui.getByLabel('我了解上述用途与存储位置，同意保存本次成长资料',{exact:true}).check();
  await ui.getByRole('button',{name:'保存档案与快照',exact:true}).click();await expect(ui.getByRole('status')).toContainText('已保存');
  await page.evaluate(value=>localStorage.setItem('gaojiu-account-v1',JSON.stringify(value)),session(B));
  await page.goto('/#growth/profile');await page.reload();await ready(page);
  await expect(ui.getByLabel('实际专业')).toHaveValue('');
  await expect(ui.getByText('仅限合成账号 A 的专业',{exact:false})).toHaveCount(0);
  expect((await rpc(request,B,'read_growth_profile')).current).toBeNull();
  expect((await rpc(request,A,'read_growth_profile')).current?.profile.major).toBe('仅限合成账号 A 的专业');
  await page.evaluate(value=>localStorage.setItem('gaojiu-account-v1',JSON.stringify(value)),session(A));
  await page.reload();await ready(page);
  await expect(ui.getByLabel('实际专业')).toHaveValue('仅限合成账号 A 的专业');
});

test('keyboard reaches profile, save, feedback and confirmed deletion with visible focus',async({page})=>{
  test.setTimeout(90000);
  await installSession(page,A);await page.goto('/#growth/profile');await ready(page);
  const ui=page.locator('#growthApp');
  async function tabTo(target:Locator):Promise<void>{
    for(let count=0;count<110;count++){
      if(await target.evaluate(node=>node===document.activeElement))break;
      await page.keyboard.press('Tab');
    }
    await expect(target).toBeFocused();
    expect(await target.evaluate(node=>{const css=getComputedStyle(node);return node.matches(':focus-visible')&&css.outlineStyle!=='none'&&parseFloat(css.outlineWidth)>=2;})).toBe(true);
  }
  const stage=ui.getByLabel('当前阶段'),education=ui.getByLabel('当前学历层次');
  await tabTo(stage);await page.keyboard.press('Tab');await expect(education).toBeFocused();
  await page.keyboard.press('Shift+Tab');await expect(stage).toBeFocused();
  await tabTo(ui.getByLabel('实际专业'));await page.keyboard.type('键盘合成专业');
  await page.keyboard.press('Tab');await expect(ui.getByLabel('当前学期')).toBeFocused();await page.keyboard.type('2026 秋季');
  await tabTo(ui.getByRole('link',{name:'职业目标',exact:true}));await page.keyboard.press('Enter');
  await tabTo(ui.getByRole('button',{name:'添加职业目标',exact:true}));await page.keyboard.press('Enter');
  const region=ui.getByLabel('软件开发 · 长沙',{exact:true});await tabTo(region);await page.keyboard.press('Space');await expect(region).toBeChecked();
  const consent=ui.getByLabel('我了解上述用途与存储位置，同意保存本次成长资料',{exact:true});await tabTo(consent);await page.keyboard.press('Space');await expect(consent).toBeChecked();
  await tabTo(ui.getByRole('button',{name:'保存档案与快照',exact:true}));await page.keyboard.press('Enter');await expect(ui.getByRole('status')).toContainText('已保存');
  await tabTo(ui.getByRole('link',{name:'使用反馈',exact:true}));await page.keyboard.press('Enter');
  await tabTo(ui.getByLabel('问题描述'));await page.keyboard.type('键盘合成反馈');
  await page.keyboard.press('Tab');await expect(ui.getByLabel('反馈预览')).toBeFocused();
  const copy=ui.getByRole('button',{name:'复制反馈',exact:true}),download=ui.getByRole('button',{name:'下载反馈 JSON',exact:true});
  await tabTo(copy);await page.keyboard.press('Tab');await expect(download).toBeFocused();
  await page.keyboard.press('Shift+Tab');await expect(copy).toBeFocused();
  await tabTo(download);const downloaded=page.waitForEvent('download');await page.keyboard.press('Enter');expect((await downloaded).suggestedFilename()).toBe('gaojiu-growth-feedback.json');
  await tabTo(ui.getByRole('link',{name:'历史快照',exact:true}));await page.keyboard.press('Enter');
  const confirm=ui.getByLabel('我确认删除成长档案及全部历史快照');await tabTo(confirm);await page.keyboard.press('Space');await expect(confirm).toBeChecked();
  await tabTo(ui.getByRole('button',{name:'删除成长档案及历史',exact:true}));await page.keyboard.press('Enter');
  await expect(ui.getByText('暂无历史快照',{exact:true})).toBeVisible();
});
