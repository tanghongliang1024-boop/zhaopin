import {expect,type Page} from '@playwright/test';
import {test} from './fixtures/offline-board';
import {confirmAccount} from './fixtures/confirm-local-account';
import {storyService} from './fixtures/journey-story-service.mjs';

let service:Awaited<ReturnType<typeof storyService>>;
test.beforeAll(async()=>{service=await storyService();});
test.afterAll(async()=>{await service?.close();});
test.beforeEach(()=>{service.clock.at=null;});

async function privateState(page:Page){
  return page.evaluate(async()=> (window as any).GaojiuAccount.journeyV4({op:'read',domain:'career'}));
}
async function search(page:Page,career:string){
  await page.getByRole('button',{name:'求职与录用',exact:true}).click();
  await page.getByLabel('求职职业',{exact:true}).selectOption(career);
  await page.getByLabel('求职城市',{exact:true}).selectOption('430100');
  const year=page.getByLabel('毕业届别',{exact:true});await year.fill('2030');await year.press('Tab');
}
async function openJob(page:Page,title:string){
  const card=page.getByRole('region',{name:'查找岗位'}).locator('article').filter({has:page.getByRole('heading',{name:title,exact:true})});
  await card.getByRole('button',{name:'核对岗位及条款'}).click();
  return page.getByRole('region',{name:'所选岗位'});
}
test('A08: public electrical conditions, real off-site action and an immutable application version',async({page,context,request})=>{
  let revision=1,formSent=0;
  await service.install(page,()=>revision);
  // Simulate only the independent hiring organisation's page. No live employer receives an application.
  await context.route('https://employer.example.test/story-apprentice**',async route=>{
    const posted=route.request().method()==='POST';
    if(posted)formSent++;
    await route.fulfill({contentType:'text/html;charset=utf-8',body:posted?'<h1>模拟招聘方已接收报名</h1>':'<form method="post"><button>确认本次模拟报名</button></form>'});
  });
  await confirmAccount(request,page,'a08-qualifying-electric@example.test');
  await page.goto('/journey.html#jobs');await search(page,'electrical-automation');
  const station=await openJob(page,'2030 独立值守岗');
  await station.getByRole('combobox',{name:'报名须持有效作业证',exact:true}).selectOption('false');
  await station.getByRole('button',{name:'重新核对这些条件'}).click();
  await expect(station.getByRole('article').filter({has:page.getByRole('heading',{name:'报名须持有效作业证',exact:true})})).toContainText('明确缺口');
  await station.getByRole('combobox',{name:'报名须持有效作业证',exact:true}).selectOption('true');
  await station.getByRole('button',{name:'重新核对这些条件'}).click();
  await expect(station.getByRole('article').filter({has:page.getByRole('heading',{name:'独立值守须有单位授权',exact:true})})).toContainText('待核实');
  const entry=await openJob(page,'2030 带教运维助理');
  await entry.getByLabel('本人专业').fill('电气自动化技术');await entry.getByRole('combobox',{name:'入职前需补有效作业证',exact:true}).selectOption('false');
  await entry.getByRole('button',{name:'重新核对这些条件'}).click();
  await expect(entry.getByRole('article').filter({has:page.getByRole('heading',{name:'入职前需补有效作业证',exact:true})})).toContainText('入职前待补');
  const open=context.waitForEvent('page');await entry.getByRole('link',{name:'当前公告原文'}).click();
  const employer=await open;await employer.getByRole('button',{name:'确认本次模拟报名'}).click();
  await expect(employer.getByRole('heading')).toHaveText('模拟招聘方已接收报名');await employer.close();
  expect(formSent).toBe(1);expect((await privateState(page)).records.application??[]).toHaveLength(0);
  await entry.getByLabel('我的选岗理由').fill('对口专科，申请带教轮班');await entry.getByLabel('当前申请状态').selectOption('已投递');
  await entry.getByRole('button',{name:'确认记录这次申请'}).click();
  await expect.poll(async()=>(await privateState(page)).records.application?.[0]?.data.applicationSnapshot?.provenance).toBe('published-job-revision');
  const frozen=(await privateState(page)).records.application[0].data.applicationSnapshot;
  expect(frozen).toMatchObject({version:'v1',batch:'合成2030批',origin:'internal',terms:{version:'v1',title:'2030 带教运维助理'}});
  expect(JSON.stringify(frozen.terms)).toContain('双人交接');
  revision=2;await page.reload();await search(page,'electrical-automation');await openJob(page,'2030 带教运维助理');
  await expect(entry).toContainText('调整后轮班，交接记录由班长复核');
  const tracking=page.getByRole('region',{name:'申请进度与主求职岗位'});
  await tracking.getByLabel('调整此申请进度').selectOption('面试');await tracking.getByRole('button',{name:'保存申请进度'}).click();
  await expect.poll(async()=>(await privateState(page)).records.application[0].data.stage).toBe('面试');
  expect((await privateState(page)).records.application[0].data.applicationSnapshot).toEqual(frozen);
});

test('A04/A08: two study options separate program certification and two hiring tracks check their own terms',async({page,request})=>{
  await service.install(page,()=>1);
  await page.route('**/admissions-db/manifest.json',r=>r.fulfill({json:{provinces:[{province:'湖南',files:[{file:'stories.json',type:'plan',year:2026}]}],sources:[{id:'isolated',url:'https://employer.example.test/school-plan'}]}}));
  await page.route('**/admissions-db/stories.json',r=>r.fulfill({json:{records:['甲','乙'].map(s=>({id:'school-'+s,sourceId:'isolated',type:'plan',province:'湖南',year:2026,level:'major',category:'历史类',batch:'普通本科',schoolName:'合成师范'+s+'校',majorCode:'050101',majorName:'汉语言文学',subjectRequirements:'不限'}))}}));
  await confirmAccount(request,page,'a08-certification-teacher@example.test');await page.goto('/journey.html#admissions');
  await page.getByLabel('生源省份',{exact:true}).fill('湖南');await page.getByLabel('招生年份').fill('2026');
  await page.getByLabel('科类或首选科目').fill('历史类');await page.getByLabel('已选科目（用顿号分隔）').fill('历史、政治、地理');
  await page.getByLabel('想查询的招生专业').fill('汉语言文学');await page.getByLabel('意向职业 1',{exact:true}).selectOption('school-teacher');
  await page.getByLabel('本人首选职业（选填）').selectOption('school-teacher');await page.getByLabel('意向就业城市').selectOption('430100');
  await page.getByRole('button',{name:'查询并比较方案'}).click();
  const a=page.getByRole('article').filter({has:page.getByRole('heading',{name:'合成师范甲校 · 汉语言文学'})});
  const b=page.getByRole('article').filter({has:page.getByRole('heading',{name:'合成师范乙校 · 汉语言文学'})});
  for(const row of [a,b])await row.getByText('查看分项与权重').click();
  await expect(a.locator('dt').filter({hasText:'院校专业'}).locator('+dd')).toHaveText('100');
  await expect(b.locator('dt').filter({hasText:'院校专业'}).locator('+dd')).toHaveText('85');
  await expect(a.locator('a[href$="/certificate-a"]')).toBeVisible();await expect(b.locator('a[href$="/certificate-a"]')).toHaveCount(0);
  await search(page,'school-teacher');const teacher=await openJob(page,'2030 初中语文教师');
  await teacher.getByLabel('本人专业').fill('新闻学');await teacher.getByRole('combobox',{name:'报名须持对应学段语文教师资格',exact:true}).selectOption('false');
  await teacher.getByRole('button',{name:'重新核对这些条件'}).click();
  await expect(teacher.getByRole('article').filter({has:page.getByRole('heading',{name:/目录按本批附件/})})).toContainText('待核实');
  await expect(teacher.getByRole('article').filter({has:page.getByRole('heading',{name:'报名须持对应学段语文教师资格',exact:true})})).toContainText('明确缺口');
  await search(page,'content-editor');const editor=await openJob(page,'2030 企业内容编辑');
  await editor.getByLabel('本人专业').fill('新闻学');await editor.getByRole('combobox',{name:'本人可提交已完成的改稿作品',exact:true}).selectOption('true');
  await editor.getByRole('button',{name:'重新核对这些条件'}).click();
  await expect(editor.getByRole('article').filter({has:page.getByRole('heading',{name:/企业接受中文/})})).toContainText('有材料支持');
  expect((await privateState(page)).records.application??[]).toEqual([]);
});

test('a rescheduled subscription sends one current notification at its new deadline, then stops after cancellation',async({page,browser,request})=>{
  await service.install(page,()=>1);
  await confirmAccount(request,page,'a08-event-student@example.test');
  const staff=await browser.newContext({baseURL:service.origin});
  await staff.route(/^https?:\/\//,r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
  const admin=await staff.newPage();
  try{
    await service.install(admin,()=>1);await confirmAccount(request,admin,'a08-event-editor@example.test');
    const me=await admin.evaluate(()=>(window as any).GaojiuAccount.user().id);
    // Local fixture assigns the editorial role. All notices and subscriptions go through the real authorized service.
    await service.db.query("insert into journey_private_v4.roles(owner,role,scope) values($1,'editor','all')",[me]);
    await admin.goto('/journey.html');
    const t1=Date.UTC(new Date().getUTCFullYear()+1,1,12,12),t2=t1+7*86_400_000,lead=2*3_600_000;
    async function publish(version:number,status:string,start:number){
      const record={id:'story-teacher-exam',data:{title:'合成教师岗位报名说明会',careerId:'school-teacher',region:'430100',kind:'talk',organizer:'合成考试中心',venue:'线上',term:'春季',cohort:2030,sourceUrl:'https://employer.example.test/exam',startAt:new Date(start).toISOString(),endAt:new Date(start+3_600_000).toISOString(),status,version}};
      await admin.evaluate(async e=>{const api=(window as any).GaojiuAccount;const w=await api.journeyV4({op:'read',domain:'career'});await api.journeyV4({op:'mutate',domain:'career',commandId:crypto.randomUUID(),expectedRevision:w.revision,command:{type:'opportunity.save',...e}});},record);
    }
    await publish(0,'published',t1);
    await page.goto('/journey.html#study');
    const event=page.getByRole('region',{name:'机会与提醒'}).getByRole('article').filter({has:page.getByRole('heading',{name:'合成教师岗位报名说明会',exact:true})}).first();
    await event.getByLabel('提前提醒').selectOption('2');await event.getByRole('button',{name:'订阅站内提醒'}).click();
    await expect.poll(async()=>(await privateState(page)).records.subscription?.length).toBe(1);
    await publish(1,'rescheduled',t2);
    service.clock.at=t1-lead;expect((await privateState(page)).notifications).toEqual([]);
    service.clock.at=t2-lead;const n=(await privateState(page)).notifications;
    expect(n).toHaveLength(1);expect(n[0]).toMatchObject({version:2,data:{eventId:'story-teacher-exam',startAt:new Date(t2).toISOString()}});
    await page.reload();await expect(page.getByRole('region',{name:'机会与提醒'})).toContainText('rescheduled');
    expect((await privateState(page)).records.subscription).toHaveLength(1);
    await publish(2,'cancelled',t2);expect((await privateState(page)).notifications).toEqual([]);
    await page.reload();await expect(event.getByRole('button',{name:'订阅站内提醒'})).toHaveCount(0);
  } finally{await staff.close();}
});
