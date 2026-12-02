import { test,expect } from '@playwright/test';
import { build } from 'esbuild';
import { resolve } from 'node:path';
let bundle='';
test.beforeAll(async()=>{bundle=(await build({entryPoints:[resolve('tests/e2e/fixtures/v2-independent-review.ts')],bundle:true,write:false,format:'iife',platform:'browser'})).outputFiles[0]!.text;});
test.beforeEach(async({page})=>{await page.route('http://127.0.0.1:8880/**',route=>route.fulfill({contentType:'text/html',body:'<main id="growthApp"></main>'}));await page.goto('/#growth');await page.addScriptTag({content:bundle});await expect(page.getByRole('status')).toContainText('已读取');});
test('independent FR-06/07 review displays the real nested V2 snapshot payload',async({page})=>{
  await page.getByRole('link',{name:'历史快照',exact:true}).click();await page.getByRole('button',{name:'查看快照',exact:true}).click();
  await expect(page.getByText('真实封装内的历史专业',{exact:false})).toBeVisible();
  await expect(page.getByText('当时的学习材料',{exact:true})).toBeVisible();
  await expect(page.getByText('个人承担：当时个人承担部分',{exact:true})).toBeVisible();
});
test('independent task review shows an ongoing task before five completed high-priority records',async({page})=>{
  await page.getByRole('link',{name:'成长任务',exact:true}).click();
  await expect(page.getByRole('heading',{name:'真正进行中的任务',exact:true})).toBeVisible();
  await expect(page.locator('.gr-v2-task')).toHaveCount(5);
  await page.getByRole('button',{name:/查看其余/}).click();await expect(page.locator('.gr-v2-task')).toHaveCount(6);
});
test('independent replay review cannot silently rebase a dirty profile onto unseen remote changes',async({page})=>{
  await page.evaluate(()=>(window as any).reviewFixture.enableRetryRace());
  await page.getByRole('link',{name:'我的档案',exact:true}).click();await page.getByLabel('实际专业').fill('本页尚未保存的专业');
  await page.getByLabel('我了解上述用途与存储位置，同意保存本次成长资料').check();
  await page.getByRole('link',{name:'使用反馈',exact:true}).click();await page.getByLabel('问题描述').fill('检查幂等响应丢失');await page.getByLabel('我确认预览内容并同意提交反馈').check();
  await page.getByRole('button',{name:'提交反馈',exact:true}).click();await expect(page.getByRole('alert')).toContainText('请求未完成');
  await page.getByRole('button',{name:'提交反馈',exact:true}).click();await expect(page.getByRole('alert')).toContainText('原操作已经保存');
  const commands=await page.evaluate(()=>(window as any).reviewFixture.commands());expect(commands[1].commandId).toBe(commands[0].commandId);
  await page.getByRole('link',{name:'我的档案',exact:true}).click();await expect(page.getByLabel('实际专业')).toHaveValue('本页尚未保存的专业');
  await page.getByRole('button',{name:'保存档案',exact:true}).click();
  await expect(page.getByRole('alert')).toContainText('冲突');
  const last=await page.evaluate(()=>(window as any).reviewFixture.commands().at(-1));expect(last.expectedRevision).toBe(7);
  expect(await page.evaluate(()=>(window as any).reviewFixture.serverMajor())).toBe('其他会话更新的专业');
});
test('independent history review can load again after a full reload invalidates an in-flight page',async({page})=>{
  await page.evaluate(()=>(window as any).reviewFixture.holdHistory());
  await page.getByRole('link',{name:'历史快照',exact:true}).click();await expect(page.getByText('正在读取历史…',{exact:true})).toBeVisible();
  await page.getByRole('link',{name:'我的档案',exact:true}).click();
  await page.getByLabel('预计毕业日期').fill('2025-06-01');
  await page.getByLabel('我了解上述用途与存储位置，同意保存本次成长资料').check();
  await page.getByRole('button',{name:'保存档案',exact:true}).click();await expect(page.getByRole('alert')).toBeVisible();
  await page.getByLabel('我已核对未保存修改，同意重新读取云端档案').check();await page.getByRole('button',{name:'重新读取云端档案',exact:true}).click();
  await expect(page.getByRole('status')).toContainText('已读取成长档案');
  await page.evaluate(()=>(window as any).reviewFixture.releaseHistory());
  await page.getByRole('link',{name:'历史快照',exact:true}).click();
  await expect(page.getByRole('button',{name:'查看快照',exact:true})).toBeVisible();
  expect(await page.evaluate(()=>(window as any).reviewFixture.historyCalls())).toBe(2);
});
