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
  await page.locator('.gr-v2-history-item').first().getByRole('button',{name:'查看快照',exact:true}).click();await expect(page.getByText('历史专业 21',{exact:false})).toBeVisible();
  expect(await page.evaluate(()=>(window as any).v2Fixture.commands())).toHaveLength(0);
  await page.getByLabel('我确认删除成长档案及全部历史、计划、成果和反馈').check();
  await page.getByRole('button',{name:'删除全部成长资料',exact:true}).click();await expect(page.getByText('暂无历史快照',{exact:true})).toBeVisible();
  const commands=await page.evaluate(()=>(window as any).v2Fixture.commands());expect(commands).toHaveLength(1);expect(commands[0].command.type).toBe('delete');expect(commands[0].privacyConsent).toBe(false);
});

test('carry preserves the original task and archived plans expose only readonly task history',async({page})=>{
  page.on('dialog',dialog=>dialog.accept());await page.evaluate(()=>(window as any).v2Fixture.signIn('a'));
  await page.getByRole('link',{name:'成长任务',exact:true}).click();await page.getByLabel('我了解上述用途与存储位置，同意保存本次成长资料',{exact:true}).check();
  for(const [key,title]of [['2026-fall','秋季计划'],['2027-spring','春季计划']]){await page.getByLabel('学期标识').fill(key!);await page.getByLabel('计划名称').fill(title!);await page.getByRole('button',{name:'创建学期计划',exact:true}).click();}
  const plans=await page.evaluate(()=>(window as any).v2Fixture.record().plans);
  await page.getByLabel('查看学期计划').selectOption(plans[0].id);await page.getByRole('button',{name:'确认加入计划',exact:true}).first().click();
  const task=page.locator('.gr-v2-task').first();await task.getByLabel(/任务备注$/).fill('顺延前需要保留的备注');
  const commandCount=await page.evaluate(()=>(window as any).v2Fixture.commands().length);await page.getByRole('button',{name:'顺延任务',exact:true}).click();
  await expect(page.getByRole('status')).toContainText('先保存');expect(await page.evaluate(()=>(window as any).v2Fixture.commands().length)).toBe(commandCount);
  await task.getByRole('button',{name:'保存任务',exact:true}).click();const before=await page.evaluate(()=>(window as any).v2Fixture.record().tasks[0]);await page.getByRole('button',{name:'顺延任务',exact:true}).click();
  const tasks=await page.evaluate(()=>(window as any).v2Fixture.record().tasks);expect(tasks).toHaveLength(2);expect(tasks[0].id).toBe(before.id);expect(tasks[0].status).toBe('deferred');expect(tasks[1].carriedFromTaskId).toBe(before.id);expect(tasks[1].planId).toBe(plans[1].id);
  await task.getByLabel(/任务备注$/).fill('归档前还要保存的备注');await page.getByRole('button',{name:'归档当前计划',exact:true}).click();await expect(page.getByRole('status')).toContainText('先保存');
  await task.getByRole('button',{name:'保存任务',exact:true}).click();await page.getByRole('button',{name:'归档当前计划',exact:true}).click();await expect(page.getByText('此计划已归档，仅供回看。',{exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'保存任务',exact:true})).toHaveCount(0);
  await page.getByLabel('查看学期计划').selectOption(plans[1].id);await expect(page.locator('.gr-v2-task')).toHaveCount(1);
});

test('new template preview does not silently change the adopted release or confirmed task identity',async({page})=>{
  await page.evaluate(()=>(window as any).v2Fixture.signIn('a'));await page.getByRole('link',{name:'我的档案',exact:true}).click();
  await page.getByLabel('实际入学日期').fill('2026-09-01');await page.getByLabel('预计毕业日期').fill('2029-06-30');await page.getByLabel('成长阶段').selectOption('project');
  await page.getByLabel('我了解上述用途与存储位置，同意保存本次成长资料',{exact:true}).check();await page.getByRole('button',{name:'保存档案',exact:true}).click();
  const adopted=await page.evaluate(()=>(window as any).v2Fixture.record().catalog.version);expect(adopted).toBe('growth-2026-12-v2.0');
  await page.getByRole('link',{name:'成长任务',exact:true}).click();await page.getByLabel('学期标识').fill('2026-fall');await page.getByLabel('计划名称').fill('复评前已确认的计划');await page.getByRole('button',{name:'创建学期计划',exact:true}).click();await page.getByRole('button',{name:'确认加入计划',exact:true}).first().click();
  const taskBefore=await page.evaluate(()=>(window as any).v2Fixture.record().tasks[0]);
  await page.getByRole('link',{name:'能力诊断',exact:true}).click();await page.getByRole('button',{name:'预览新版诊断',exact:true}).click();
  await expect(page.getByRole('status')).toContainText('采用版本尚未改变');expect(await page.evaluate(()=>(window as any).v2Fixture.record().catalog.version)).toBe(adopted);
  await page.getByRole('button',{name:'采用新版并复评',exact:true}).click();expect(await page.evaluate(()=>(window as any).v2Fixture.record().catalog.version)).toBe('growth-2026-12-v2.1');
  expect(await page.evaluate(()=>(window as any).v2Fixture.record().tasks[0])).toEqual(taskBefore);
  await page.getByRole('link',{name:'阶段路径',exact:true}).click();for(const label of ['基础学习','项目实践 · 当前选择','实习准备','求职准备'])await expect(page.getByRole('heading',{name:label,exact:true})).toBeVisible();
});

test('deleting during a pending history read prevents stale history resurrection and allows fresh empty history',async({page})=>{
  await page.evaluate(()=>{const f=(window as any).v2Fixture;f.signIn('a');f.seedHistory();f.holdNextHistory();});
  await page.getByRole('link',{name:'历史快照',exact:true}).click();await expect(page.getByText('正在读取历史…',{exact:true})).toBeVisible();
  await page.getByLabel('我确认删除成长档案及全部历史、计划、成果和反馈').check();await page.getByRole('button',{name:'删除全部成长资料',exact:true}).click();
  await page.evaluate(()=>(window as any).v2Fixture.resolveHeldHistory());await expect(page.getByText('暂无历史快照',{exact:true})).toBeVisible();await expect(page.locator('.gr-v2-history-item')).toHaveCount(0);
});

test('switching accounts drops a delayed save result and clears the prior explicit consent',async({page})=>{
  await page.evaluate(()=>(window as any).v2Fixture.signIn('a'));await page.getByRole('link',{name:'我的档案',exact:true}).click();await page.getByLabel('实际专业').fill('迟到保存的账号 A 专业');
  await page.getByLabel('我了解上述用途与存储位置，同意保存本次成长资料',{exact:true}).check();await page.evaluate(()=>(window as any).v2Fixture.holdNextMutation());await page.getByRole('button',{name:'保存档案',exact:true}).click();
  await page.evaluate(()=>(window as any).v2Fixture.signIn('b'));await expect(page.getByLabel('实际专业')).toHaveValue('');await page.evaluate(()=>(window as any).v2Fixture.resolveHeldMutation());
  await expect(page.getByLabel('实际专业')).toHaveValue('');await expect(page.getByLabel('我了解上述用途与存储位置，同意保存本次成长资料',{exact:true})).not.toBeChecked();
});

test('refreshing feedback cannot advance the base revision of an unsaved profile',async({page})=>{
  await page.evaluate(()=>(window as any).v2Fixture.signIn('a'));await page.getByRole('link',{name:'我的档案',exact:true}).click();await page.getByLabel('实际专业').fill('本页尚未保存的专业');
  await page.getByLabel('我了解上述用途与存储位置，同意保存本次成长资料',{exact:true}).check();await page.evaluate(()=>(window as any).v2Fixture.remoteProfileChange('另一个标签页保存的专业'));
  await page.getByRole('link',{name:'使用反馈',exact:true}).click();await page.getByRole('button',{name:'刷新反馈状态',exact:true}).click();
  await page.getByRole('link',{name:'我的档案',exact:true}).click();await expect(page.getByLabel('实际专业')).toHaveValue('本页尚未保存的专业');await page.getByRole('button',{name:'保存档案',exact:true}).click();
  await expect(page.getByRole('alert')).toContainText('冲突');expect(await page.evaluate(()=>(window as any).v2Fixture.record().profile.major)).toBe('另一个标签页保存的专业');
});

test('a failed evidence save requires confirmation before reloading away the unsaved evidence draft',async({page})=>{
  await page.evaluate(()=>(window as any).v2Fixture.signIn('a'));await page.getByRole('link',{name:'能力证据',exact:true}).click();await page.getByLabel('成果标题',{exact:true}).fill('暂未保存的成果');
  await page.getByLabel('关联能力 · 软件开发 · 编程与调试基础',{exact:true}).check();await page.getByLabel('我了解上述用途与存储位置，同意保存本次成长资料',{exact:true}).check();await page.evaluate(()=>(window as any).v2Fixture.failNext('network'));
  await page.getByRole('button',{name:'保存成果',exact:true}).click();await expect(page.getByRole('alert')).toBeVisible();await page.getByRole('button',{name:'重新读取云端档案',exact:true}).click();
  await expect(page.getByLabel('成果标题',{exact:true})).toHaveValue('暂未保存的成果');await expect(page.getByRole('status')).toContainText('先确认');
});

test('keyboard reaches the profile, explicit save and local feedback with visible focus',async({page})=>{
  async function tabTo(locator:ReturnType<typeof page.getByLabel>){for(let count=0;count<80;count++){if(await locator.evaluate(node=>node===document.activeElement))break;await page.keyboard.press('Tab');}await expect(locator).toBeFocused();expect(await locator.evaluate(node=>{const css=getComputedStyle(node);return node.matches(':focus-visible')&&css.outlineStyle!=='none'&&parseFloat(css.outlineWidth)>=2;})).toBe(true);}
  await tabTo(page.getByRole('link',{name:'我的档案',exact:true}));await page.keyboard.press('Enter');await tabTo(page.getByLabel('当前阶段'));
  await page.keyboard.press('Tab');await expect(page.getByLabel('当前学历层次')).toBeFocused();await page.keyboard.press('Shift+Tab');await expect(page.getByLabel('当前阶段')).toBeFocused();
  await tabTo(page.getByLabel('实际专业'));await page.keyboard.type('键盘合成专业');await tabTo(page.getByRole('button',{name:'保存档案',exact:true}));await page.keyboard.press('Enter');await expect(page.getByRole('status')).toContainText('登录');
  await tabTo(page.getByRole('link',{name:'使用反馈',exact:true}));await page.keyboard.press('Enter');await tabTo(page.getByLabel('问题描述'));await page.keyboard.type('键盘合成反馈');await page.keyboard.press('Tab');await expect(page.getByLabel('反馈预览')).toBeFocused();
  await tabTo(page.getByRole('button',{name:'复制反馈',exact:true}));await page.keyboard.press('Tab');await expect(page.getByRole('button',{name:'下载反馈 JSON',exact:true})).toBeFocused();await page.keyboard.press('Shift+Tab');await expect(page.getByRole('button',{name:'复制反馈',exact:true})).toBeFocused();
});

test('untrusted evidence titles stay text and responsive pages do not overflow at 320, 390 and 1280',async({page})=>{
  await page.evaluate(()=>(window as any).v2Fixture.signIn('a'));await page.getByRole('link',{name:'能力证据',exact:true}).click();
  const title='<img src=x onerror=window.v2Xss=true>'+'X'.repeat(60);
  await page.getByLabel('成果标题',{exact:true}).fill(title);await page.getByLabel('关联能力 · 软件开发 · 编程与调试基础',{exact:true}).check();await page.getByLabel('我了解上述用途与存储位置，同意保存本次成长资料',{exact:true}).check();await page.getByRole('button',{name:'保存成果',exact:true}).click();
  await expect(page.locator('.gr-v2-evidence h3')).toHaveText(title);await expect(page.locator('#growthApp img')).toHaveCount(0);expect(await page.evaluate(()=>(window as any).v2Xss)).toBeUndefined();
  for(const width of [320,390,1280]){await page.setViewportSize({width,height:900});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:'test-results/v2-ui-'+width+'.png',fullPage:false});}
});

test('the first five tasks prioritize in-progress work over completed high-priority records without dropping the rest',async({page})=>{
  await page.evaluate(()=>{const f=(window as any).v2Fixture;f.signIn('a');f.priorityTasks();});await page.getByRole('link',{name:'成长任务',exact:true}).click();
  await expect(page.locator('.gr-v2-task')).toHaveCount(5);await expect(page.locator('.gr-v2-task').first().getByRole('heading',{name:'正在执行的合成任务',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'查看其余 1 项任务',exact:true}).click();await expect(page.locator('.gr-v2-task')).toHaveCount(6);
});
