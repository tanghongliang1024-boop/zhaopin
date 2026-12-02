import {test,expect} from '@playwright/test';
import {build} from 'esbuild';
import {resolve} from 'node:path';
import {readFile} from 'node:fs/promises';

let bundle='',styles='';
test.beforeAll(async()=>{
  const built=await build({entryPoints:[resolve('tests/e2e/fixtures/v2-ui.ts')],bundle:true,write:false,format:'iife',platform:'browser'});
  bundle=built.outputFiles[0]!.text;
  styles=(await Promise.all(['dist/style.css','dist/site-shell.css','src/modules/learning/web/growth.css'].map(path=>readFile(path,'utf8')))).join('\n');
});
test.beforeEach(async({page})=>{
  await page.route('http://127.0.0.1:8880/**',route=>route.fulfill({contentType:'text/html',body:'<main id="growthApp" class="shell"></main>'}));
  await page.goto('/#growth');await page.addStyleTag({content:styles});await page.addScriptTag({content:bundle});
  await expect(page.getByRole('heading',{name:'成长规划',exact:true})).toBeVisible();
});

test('V2 saves require authentication and explicit consent; drafts remain only in memory',async({page})=>{
  await page.getByRole('link',{name:'我的档案',exact:true}).click();
  await page.getByLabel('实际专业').fill('仅在本页的专业');
  await page.getByRole('button',{name:'保存档案',exact:true}).click();
  await expect(page.getByRole('status')).toContainText('登录');
  expect(await page.evaluate(()=>(window as any).v2Fixture.commands())).toHaveLength(0);
  await page.evaluate(()=>(window as any).v2Fixture.signIn('a'));
  await expect(page.getByLabel('实际专业')).toHaveValue('');
  await page.getByRole('button',{name:'保存档案',exact:true}).click();
  await expect(page.getByRole('status')).toContainText('勾选');
  expect(await page.evaluate(()=>(window as any).v2Fixture.commands())).toHaveLength(0);
});

test('V2 reads only on growth entry and discards a delayed response after account switching',async({page})=>{
  await page.evaluate(()=>{location.hash='#admissions';});
  await page.evaluate(()=>(window as any).v2Fixture.signIn('a'));
  expect(await page.evaluate(()=>(window as any).v2Fixture.reads())).toBe(0);
  await page.evaluate(()=>{(window as any).v2Fixture.holdNextRead();location.hash='#growth/profile';});
  await expect.poll(()=>page.evaluate(()=>(window as any).v2Fixture.reads())).toBe(1);
  await page.evaluate(()=>(window as any).v2Fixture.signIn('b'));
  await expect(page.getByLabel('实际专业')).toHaveValue('');
  await page.evaluate(()=>(window as any).v2Fixture.resolveHeldRead('旧账号不应展示'));
  await expect(page.getByLabel('实际专业')).toHaveValue('');
  await expect(page.getByText('旧账号不应展示')).toHaveCount(0);
});

test('V2 conflicts preserve the unsaved form and require explicit cloud reload',async({page})=>{
  await page.evaluate(()=>(window as any).v2Fixture.signIn('a'));
  await page.getByRole('link',{name:'我的档案',exact:true}).click();
  await page.getByLabel('实际专业').fill('未保存的专业修改');
  await page.getByLabel('我了解上述用途与存储位置，同意保存本次成长资料',{exact:true}).check();
  await page.evaluate(()=>(window as any).v2Fixture.failNext('conflict'));
  await page.getByRole('button',{name:'保存档案',exact:true}).click();
  await expect(page.getByRole('alert')).toContainText('冲突');
  await expect(page.getByLabel('实际专业')).toHaveValue('未保存的专业修改');
  await expect(page.getByRole('button',{name:'重新读取云端档案',exact:true})).toBeVisible();
});

test('V2 feedback remains local until explicit submission and excludes profile data',async({page})=>{
  await page.evaluate(()=>(window as any).v2Fixture.signIn('a'));
  await page.getByRole('link',{name:'我的档案',exact:true}).click();
  await page.getByLabel('实际专业').fill('不得自动进入反馈');
  await page.getByRole('link',{name:'使用反馈',exact:true}).click();
  await page.getByLabel('问题描述').fill('合成测试：请改进任务说明');
  expect(await page.evaluate(()=>(window as any).v2Fixture.commands())).toHaveLength(0);
  await expect(page.getByLabel('反馈预览')).not.toHaveValue(/不得自动进入反馈|a@example.test/);
  await page.getByRole('button',{name:'提交反馈',exact:true}).click();
  await expect(page.getByRole('status')).toContainText('确认');
  expect(await page.evaluate(()=>(window as any).v2Fixture.commands())).toHaveLength(0);
});

test('V1 growth upgrade is explicit and does not happen on read',async({page})=>{
  await page.evaluate(()=>{const f=(window as any).v2Fixture;f.legacy();f.signIn('a');});
  await expect(page.getByRole('heading',{name:'升级成长档案',exact:true})).toBeVisible();
  await expect(page.getByText('V1 合成成长专业',{exact:false})).toBeVisible();
  expect(await page.evaluate(()=>(window as any).v2Fixture.commands())).toHaveLength(0);
  await page.getByLabel('我了解上述用途与存储位置，同意保存本次成长资料',{exact:true}).check();
  await page.getByLabel('我确认仅升级已有成长资料，保留原历史记录').check();
  await page.getByRole('button',{name:'升级成长档案',exact:true}).click();
  await expect(page.getByRole('status')).toContainText('已保存');
  const commands=await page.evaluate(()=>(window as any).v2Fixture.commands());
  expect(commands).toHaveLength(1);expect(commands[0].command.type).toBe('upgrade');
});

test('semester suggestions become persistent only after confirmation and progress does not certify ability',async({page})=>{
  await page.evaluate(()=>(window as any).v2Fixture.signIn('a'));
  await page.getByRole('link',{name:'成长任务',exact:true}).click();
  await page.getByLabel('学期标识').fill('2026-fall');await page.getByLabel('计划名称').fill('2026 秋季学习');
  await page.getByLabel('我了解上述用途与存储位置，同意保存本次成长资料',{exact:true}).check();
  await page.getByRole('button',{name:'创建学期计划',exact:true}).click();
  await expect(page.getByText('已确认任务：0 项',{exact:true})).toBeVisible();
  const confirm=page.getByRole('button',{name:'确认加入计划',exact:true}).first();await confirm.click();
  await expect(page.getByText('已确认任务：1 项',{exact:true})).toBeVisible();
  const task=page.locator('.gr-v2-task').first();
  await task.getByLabel(/任务状态$/).selectOption('done');await task.getByLabel(/任务备注$/).fill('已完成合成练习，仍待核实材料');
  await task.getByRole('button',{name:'保存任务',exact:true}).click();
  const record=await page.evaluate(()=>(window as any).v2Fixture.record());expect(record.tasks[0].status).toBe('done');expect(record.tasks[0].note).toContain('合成练习');
  expect(record.assessment.items.every((i:any)=>i.state==='unknown')).toBe(true);
  await page.getByRole('link',{name:'能力诊断',exact:true}).click();await expect(page.getByText('待确认',{exact:true}).first()).toBeVisible();
});

test('multiple evidence records retain distinct contributions and multiple requirement links',async({page})=>{
  await page.evaluate(()=>(window as any).v2Fixture.signIn('a'));
  await page.getByRole('link',{name:'能力证据',exact:true}).click();
  for(const title of ['合成成果甲','合成成果乙']){
    await page.getByLabel('成果标题',{exact:true}).fill(title);await page.getByLabel('成果说明',{exact:true}).fill('课程中的合成程序');
    await page.getByLabel('个人承担部分',{exact:true}).fill('负责边界处理');await page.getByLabel('验证方法',{exact:true}).fill('使用公开样例核对');
    await page.getByLabel('关联能力 · 软件开发 · 编程与调试基础',{exact:true}).check();
    await page.getByLabel('关联能力 · 软件开发 · 代码版本与修改记录',{exact:true}).check();
    await page.getByLabel('我了解上述用途与存储位置，同意保存本次成长资料',{exact:true}).check();
    await page.getByRole('button',{name:'保存成果',exact:true}).click();
  }
  await expect(page.locator('.gr-v2-evidence')).toHaveCount(2);
  const items=await page.evaluate(()=>(window as any).v2Fixture.record().evidence);expect(items.map((e:any)=>e.title)).toEqual(['合成成果甲','合成成果乙']);expect(items.every((e:any)=>e.links.length===2&&e.verified===false)).toBe(true);
  await expect(page.getByText(/不等于第三方认证/).first()).toBeVisible();
});

test('history loads a fixed-anchor page and reads immutable detail on demand',async({page})=>{
  await page.evaluate(()=>{const f=(window as any).v2Fixture;f.signIn('a');f.seedHistory();});
  await page.getByRole('link',{name:'历史快照',exact:true}).click();
  await expect(page.locator('.gr-v2-history-item')).toHaveCount(20);
  await page.getByRole('button',{name:'加载更多历史',exact:true}).click();await expect(page.locator('.gr-v2-history-item')).toHaveCount(21);
  const queries=await page.evaluate(()=>(window as any).v2Fixture.historyRequests());expect(queries[0]).toEqual({anchorRevision:null,beforeRevision:null,limit:20});expect(queries[1]).toEqual({anchorRevision:21,beforeRevision:2,limit:20});
  await page.locator('.gr-v2-history-item').first().getByRole('button',{name:'查看快照',exact:true}).click();await expect(page.getByText('历史专业 21',{exact:false})).toBeVisible();
});

test('feedback enforces the API route and 2000-character boundary before sending and reuses failed command identity',async({page})=>{
  await page.evaluate(()=>(window as any).v2Fixture.signIn('a'));
  await page.getByRole('link',{name:'使用反馈',exact:true}).click();
  await page.getByLabel('问题描述').fill('文'.repeat(2001));
  await page.getByLabel('我确认预览内容并同意提交反馈').check();
  await page.getByLabel('我了解上述用途与存储位置，同意保存本次成长资料',{exact:true}).check();
  await page.getByRole('button',{name:'提交反馈',exact:true}).click();
  await expect(page.getByRole('status')).toContainText('2000');
  expect(await page.evaluate(()=>(window as any).v2Fixture.commands())).toHaveLength(0);
  await page.getByLabel('问题描述').fill('文'.repeat(2000));await page.getByLabel('我确认预览内容并同意提交反馈').check();
  await page.evaluate(()=>(window as any).v2Fixture.failNext('network'));
  await page.getByRole('button',{name:'提交反馈',exact:true}).click();await expect(page.getByRole('alert')).toContainText('请求未完成');
  await page.getByRole('button',{name:'提交反馈',exact:true}).click();await expect(page.getByRole('status')).toContainText('反馈已接收');
  const commands=await page.evaluate(()=>(window as any).v2Fixture.commands());expect(commands).toHaveLength(2);expect(commands[0].commandId).toBe(commands[1].commandId);expect(commands[1].command.feedback.publicRoute).toBe('#growth');
  expect(await page.evaluate(()=>(window as any).v2Fixture.record().feedback.length)).toBe(1);
});

test('V1 users can read and delete old growth history without consenting to upgrade',async({page})=>{
  await page.evaluate(()=>{const f=(window as any).v2Fixture;f.legacy();f.signIn('a');f.seedHistory();});
  await page.getByRole('link',{name:'历史快照',exact:true}).click();await expect(page.locator('.gr-v2-history-item')).toHaveCount(20);
  expect(await page.evaluate(()=>(window as any).v2Fixture.commands())).toHaveLength(0);
  await page.getByLabel('我确认删除成长档案及全部历史、计划、成果和反馈').check();
  await page.getByRole('button',{name:'删除全部成长资料',exact:true}).click();await expect(page.getByText('暂无历史快照',{exact:true})).toBeVisible();
  const commands=await page.evaluate(()=>(window as any).v2Fixture.commands());expect(commands).toHaveLength(1);expect(commands[0].command.type).toBe('delete');expect(commands[0].privacyConsent).toBe(false);
});
