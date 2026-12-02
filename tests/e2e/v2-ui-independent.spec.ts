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
