import {expect,type Page,type APIRequestContext} from '@playwright/test';
import {test} from './fixtures/offline-board';
import {Client} from 'pg';
// @ts-expect-error Local PostgREST fixture uses synthetic JWTs; real Auth is tested separately.
import {tokenFor} from '../../scripts/test/api-server.mjs';

const B='00000000-0000-4000-8000-000000000002';
const headers=()=>({Authorization:'Bearer '+tokenFor(B)});
async function readResume(request:APIRequestContext){
  const response=await request.get('/rest/v1/gaojiu_resumes?select=body,keywords,revision&user_id=eq.'+B,{headers:headers()});
  expect(response.ok()).toBe(true);return response.json() as Promise<{body:string;keywords:string;revision:number}[]>;
}
async function readGrowth(request:APIRequestContext){
  const response=await request.post('/rest/v1/rpc/read_growth_v2',{headers:headers(),data:{}});
  expect(response.ok()).toBe(true);return response.json();
}
async function openResume(page:Page){
  await page.locator('[data-career-tool=resume]').click();
  const dialog=page.locator('#careerToolsDialog');await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('status').last()).toHaveText(/当前账号还没有简历存档|账号中已有存档/);return dialog;
}

test('FR-12 real legacy resume saves, reloads and survives growth navigation without importing it',async({page,request})=>{
  test.setTimeout(60000);
  // Only the isolated system database's second synthetic user is reset.
  const db=new Client({host:'127.0.0.1',port:55436,user:'postgres',password:'synthetic-local-test-only',database:'postgres'});
  await db.connect();try{await db.query('delete from public.gaojiu_resumes where user_id=$1',[B]);}finally{await db.end();}
  const growthBefore=await readGrowth(request);
  await page.addInitScript(value=>localStorage.setItem('gaojiu-account-v1',JSON.stringify(value)),{access_token:tokenFor(B),refresh_token:'fixture',expires_at:Math.floor(Date.now()/1000)+3600,expires_in:3600,token_type:'bearer',user:{id:B,email:'b@example.test',role:'authenticated',aud:'authenticated'}});
  await page.goto('/#positions');const dialog=await openResume(page);
  const body='合成课程简历：完成输入校验项目，记录边界输入、复现步骤与个人承担部分。';
  const keywords='输入校验、测试记录';
  await dialog.getByLabel('简历正文',{exact:true}).fill(body);await dialog.getByLabel('岗位关键词（选填）',{exact:true}).fill(keywords);
  await dialog.getByRole('button',{name:'保存到我的账号',exact:true}).click();await expect(dialog.getByRole('status').last()).toHaveText('已保存到当前账号。');
  expect(await readResume(request)).toEqual([{body,keywords,revision:1}]);

  await page.reload();await openResume(page);await expect(dialog.getByLabel('简历正文',{exact:true})).toHaveValue('');
  await dialog.getByRole('button',{name:'载入云端版本',exact:true}).click();await expect(dialog.getByLabel('简历正文',{exact:true})).toHaveValue(body);await expect(dialog.getByLabel('岗位关键词（选填）',{exact:true})).toHaveValue(keywords);
  const revised=body+' 新增一次独立验证记录。';await dialog.getByLabel('简历正文',{exact:true}).fill(revised);await dialog.getByRole('button',{name:'保存到我的账号',exact:true}).click();await expect(dialog.getByRole('status').last()).toHaveText('已保存到当前账号。');
  expect(await readResume(request)).toEqual([{body:revised,keywords,revision:2}]);

  await dialog.getByRole('button',{name:'关闭求职工具',exact:true}).click();await page.goto('/#growth');await expect(page.locator('#growthApp').getByRole('heading',{name:'成长规划',exact:true})).toBeVisible();
  await page.goto('/#positions');await page.reload();await openResume(page);await dialog.getByRole('button',{name:'载入云端版本',exact:true}).click();await expect(dialog.getByLabel('简历正文',{exact:true})).toHaveValue(revised);
  expect(await readResume(request)).toEqual([{body:revised,keywords,revision:2}]);expect(await readGrowth(request)).toEqual(growthBefore);
});
