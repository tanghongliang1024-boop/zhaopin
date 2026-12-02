import {test,expect,type Page,type APIRequestContext,type Locator} from '@playwright/test';
import {Client} from 'pg';
import {randomUUID} from 'node:crypto';
// @ts-expect-error Actual local PostgREST fixture, synthetic JWT issuer; Auth is tested separately.
import {tokenFor} from '../../scripts/test/api-server.mjs';
import type {GrowthWorkspaceV2,GrowthCommandV2} from '../../src/contracts/growth-v2';
const A='00000000-0000-4000-8000-000000000001',consent='我了解上述用途与存储位置，同意保存本次成长资料';
async function rpc(request:APIRequestContext,name:string,data:Record<string,unknown>={}){
  const response=await request.post('/rest/v1/rpc/'+name,{headers:{Authorization:'Bearer '+tokenFor(A)},data});
  expect(response.ok(),name+': '+await response.text()).toBe(true);return response.json();
}
const read=(request:APIRequestContext):Promise<GrowthWorkspaceV2>=>rpc(request,'read_growth_v2');
async function command(request:APIRequestContext,w:GrowthWorkspaceV2,cmd:GrowthCommandV2):Promise<GrowthWorkspaceV2>{return (await rpc(request,'mutate_growth_v2',{p_command:cmd,p_expected_revision:w.revision,p_command_id:randomUUID(),p_privacy_consent:true})).workspace;}
async function authenticate(page:Page){await page.addInitScript(value=>localStorage.setItem('gaojiu-account-v1',JSON.stringify(value)),{access_token:tokenFor(A),refresh_token:'fixture',expires_at:Math.floor(Date.now()/1000)+3600,expires_in:3600,token_type:'bearer',user:{id:A,email:'a@example.test',role:'authenticated',aud:'authenticated'}});}
async function ready(page:Page){const ui=page.locator('#growthApp');await expect(ui).toHaveAttribute('aria-busy','false');await expect(ui.getByRole('status')).toHaveText(/已读取|升级说明|已保存|已删除|还没有/);await expect(ui.getByRole('alert')).toHaveCount(0);}
async function saved(ui:Locator){await expect(ui.getByRole('status')).toContainText('已保存');await expect(ui).toHaveAttribute('aria-busy','false');await expect(ui.getByRole('alert')).toHaveCount(0);}
async function createFromUI(page:Page,all=false){
  await authenticate(page);await page.goto('/#growth/profile');await ready(page);const ui=page.locator('#growthApp');
  await ui.getByLabel('实际专业',{exact:true}).fill('系统测试合成专业');await ui.getByLabel('实际入学日期').fill('2025-09-01');await ui.getByLabel('预计毕业日期').fill('2028-06-30');
  for(let n=0;n<(all?3:1);n++){await ui.getByRole('button',{name:'添加职业目标',exact:true}).click();await ui.getByRole('button',{name:'全选该目标的试点地区',exact:true}).last().click();}
  if(all)await expect(ui.getByRole('group',{name:'选择就业地区',exact:true}).getByRole('checkbox')).toHaveCount(126);
  await ui.getByLabel(consent,{exact:true}).check();await ui.getByLabel('我确认仅升级已有成长资料，保留原历史记录').check();await ui.getByRole('button',{name:'升级成长档案',exact:true}).click();await saved(ui);return ui;
}
test.beforeEach(async()=>{
  const client=new Client({host:'127.0.0.1',port:55436,user:'postgres',password:'synthetic-local-test-only',database:'postgres'});await client.connect();
  try{await client.query('truncate growth_private.versions,growth_private.profiles cascade');}finally{await client.end();}
});
test('actual page/API preserve goals, multiple evidence, confirmed tasks, history and complete deletion',async({page,request})=>{
  test.setTimeout(90000);const external:string[]=[];
  await page.route(/^https?:\/\//,async route=>{const url=new URL(route.request().url());if(!['127.0.0.1','localhost'].includes(url.hostname)){external.push(url.origin+url.pathname);await route.abort();}else await route.continue();});
  const ui=await createFromUI(page,true);let w=await read(request);expect(w.profile?.goals.every(g=>g.regionCodes.length===42)).toBe(true);expect(w.profile?.expectedGraduationDate).toBe('2028-06-30');expect(w.tasks).toEqual([]);
  await ui.getByRole('link',{name:'能力证据',exact:true}).click();
  for(const title of ['合成成果一','合成成果二']){
    await ui.getByLabel('成果标题',{exact:true}).fill(title);await ui.getByLabel('成果说明',{exact:true}).fill('合成课程项目');await ui.getByLabel('个人承担部分').fill('完成输入校验');await ui.getByLabel('验证方法').fill('检查正常与边界输入');await ui.getByLabel('关联能力 · 软件开发 · 编程与调试基础',{exact:true}).check();await ui.getByRole('button',{name:'保存成果',exact:true}).click();await saved(ui);
  }
  w=await read(request);expect(w.evidence).toHaveLength(2);expect(w.assessment?.items.find(i=>i.requirementId==='dev-code')?.state).toBe('unknown');
  await ui.getByRole('link',{name:'能力诊断',exact:true}).click();await ui.getByLabel('软件开发 · 编程与调试基础 · 本人自报').selectOption('has');await ui.getByRole('button',{name:'保存档案',exact:true}).click();await saved(ui);w=await read(request);expect(w.assessment?.items.find(i=>i.requirementId==='dev-code')).toMatchObject({state:'met',verified:false});
  await ui.getByRole('link',{name:'成长任务',exact:true}).click();await ui.getByLabel('学期标识').fill('2026-fall');await ui.getByLabel('计划名称').fill('合成秋季计划');await ui.getByRole('button',{name:'创建学期计划',exact:true}).click();await saved(ui);await ui.getByRole('button',{name:'确认加入计划',exact:true}).first().click();await saved(ui);
  const before=await read(request);expect(before.tasks).toHaveLength(1);const task=ui.locator('.gr-v2-task').first();await task.getByRole('combobox').first().selectOption('done');await task.getByRole('textbox').first().fill('完成合成练习，能力另行核对');await task.getByRole('button',{name:'保存任务',exact:true}).click();await saved(ui);w=await read(request);expect(w.tasks[0]?.status).toBe('done');expect(w.assessment?.items).toEqual(before.assessment?.items);
  await page.reload();await ready(page);await expect(ui.locator('.gr-v2-task').getByRole('textbox').first()).toHaveValue('完成合成练习，能力另行核对');await ui.getByRole('link',{name:'历史快照',exact:true}).click();await expect(ui.locator('.gr-v2-history-item').first()).toBeVisible();await ui.getByRole('button',{name:'查看快照',exact:true}).first().click();await expect(ui).toContainText('历史只读');
  await ui.getByLabel('我确认删除成长档案及全部历史、计划、成果和反馈').check();await ui.getByRole('button',{name:'删除全部成长资料',exact:true}).click();await expect(ui.getByRole('status')).toContainText('已删除');w=await read(request);expect(w.deleted).toBe(true);for(const key of ['tasks','plans','evidence','feedback'] as const)expect(w[key]).toEqual([]);expect((await rpc(request,'list_growth_history_v2',{p_anchor_revision:null,p_before_revision:null,p_limit:20})).items).toEqual([]);expect(external).toEqual([]);
});
test('real concurrent revision conflicts preserve drafts; submitted feedback has an actual private receipt',async({page,request})=>{
  const ui=await createFromUI(page);let w=await read(request);await ui.getByLabel('实际专业').fill('尚未保存的本地内容');w=await command(request,w,{type:'profile.save',profile:{...w.profile!,major:'另一标签已保存'}});await ui.getByRole('button',{name:'保存档案',exact:true}).click();await expect(ui.getByRole('alert')).toContainText('冲突');await expect(ui.getByLabel('实际专业')).toHaveValue('尚未保存的本地内容');
  await ui.getByLabel('我已核对未保存修改，同意重新读取云端档案').check();await ui.getByRole('button',{name:'重新读取云端档案',exact:true}).click();await ready(page);await expect(ui.getByLabel('实际专业')).toHaveValue('另一标签已保存');await ui.getByRole('link',{name:'使用反馈',exact:true}).click();await ui.getByLabel('问题描述').fill('合成反馈：计划说明需要更清楚');await expect(ui.getByLabel('反馈预览')).not.toHaveValue(/另一标签|a@example|access_token|evidence/);
  await ui.getByLabel(consent,{exact:true}).check();await ui.getByLabel('我确认预览内容并同意提交反馈').check();await ui.getByRole('button',{name:'提交反馈',exact:true}).click();await expect(ui.getByRole('status')).toContainText('反馈已接收');w=await read(request);expect(w.feedback).toHaveLength(1);expect(w.feedback[0]).toMatchObject({publicRoute:'#growth',status:'received'});await page.reload();await ready(page);await expect(ui).toContainText(w.feedback[0]!.id);
});
test('history pagination freezes its upper revision while other writes continue',async({page,request})=>{
  test.setTimeout(90000);const ui=await createFromUI(page);let w=await read(request);for(let n=0;n<24;n++)w=await command(request,w,{type:'profile.save',profile:{...w.profile!,major:'历史合成专业 '+n}});
  await page.reload();await ready(page);await ui.getByRole('link',{name:'历史快照',exact:true}).click();await expect(ui.locator('.gr-v2-history-item')).toHaveCount(20);const anchor=w.revision;w=await command(request,w,{type:'profile.save',profile:{...w.profile!,major:'分页开始之后'}});await ui.getByRole('button',{name:'加载更多历史',exact:true}).click();await expect(ui.locator('.gr-v2-history-item')).toHaveCount(25);await expect(ui.locator('.gr-v2-history-item').first().getByRole('heading')).toHaveText('版本 '+anchor);await ui.getByRole('button',{name:'查看快照',exact:true}).first().click();await expect(ui).toContainText('历史合成专业 23');await expect(ui).not.toContainText('分页开始之后');
});
test('V1 owners may read and delete old history without accepting an upgrade',async({page,request})=>{
  await rpc(request,'save_growth_profile',{p_profile:{stage:'university',education:'bachelor',major:'原成长资料',term:'原学期',goals:[{careerId:'software-development',regionCodes:['430100']}],travel:'unknown',shifts:'unknown',evidence:[],taskStates:{},taskNotes:{}},p_expected_revision:0,p_privacy_consent:true});
  await authenticate(page);await page.goto('/#growth/history');await ready(page);const ui=page.locator('#growthApp');await expect(ui.locator('.gr-v2-history-item')).toHaveCount(1);await ui.getByRole('button',{name:'查看快照',exact:true}).click();await expect(ui).toContainText('原成长资料');expect((await read(request)).schemaVersion).toBe(1);await ui.getByLabel('我确认删除成长档案及全部历史、计划、成果和反馈').check();await ui.getByRole('button',{name:'删除全部成长资料',exact:true}).click();await expect(ui.getByRole('status')).toContainText('已删除');expect((await read(request)).legacyProfile).toBeNull();
});
