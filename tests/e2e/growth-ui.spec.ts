import { test, expect } from '@playwright/test';
import { build } from 'esbuild';
import { resolve } from 'node:path';
import { readFile } from 'node:fs/promises';

let bundle = '';
let styles = '';
test.beforeAll(async () => {
  const built = await build({entryPoints:[resolve('tests/e2e/fixtures/growth-ui.ts')], bundle:true, write:false, format:'iife', platform:'browser'});
  bundle = built.outputFiles[0]!.text;
  styles=(await Promise.all(['dist/style.css','dist/site-shell.css','src/modules/learning/web/growth.css'].map(path=>readFile(path,'utf8')))).join('\n');
});
test.beforeEach(async ({page}) => {
  await page.setContent('<main id="growthApp" class="shell"></main>');
  await page.addStyleTag({content:styles});
  await page.addScriptTag({content:bundle});
  await expect(page.getByRole('heading',{name:'成长规划',exact:true})).toBeVisible();
});

test('visitor preview stays in memory and saving requires sign-in', async ({page}) => {
  await page.getByRole('link',{name:'我的档案',exact:true}).click();
  await page.getByLabel('实际专业').fill('计算机科学与技术');
  await page.getByRole('button',{name:'保存档案与快照',exact:true}).click();
  await expect(page.getByRole('status')).toContainText('登录');
  expect(await page.evaluate(() => (window as any).growthFixture.writes())).toBe(0);
});

test('cloud saving requires explicit session consent and a changed account must consent again', async ({page}) => {
  await page.evaluate(() => (window as any).growthFixture.signIn('a'));
  await page.getByRole('link',{name:'我的档案',exact:true}).click();
  await page.getByRole('button',{name:'保存档案与快照',exact:true}).click();
  await expect(page.getByRole('status')).toContainText('勾选');
  expect(await page.evaluate(() => (window as any).growthFixture.writes())).toBe(0);
  await expect(page.getByText(/云端服务位于新加坡/)).toBeVisible();
  const consent=page.getByLabel('我了解上述用途与存储位置，同意保存本次成长资料',{exact:true});
  await expect(consent).not.toBeChecked();
  await consent.check();
  await page.getByRole('button',{name:'保存档案与快照',exact:true}).click();
  await expect(page.getByRole('status')).toContainText('已保存');
  await page.evaluate(() => (window as any).growthFixture.signIn('b'));
  await expect(consent).not.toBeChecked();
});

test('growth private data is read only on entry and once per account hydration', async ({page}) => {
  await page.evaluate(()=>{location.hash='#admissions';});
  await page.evaluate(()=>(window as any).growthFixture.signIn('a'));
  expect(await page.evaluate(()=>(window as any).growthFixture.reads())).toBe(0);
  await page.evaluate(()=>{location.hash='#growth/profile';});
  await expect(page.getByRole('status')).toContainText('还没有成长档案');
  expect(await page.evaluate(()=>(window as any).growthFixture.reads())).toBe(1);
  await page.evaluate(()=>{location.hash='#positions';});
  await page.evaluate(()=>{location.hash='#growth/tasks';});
  await expect(page.getByRole('heading',{name:'成长任务',exact:true})).toBeVisible();
  expect(await page.evaluate(()=>(window as any).growthFixture.reads())).toBe(1);
});

test('explicit goal, evidence and task changes remain separate and create history only on save', async ({page}) => {
  await page.evaluate(() => (window as any).growthFixture.signIn('a'));
  await page.getByRole('link',{name:'职业目标',exact:true}).click();
  await page.getByRole('button',{name:'添加职业目标',exact:true}).click();
  await page.getByLabel('软件开发 · 武汉市').check();
  await page.getByLabel('我了解上述用途与存储位置，同意保存本次成长资料',{exact:true}).check();
  await page.getByRole('button',{name:'保存档案与快照',exact:true}).click();
  await expect(page.getByRole('status')).toContainText('已保存');
  await page.getByRole('link',{name:'能力证据',exact:true}).click();
  await page.getByLabel('编程实践 · 当前情况').selectOption('has');
  await page.getByLabel('编程实践 · 成果标题').fill('课程程序');
  await page.getByLabel('编程实践 · 证据说明').fill('独立完成课程程序的接口与页面开发，并保留了完整测试和验收记录');
  await page.getByLabel('测试实践 · 当前情况').selectOption('lacks');
  await page.getByRole('button',{name:'更新诊断预览',exact:true}).click();
  await page.getByRole('link',{name:'能力诊断',exact:true}).click();
  await expect(page.getByText('已具备（自报）',{exact:true})).toBeVisible();
  await expect(page.getByText('待补齐',{exact:true})).toBeVisible();
  await expect(page.getByText('待确认',{exact:true})).toBeVisible();
  await expect(page.getByText('不适用（阶段规则）',{exact:true})).toBeVisible();
  expect(await page.evaluate(() => (window as any).growthFixture.writes())).toBe(1);
  await page.getByRole('link',{name:'成长任务',exact:true}).click();
  await page.getByLabel('测试实践 · 任务状态').selectOption('done');
  await page.getByRole('link',{name:'能力诊断',exact:true}).click();
  await expect(page.getByText('待补齐',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'保存档案与快照',exact:true}).click();
  await page.getByRole('link',{name:'历史快照',exact:true}).click();
  await expect(page.getByText('版本 2',{exact:true})).toBeVisible();
  await expect(page.getByText('版本 1',{exact:true})).toBeVisible();
});

test('conflict keeps the unsaved draft and requires explicit reload', async ({page}) => {
  await page.evaluate(() => (window as any).growthFixture.signIn('a'));
  await page.getByRole('link',{name:'我的档案',exact:true}).click();
  await page.getByLabel('实际专业').fill('未保存专业');
  await page.getByLabel('我了解上述用途与存储位置，同意保存本次成长资料',{exact:true}).check();
  await page.evaluate(() => (window as any).growthFixture.failNext('conflict'));
  await page.getByRole('button',{name:'保存档案与快照',exact:true}).click();
  await expect(page.getByRole('alert')).toContainText('冲突');
  await expect(page.getByLabel('实际专业')).toHaveValue('未保存专业');
  await expect(page.getByRole('button',{name:'重新读取云端档案',exact:true})).toBeVisible();
});

test('validation identifies the field with bounded safe text and excludes internal error details',async({page})=>{
  await page.evaluate(()=>(window as any).growthFixture.signIn('a'));
  await page.getByRole('link',{name:'我的档案',exact:true}).click();
  await page.getByLabel('我了解上述用途与存储位置，同意保存本次成长资料',{exact:true}).check();
  for(const message of ['学期长度或格式不正确','专业长度或格式不正确','成果链接格式不正确','<img src=x onerror=window.validationXss=true>成果链接格式不正确','成果说明'+ '文'.repeat(300)+'DO_NOT_DISPLAY_TAIL']){
    await page.evaluate(value=>(window as any).growthFixture.failNext('validation',value),message);
    await page.getByRole('button',{name:'保存档案与快照',exact:true}).click();
    const alert=page.getByRole('alert');
    await expect(alert).toContainText([...message].slice(0,300).join(''));
    await expect(alert).toContainText('资料未通过校验');
    await expect(alert).not.toContainText('RAW_HTTP_INTERNAL_DETAIL_MUST_NOT_APPEAR');
    await expect(alert).not.toContainText('DO_NOT_DISPLAY_TAIL');
  }
  await expect(page.locator('#growthApp img')).toHaveCount(0);
  expect(await page.evaluate(()=>(window as any).validationXss)).toBeUndefined();
  expect(await page.evaluate(()=>(window as any).growthFixture.writes())).toBe(0);
});

test('account switch clears visible state and discards a previous account response', async ({page}) => {
  await page.evaluate(() => { const f=(window as any).growthFixture; f.holdNextRead(); f.signIn('a'); });
  await page.evaluate(() => (window as any).growthFixture.signIn('b'));
  await page.evaluate(() => (window as any).growthFixture.resolveHeldRead('不应出现的旧账号专业'));
  await page.getByRole('link',{name:'我的档案',exact:true}).click();
  await expect(page.getByLabel('实际专业')).toHaveValue('');
  await expect(page.getByText('不应出现的旧账号专业')).toHaveCount(0);
});

test('self-reported strings render as text and no raw evidence goes into feedback', async ({page}) => {
  await page.getByRole('link',{name:'我的档案',exact:true}).click();
  await page.getByLabel('实际专业').fill('<img src=x onerror=window.xss=true>');
  await page.getByRole('link',{name:'使用反馈',exact:true}).click();
  await expect(page.locator('#growthApp img')).toHaveCount(0);
  await expect(page.getByLabel('反馈预览')).not.toContainText('onerror');
  await expect(page.getByLabel('反馈预览')).not.toContainText('a@example.test');
  expect(await page.evaluate(() => (window as any).xss)).toBeUndefined();
});

test('job comparison keeps uncertain locations and non-open status explicit', async ({page}) => {
  await page.getByRole('link',{name:'真实岗位',exact:true}).click();
  await expect(page.getByText('本站暂未收录符合条件的有效岗位',{exact:true})).toBeVisible();
  await expect(page.getByRole('link',{name:'查看招聘原文',exact:true})).toHaveCount(0);
  await page.getByLabel('岗位范围').selectOption('history');
  await expect(page.getByText('具体工作地待确认',{exact:true})).toBeVisible();
  await expect(page.getByText('已截止',{exact:true})).toBeVisible();
  await expect(page.getByRole('link',{name:'查看招聘原文',exact:true})).toHaveAttribute('href','https://example.org/job');
});

test('selected region sample counts deduplicate a multi-city job and exclude unverified or closed samples',async({page})=>{
  await page.getByRole('link',{name:'职业目标',exact:true}).click();
  await page.getByRole('button',{name:'添加职业目标',exact:true}).click();
  await page.getByRole('button',{name:'全选该目标的试点地区',exact:true}).click();
  await page.evaluate(()=>(window as any).growthFixture.useMultiCityJobs());
  await page.getByRole('link',{name:'真实岗位',exact:true}).click();
  const counts=page.locator('.gr-job-counts');await counts.locator('summary').click();
  await expect(counts.getByText('武汉市：1 条',{exact:true})).toBeVisible();
  await expect(counts.getByText('长沙市：1 条',{exact:true})).toBeVisible();
  await expect(counts.getByText('合计：1 条本站有效岗位样本（按岗位去重）',{exact:true})).toBeVisible();
  await expect(counts).toContainText('多地岗位可计入多个地区');
  await expect(counts).toContainText('不代表招聘人数或完整市场供给');
  await expect(counts).toContainText('2026-12-02T04:00:00.000Z');
});

test('deletion explicitly includes saved history', async ({page}) => {
  await page.evaluate(() => (window as any).growthFixture.signIn('a'));
  await page.getByRole('link',{name:'我的档案',exact:true}).click();
  await page.getByLabel('我了解上述用途与存储位置，同意保存本次成长资料',{exact:true}).check();
  await page.getByRole('button',{name:'保存档案与快照',exact:true}).click();
  await page.getByRole('link',{name:'历史快照',exact:true}).click();
  await page.getByLabel('我确认删除成长档案及全部历史快照').check();
  await page.getByRole('button',{name:'删除成长档案及历史',exact:true}).click();
  await expect(page.getByText('暂无历史快照',{exact:true})).toBeVisible();
  expect(await page.evaluate(() => (window as any).growthFixture.removals())).toBe(1);
});

test('responsive pages stay within the viewport', async ({page}) => {
  for(const width of [320,390,1280]){
    await page.setViewportSize({width,height:900});
    await page.getByRole('link',{name:'职业目标',exact:true}).click();
    if(await page.getByRole('button',{name:'添加职业目标',exact:true}).isEnabled())await page.getByRole('button',{name:'添加职业目标',exact:true}).click();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
    expect(await page.getByRole('navigation',{name:'成长规划导航'}).evaluate(el=>el.getBoundingClientRect().height)).toBeLessThan(100);
    await page.evaluate(()=>window.scrollTo(0,0));
    await page.screenshot({path:'test-results/growth-ui-'+width+'.png',fullPage:true});
  }
});
