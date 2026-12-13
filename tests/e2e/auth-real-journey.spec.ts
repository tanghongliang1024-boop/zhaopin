import {expect,type APIRequestContext,type Page} from '@playwright/test';
import {test} from './fixtures/offline-board';
import {localActor,prepareCalibration,verifyOperations} from './fixtures/journey-cohort';
import {confirmAccount,password} from './fixtures/confirm-local-account';
import {readCalibrationOutcomes} from '../../src/modules/journey-store-v4/calibration';
import {storyService} from './fixtures/journey-story-service.mjs';
test('A01/A08: visitor enters V4 at 320 pixels and can select retained and new careers without an account',async({page})=>{
  await page.setViewportSize({width:320,height:800});await page.goto('/');
  const link=page.locator('a[href*="journey.html"]:visible').first();await expect(link).toBeVisible();await link.click();
  await expect(page.getByRole('heading',{level:1,name:'学业与职业规划'})).toBeVisible();
  const career=page.getByLabel('选择职业',{exact:true});
  await expect(career.locator('option')).toHaveCount(80);
  for(const name of ['电气自动化','数据中心运维技术员','中小学教师']){
    await career.selectOption({label:name});
    await expect(career.locator('option:checked')).toHaveText(name);
  }
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await career.selectOption('ai-application');
  const direction=page.getByRole('link',{name:/前线部署.*岗位|查看此方向岗位/});await direction.click();
  await expect(page.locator('#v3-career')).toHaveValue('ai-application');
  await expect(page.getByLabel('职业方向')).toHaveValue('ai-forward-deployed-engineer');
  await expect(page.locator('article[data-job-id="ztccloud-2027-fde"]')).toBeVisible();
});
test('A03: signed-up users reach two distinct domains with their real session and revoke a selected transfer',async({page,request})=>{
  test.setTimeout(75000);
  await confirmAccount(request,page,'v4-journey-owner@example.test');
  await page.goto('/journey.html');
  await expect.poll(()=>page.evaluate(()=>(window as any).GaojiuAccount?.user()?.email)).toBe('v4-journey-owner@example.test');
  const initial=await page.evaluate(async()=>{
    const api=(window as any).GaojiuAccount;
    const admissions=await api.journeyV4({op:'read',domain:'admissions'});
    const career=await api.journeyV4({op:'read',domain:'career'});
    return {admissions,career};
  });
  expect(initial.admissions.revision).toBe(0);expect(initial.career.revision).toBe(0);
  expect(initial.career.consents).toMatchObject({transfer:false,school:false,operations:false,calibration:false});
  const scenario=await page.evaluate(async()=>{
    const api=(window as any).GaojiuAccount;
    const input=(domain:string,revision:number,type:string,data:any,id?:string)=>({op:'mutate',domain,expectedRevision:revision,commandId:crypto.randomUUID(),command:{type,data,...(id?{id}:{})}});
    const decision=await api.journeyV4(input('admissions',0,'decision.save',{major:'电气自动化技术',region:'430100',rank:16500,careerIds:['electrical-automation','school-teacher']},'a03-decision'));
    let career=await api.journeyV4(input('career',0,'profile.save',{careerId:'electrical-automation',term:'2030年春季',major:'本人独立登记'}));
    const grant=await api.journeyV4(input('career',career.revision,'consent.set',{purpose:'transfer',enabled:true}));
    const chosen=input('career',grant.revision,'transfer.apply',{decisionId:'a03-decision',version:decision.records.decision[0].version,careerId:'electrical-automation',fields:['major','region']});
    career=await api.journeyV4(chosen);
    const duplicate=await api.journeyV4(chosen);
    const copied=career.records.transfer[0];
    let denied='';
    try{await api.journeyV4(input('career',career.revision,'transfer.apply',{...chosen.command.data,version:99}));}catch(e){denied=(e as any).code;}
    const revoked=await api.journeyV4(input('career',career.revision,'consent.set',{purpose:'transfer',enabled:false}));
    const replay=await api.journeyV4(chosen).catch(()=>null);
    return {chosen,duplicateCount:duplicate.records.transfer.length,copied,wrongVersion:denied,revoked:revoked.consents.transfer,replayCopy:replay?.records?.transfer??[]};
  });
  expect(scenario.duplicateCount).toBe(1);
  expect(scenario.copied.data.fields).toEqual({major:'电气自动化技术',region:'430100'});
  expect(scenario.wrongVersion).toMatch(/validation|conflict/);expect(scenario.revoked).toBe(false);expect(scenario.replayCopy).toEqual([]);
  const second=await page.context().newPage();await second.goto('/journey.html');await second.evaluate(()=>(window as any).GaojiuAccount.ready());
  const persisted=await second.evaluate(async()=>{const api=(window as any).GaojiuAccount;return {career:await api.journeyV4({op:'read',domain:'career'}),admissions:await api.journeyV4({op:'read',domain:'admissions'})};});
  expect(persisted.career.records.transfer??[]).toEqual([]);expect(persisted.career.records.profile[0].data.major).toBe('本人独立登记');
  expect(persisted.admissions.records.decision[0].data.rank).toBe(16500);
  await second.close();
});

// Only public school facts and the recruiting organisation's outbound page are replaced.
// The application, browser account SDK, GoTrue, SMTP, Worker, SQLite and PostgreSQL are real.
async function schoolFixture(page:Page,major:string,category:string,degree:string){
  const src='https://public-school.example.test/catalog',province='湖南';
  await page.route('**/admissions-db/manifest.json',route=>route.fulfill({json:{provinces:[{province,files:[{file:'plans.json',year:2026,type:'plan'}]}],sources:[{id:'fixture-plan',url:src}]}}));
  await page.route('**/admissions-db/plans.json',route=>route.fulfill({json:{records:['甲','乙'].map((s,i)=>({id:'synthetic-'+i,type:'plan',sourceId:'fixture-plan',province,year:2026,category,batch:degree,schoolName:major==='汉语言文学'?'合成师范'+s+'校':'隔离测试学院'+s,majorCode:major==='汉语言文学'?'050101':'460306',level:'major',majorName:major,subjectRequirements:'不限'}))}}));
}
function records(page:Page,domain:'career'|'admissions'='career'){
  return page.evaluate(async d=>(await (window as any).GaojiuAccount.journeyV4({op:'read',domain:d})).records,domain);
}
let service:Awaited<ReturnType<typeof storyService>>;
test.beforeAll(async()=>{service=await storyService();});
test.afterAll(async()=>{await service?.close();});
test.beforeEach(async({page})=>{service.clock.at=null;page.on('dialog',d=>d.accept());});
async function contributions(id:string){
  const rows=await service.db.query("select purpose,facts from journey_private_v4.events where owner=$1 and kind='outcome' and facts->>'employed'='true' order by purpose",[id]);
  return rows.rows;
}
async function authorize(page:Page,active:boolean){
  await page.getByRole('button',{name:'授权与反馈',exact:true}).click();
  for(const label of ['运营统计','推荐规则校准']){
    await page.getByRole('button',{name:(active?'同意':'退出')+label,exact:true}).click();
    await expect(page.getByRole('button',{name:(active?'退出':'同意')+label,exact:true})).toBeVisible();
  }
}
async function teacherNotices(page:Page,request:APIRequestContext,choice:string){
  const editor=await localActor(request,service,'notices-'+choice,'editor');
  const id='school-exam-'+choice,exam='语文资格考试截止 '+choice,source='https://employer.example.test/'+id;
  const event={title:exam,careerId:'school-teacher',region:'430100',organizer:'合成考试中心',venue:'线上',kind:'exam',cohort:2030,term:'春季',sourceUrl:source,status:'published',version:0};
  const first='2030-04-10T17:00:00+08:00',second='2030-04-12T17:00:00+08:00',day=86400000;
  const notice=(startAt:string,version:number)=>editor.write('opportunity.save',{...event,startAt,endAt:startAt,status:version?'rescheduled':'published',version},id);
  await notice(first,0);
  await editor.write('opportunity.save',{...event,title:'长沙见习 '+choice,kind:'practice',venue:'长沙',startAt:first},'school-practice-'+choice);
  await editor.write('opportunity.save',{...event,title:'线上宣讲 '+choice,kind:'talk',startAt:'2020-02-01T08:00:00+08:00'},'past-talk-'+choice);
  await page.reload();await page.getByRole('button',{name:'学期成长',exact:true}).click();
  const box=page.getByRole('region',{name:'机会与提醒'});
  await box.getByLabel('机会职业').selectOption('school-teacher');await box.getByLabel('机会城市').selectOption('430100');
  await expect(box).toContainText('长沙见习 '+choice);
  const card=box.getByRole('article').filter({has:page.getByRole('heading',{name:exam,exact:true})}).first();
  await card.getByLabel('提前提醒').selectOption('24');await card.getByRole('button',{name:'订阅站内提醒'}).click();
  await expect.poll(async()=>(await records(page)).subscription?.length).toBe(1);
  const notifications=()=>page.evaluate(async()=>(await (window as any).GaojiuAccount.journeyV4({op:'read',domain:'career'})).notifications);
  service.clock.at=Date.parse(first)-day-1;expect(await notifications()).toEqual([]);
  service.clock.at=Date.parse(first)-day;
  const due=await notifications();expect(due).toHaveLength(1);
  expect(due[0]).toMatchObject({version:1,data:{eventId:id,startAt:first}});
  expect(await notifications()).toEqual(due);
  await notice(second,1);expect(await notifications()).toEqual([]);
  await page.reload();await page.getByRole('button',{name:'学期成长',exact:true}).click();
  await expect(card).toContainText('2030-04-12 17:00');await expect(card).toContainText('rescheduled');
  await expect(card.getByRole('link',{name:'活动原文'})).toHaveAttribute('href',source);
  await box.getByRole('button',{name:'取消订阅'}).click();
  await expect.poll(async()=>(await records(page)).subscription??[]).toEqual([]);
  service.clock.at=Date.parse(second)-day;expect(await notifications()).toEqual([]);service.clock.at=null;
  const history=box.getByRole('region',{name:'历史活动'});
  await expect(history).toContainText('线上宣讲 '+choice);await expect(history.getByRole('button',{name:'订阅站内提醒'})).toHaveCount(0);
}
for(const teacher of [false,true])for(const choice of ['decline','revoke'] as const){
  const name=teacher?'长沙语文教师':'高职电气自动化';
  test('A08 '+name+' '+choice+' completes a full browser journey on isolated services',async({page,request})=>{
    test.setTimeout(120000);
    await completeStory(page,request,teacher,choice);
  });
}
test('A08 高职电气自动化 grant and 长沙语文教师 grant contribute to protected reporting and separate holdouts',async({page,request})=>{
  test.setTimeout(240000);
  for(const teacher of [false,true]){
    await test.step(teacher?'长沙语文教师':'高职电气自动化',async()=>{
      await completeStory(page,request,teacher,'grant');
      await page.evaluate(async()=> (window as any).GaojiuAccount.signOut());
      await page.unrouteAll();await page.context().unroute('https://employer.example.test/story-*');
    });
  }
  await verifyOperations(request,service);
});
const junior='https://ntce.neea.edu.cn/html1/report/1508/345-1.htm';
const primary='https://www.moe.gov.cn/jyb_xwfb/moe_2082/siju/zyjyycrjys/zyjygjjxbztx/17zt06_bznr/bznr_zyjyzyjxbz/gdzyjy_zk/zk_jyytydl/jyytydl_jyl/202502/P020250207551935185111.pdf#page=1';
async function checkTeachingLinks(page:Page,expected:string,other:string){
  const tasks=page.getByRole('region',{name:'学期任务'});
  await expect(tasks.getByRole('link',{name:'查看任务依据'}).first()).toHaveAttribute('href',expected);
  await expect(tasks.locator('a[href="'+other+'"]')).toHaveCount(0);
  const readiness=page.getByRole('heading',{name:'在校准备度',exact:true}).locator('..');
  await expect(readiness.locator('a[href="'+expected+'"]')).toHaveText(['查阅依据','查阅依据']);
  await expect(readiness.locator('a[href="'+other+'"]')).toHaveCount(0);
}

async function completeStory(page:Page,request:APIRequestContext,teacher:boolean,choice:'decline'|'grant'|'revoke'){
    const accepts=choice!=='decline',name=teacher?'长沙语文教师':'高职电气自动化';
    const career=teacher?'school-teacher':'electrical-automation',major=teacher?'汉语言文学':'电气自动化技术',category=teacher?'历史类':'物理类';
    let revision=1;await service.install(page,()=>revision);
    let sent=0;
    await page.context().route('https://employer.example.test/story-*',route=>{
      const posted=route.request().method()==='POST';
      if(posted)sent++;
      return route.fulfill({contentType:'text/html;charset=utf-8',body:posted?'<h1>模拟报名完成</h1>':'<form method="post"><button>模拟提交</button></form>'});
    });
    const school=teacher?'合成师范甲校':'隔离测试学院甲',work=teacher?'初中语文教师':'数据中心带教运维助理',evidence=teacher?'阅读教学设计与试讲':'去标识配电工单与交接';
    const email='a08-'+(teacher?'teacher':'technician')+'-'+choice+'@example.test';
    const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
    await schoolFixture(page,major,category,teacher?'普通本科':'专科批');
    await confirmAccount(request,page,email);await page.goto('/journey.html#admissions');
    await expect.poll(()=>page.evaluate(()=>(window as any).GaojiuAccount.user()?.email)).toBe(email);
    const student=await page.evaluate(()=>(window as any).GaojiuAccount.user().id);
    const clean=await records(page);
    for(const key of ['profile','application','outcome','evidence','offer'])expect(clean[key]??[]).toEqual([]);
    if(accepts){await authorize(page,true);await page.getByRole('button',{name:'高考与录取',exact:true}).click();}
    await page.getByLabel('已选科目（用顿号分隔）').fill(teacher?'历史、政治、地理':'物理、化学、生物');
    await page.getByLabel('当年本人位次').fill('16500');
    await page.getByLabel('生源省份',{exact:true}).fill('湖南');await page.getByLabel('招生年份').fill('2026');
    await page.getByLabel('科类或首选科目').fill(category);await page.getByLabel('想查询的招生专业').fill(major);
    await page.getByLabel('意向职业 1',{exact:true}).selectOption(career);await page.getByLabel('意向就业城市').selectOption('430100');
    await page.getByRole('button',{name:'查询并比较方案'}).click();
    if(teacher){
      for(const suffix of ['甲','乙']){
        const row=page.getByRole('article').filter({has:page.getByRole('heading',{name:'合成师范'+suffix+'校 · 汉语言文学'})});
        await row.getByText('查看分项与权重').click();
        await expect(row.locator('a[href$="/certificate-a"]')).toHaveCount(suffix==='甲'?1:0);
        await expect(row).toContainText('历史分层');await expect(row).toContainText('就业适配');
      }
    }
    await page.getByRole('button',{name:'加入方案比较'}).first().click();await page.getByRole('button',{name:'加入方案比较'}).click();
    await page.getByLabel('本次选择或放弃其他方案的理由').fill(name+'培养方案与实际目标相符');
    await page.getByRole('button',{name:'确认并保存决策快照'}).click();
    await expect(page.getByRole('region',{name:'决策历史'})).toContainText('培养方案与实际目标相符');
    await page.getByLabel('实际录取院校').fill(school);await page.getByLabel('实际录取专业').fill(major);
    await page.getByLabel('录取学历').selectOption(teacher?'bachelor':'college');
    await page.getByLabel('实际入学年月').fill('2026-09');await page.getByLabel('预计毕业年月').fill('2030-06');
    await page.getByRole('button',{name:'确认实际录取'}).click();await expect.poll(async()=>(await records(page,'admissions')).admission?.length).toBe(1);
    await page.getByRole('button',{name:'学期成长',exact:true}).click();await page.getByLabel('学期职业目标').selectOption(career);
    await page.getByLabel('目标方向',{exact:true}).selectOption(teacher?'junior-chinese':'datacenter-facilities');
    await page.getByLabel('预计毕业月份').fill('2030-06');
    await page.getByLabel('学期名称').fill('2027年春季');await page.getByLabel('本人实际专业').fill(major);
    await page.getByLabel('在读学历').selectOption(teacher?'bachelor':'college');await page.getByLabel('未来就业城市').selectOption('430100');
    for(const [index,phase] of ['foundation','internship','project'].entries()){
      await page.getByLabel('学业阶段',{exact:true}).selectOption(phase);
      await page.getByRole('button',{name:'保存学期目标'}).click();
      await expect.poll(async()=>(await records(page)).profile?.[0]?.version).toBe(index+1);
      await page.getByRole('button',{name:'确认加入本学期'}).click();
      await expect.poll(async()=>(await records(page)).plan?.[0]?.data.taskId).toBe(career+'-'+phase);
    }
    await expect(page.getByRole('region',{name:'学期任务'})).toContainText('本学期已确认');
    await page.getByLabel('任务状态').first().selectOption('done');
    await page.getByRole('button',{name:'保存任务进度'}).first().click();
    await expect.poll(async()=>(await records(page)).plan?.[0]?.data.status).toBe('done');
    await page.getByLabel('成果关联的本学期任务').selectOption({index:1});
    await page.getByLabel('成果标题').fill(evidence);await page.getByLabel('本人承担的部分').fill(teacher?'本人备课及现场试讲':'随带教师傅到场核对 AI 汇总的告警');
    await page.getByLabel('成果类别').selectOption('practice');await page.getByLabel('验证方法或待核实事项').fill('由指导老师复核，待核实');
    await page.getByRole('button',{name:'保存本人填报的成果'}).click();await expect(page.getByRole('region',{name:'我的成果'})).toContainText(evidence);
    await page.getByRole('button',{name:'提交任务与成果复评'}).click();
    await expect.poll(async()=>(await records(page)).assessment?.[0]?.data.qualification).toBe('unknown');
    await page.getByRole('button',{name:'保存学期目标'}).click();
    await expect.poll(async()=>(await records(page)).profile?.[0]?.version).toBe(4);
    const prior=(await records(page)).profile[0];
    if(teacher)await checkTeachingLinks(page,junior,primary);
    if(accepts){
      await page.getByRole('button',{name:'查看本人高考版本'}).click();
      for(const field of ['专业','意向城市'])await page.getByRole('checkbox',{name:field,exact:true}).check();
      await page.getByRole('button',{name:'同意带入所选字段'}).click();
      await expect.poll(async()=>(await records(page)).transfer?.[0]?.data.fields).toEqual({major,region:'430100'});
    }else expect((await records(page)).transfer??[]).toEqual([]);
    await page.getByLabel('学期职业目标').selectOption(teacher?'school-teacher':'storage-station');
    if(teacher)await page.getByLabel('目标方向',{exact:true}).selectOption('primary-chinese');
    await page.getByLabel('学期名称').fill('2027年秋季');
    await page.getByRole('button',{name:'保存学期目标'}).click();
    await expect.poll(async()=>(await records(page)).profile?.[0]?.version).toBe(5);
    const changed=await records(page);
    if(teacher)await checkTeachingLinks(page,primary,junior);
    expect(changed.profile[0].data.evidenceRefs).toEqual([]);
    expect(changed.profile[1]).toEqual(prior);
    expect(changed.plan[0].data).toMatchObject({term:'2027年春季',careerId:career,status:'done'});
    expect(changed.assessment[0].data.qualification).toBe('unknown');
    await expect(page.getByRole('region',{name:'学期任务'})).toContainText('2027年春季');
    await page.getByLabel('前一个版本').selectOption(prior.id+'@4');
    await page.getByLabel('后一个版本').selectOption(prior.id+'@5');
    await page.getByRole('button',{name:'对照两版画像'}).click();
    const comparison=page.getByRole('region',{name:'换方向与版本比较'});
    await expect(comparison).toContainText('2027年春季 → 2027年秋季');
    await expect(comparison).toContainText(teacher?'初中语文 → 小学语文':'电气自动化 → 储能电站运维');
    await expect(comparison).toContainText(teacher?'教案、试讲记录与修改说明':'识读电气原理图并核对信号关系');
    await expect(comparison).toContainText(teacher?'跟岗观察真实课堂并匿名整理反馈':'观察电站带教巡检及许可条件');
    await expect(comparison.getByRole('link',{name:'目标方向依据',exact:true})).toHaveAttribute('href',/^https:\/\/www\.moe\.gov\.cn\//);
    await expect(comparison).toContainText('所需时间待核实');
    if(teacher){
      const from=comparison.getByRole('link',{name:'原方向依据',exact:true});
      const to=comparison.getByRole('link',{name:'目标方向依据',exact:true});
      await expect(from).toHaveAttribute('href',junior);
      await expect(to).toHaveAttribute('href',primary);
      await expect(comparison).toContainText('初中语文 · 303-《语文学科知识与教学能力》（初级中学）');
      await expect(comparison).toContainText('小学语文 · 小学语文教育专业教学标准（高等职业教育专科）');
      await expect(comparison).toContainText('可参考原教案');
      await expect(comparison).toContainText('小学语文课堂见习');
      await page.getByLabel('前一个版本').selectOption(prior.id+'@5');
      await page.getByLabel('后一个版本').selectOption(prior.id+'@4');
      await page.getByRole('button',{name:'对照两版画像'}).click();
      await expect(comparison).toContainText('小学语文 → 初中语文');
      await expect(from).toHaveAttribute('href',primary);
      await expect(to).toHaveAttribute('href',junior);
      await expect(comparison).toContainText('初中语文课堂见习');
      await expect(comparison).not.toContainText('小学语文课堂见习');
      await teacherNotices(page,request,choice);
    }
    const frozenDecision=(await records(page,'admissions')).decision;
    const evaluate=choice==='grant'?await prepareCalibration(request,service,student,career):undefined;
    await page.getByRole('button',{name:'求职与录用',exact:true}).click();
    await page.getByLabel('求职职业',{exact:true}).selectOption(career);
    await page.getByLabel('求职城市',{exact:true}).selectOption('430100');
    const year=page.getByLabel('毕业届别',{exact:true});await year.fill('2030');await year.press('Tab');
    if(!teacher){
      const station=page.getByRole('region',{name:'查找岗位'}).getByRole('article').filter({hasText:'2030 独立值守岗'});
      await station.getByRole('button',{name:'核对岗位及条款'}).click();
      const criteria=page.getByRole('region',{name:'所选岗位'});
      await criteria.getByRole('combobox',{name:'报名须持有效作业证',exact:true}).selectOption('false');
      await criteria.getByRole('button',{name:'重新核对这些条件'}).click();
      await expect(criteria.getByRole('article').filter({has:page.getByRole('heading',{name:'报名须持有效作业证',exact:true})})).toContainText('明确缺口');
    }
    const ad=page.getByRole('region',{name:'查找岗位'}).getByRole('article').filter({hasText:teacher?'2030 初中语文教师':'2030 带教运维助理'});
    await ad.getByRole('button',{name:'核对岗位及条款'}).click();
    const detail=page.getByRole('region',{name:'所选岗位'});
    if(accepts){
      await detail.getByLabel('本人选择带入的职业档案版本').selectOption(prior.id+'@4');
      await detail.getByLabel('允许带入该版本关联的成果标题和本人分工').check();
      await detail.getByRole('button',{name:'使用所选成长版本'}).click();
      await expect.poll(async()=>(await records(page)).jobGrowth?.[0]?.data.evidence?.[0]?.title).toBe(evidence);
      const grant=(await records(page)).jobGrowth[0].data;
      expect(Object.keys(grant.evidence[0]).sort()).toEqual(['contribution','id','title','version']);
      expect(Object.keys(grant.evidenceRefs[0]).sort()).toEqual(['id','version']);
    }
    await detail.getByRole('combobox',{name:teacher?'报名须持对应学段语文教师资格':'入职前需补有效作业证',exact:true}).selectOption('false');
    await detail.getByRole('button',{name:'重新核对这些条件'}).click();
    await expect(detail).toContainText(teacher?'明确缺口':'入职前待补');
    if(teacher){
      await expect(ad).toContainText('岗位代码 HN2030-07');
      for(const phrase of ['初中语文','岗位代码 HN2030-07','报名 4 月 10 日','笔试 5 月 12 日','面试 6 月 3 日','普通话二级甲等','2030 批专业目录']){
        await expect(detail).toContainText(phrase);
      }
      const mandarin=detail.getByRole('article').filter({has:page.getByRole('heading',{name:'报名须提供普通话二级甲等证明',exact:true})});
      await expect(mandarin).toContainText('待核实');
      await detail.getByRole('combobox',{name:'报名须提供普通话二级甲等证明',exact:true}).selectOption('true');
      await detail.getByRole('combobox',{name:'报名须持对应学段语文教师资格',exact:true}).selectOption('true');
      await detail.getByRole('button',{name:'重新核对这些条件'}).click();
    }
    const opening=page.context().waitForEvent('page');await detail.getByRole('link',{name:'当前公告原文'}).click();
    const employer=await opening;await employer.getByRole('button',{name:'模拟提交'}).click();
    await expect(employer.getByRole('heading')).toHaveText('模拟报名完成');await employer.close();
    expect(sent).toBe(1);expect((await records(page)).application??[]).toEqual([]);
    await detail.getByLabel('当前申请状态').selectOption('已投递');
    await detail.getByRole('button',{name:'确认记录这次申请'}).click();
    await expect.poll(async()=>(await records(page)).application?.[0]?.data.applicationSnapshot?.provenance).toBe('published-job-revision');
    const app=(await records(page)).application[0].data;
    expect(app.applicationSnapshot.terms.location).toBe('长沙实际工作地');
    if(teacher)expect(app.applicationSnapshot.batch).toContain('岗位代码 HN2030-07');
    if(accepts){
      expect(app.growthSource.profileVersion).toBe(4);
      expect(Object.keys(app.growthSource.evidence[0]).sort()).toEqual(['contribution','id','title','version']);
      expect(Object.keys(app.growthSource.evidenceRefs[0]).sort()).toEqual(['id','version']);
    }
    else expect(app.growthSource).toBeUndefined();
    if(!teacher){
      revision=2;await page.reload();
      await page.getByRole('button',{name:'求职与录用',exact:true}).click();
      await page.getByLabel('求职职业',{exact:true}).selectOption(career);
      await page.getByLabel('求职城市',{exact:true}).selectOption('430100');
      await year.fill('2030');await year.press('Tab');await ad.getByRole('button',{name:'核对岗位及条款'}).click();
      await expect(detail).toContainText('调整后轮班，交接记录由班长复核');
      const frozen=(await records(page)).application[0].data.applicationSnapshot;
      expect(frozen.version).toBe('v1');expect(frozen).toEqual(app.applicationSnapshot);
    }
    if(choice==='revoke'){
      await detail.getByRole('button',{name:'撤回成长授权'}).click();
      await expect.poll(async()=>(await records(page)).application[0].data.growthSource).toBeUndefined();
      expect((await records(page)).application[0].data.applicationSnapshot).toEqual(app.applicationSnapshot);
    }
    if(teacher){
      await page.getByLabel('求职职业',{exact:true}).selectOption('content-editor');
      await page.getByRole('region',{name:'查找岗位'}).getByRole('article').filter({hasText:'2030 企业内容编辑'}).getByRole('button',{name:'核对岗位及条款'}).click();
      await expect(detail).not.toContainText('报名须持对应学段语文教师资格');
      await expect(detail).not.toContainText('普通话二级甲等');
      await expect(detail).toContainText('教师资格未列明');
      await detail.getByRole('combobox',{name:'本人可提交已完成的改稿作品',exact:true}).selectOption('true');
      await detail.getByRole('button',{name:'重新核对这些条件'}).click();
      await detail.getByLabel('当前申请状态').selectOption('已投递');
      await detail.getByRole('button',{name:'确认记录这次申请'}).click();
      await expect.poll(async()=>(await records(page)).application?.[0]?.data.title).toBe('2030 企业内容编辑');
    }else{
    await page.getByLabel('本人实际申请的岗位').fill(work);await page.getByLabel('站外申请职业').selectOption(career);
    await page.getByLabel('申请时意向城市').selectOption('430100');await page.getByLabel('站外公告链接').fill('https://recruiting.example.test/'+career);
    await page.getByRole('button',{name:'确认本人站外申请'}).click();
    await expect.poll(async()=>(await records(page)).application?.[0]?.data.title).toBe(work);
    }
    for(const title of [work+' A',work+' B']){
      await page.getByLabel('录用岗位名称').fill(title);await page.getByRole('button',{name:'保存录用意向'}).click();
      await expect.poll(async()=>(await records(page)).offer?.[0]?.data.title).toBe(title);
    }
    await page.getByLabel('录用决定').first().selectOption('accepted');await page.getByRole('button',{name:'更新本人决定'}).first().click();
    await expect.poll(async()=>(await records(page)).offer?.[0]?.data.status).toBe('accepted');expect((await records(page)).outcome??[]).toEqual([]);
    await page.getByLabel('本人确认的毕业年份').fill('2030');
    if(!teacher){
      await page.getByLabel('本人当前去向').selectOption('seeking');
      await page.getByRole('button',{name:'本人确认去向'}).click();
      await expect.poll(async()=>(await records(page)).outcome?.[0]?.data.status).toBe('seeking');
      expect(await readCalibrationOutcomes(service.db,[student])).toEqual([]);
      await expect(page.getByLabel('本人确认的毕业年份')).toHaveValue('2030');
    }
    await page.getByLabel('机会来源',{exact:true}).selectOption('external');
    await page.getByLabel('本人当前去向').selectOption('employed');await page.getByLabel('实际职业',{exact:true}).selectOption(career);
    await page.getByLabel('最终实际工作城市').selectOption(teacher?'430100':'430200');await page.getByLabel('入职月份').fill('2030-07');
    await page.getByRole('button',{name:'本人确认去向'}).click();await expect.poll(async()=>(await records(page)).outcome?.[0]?.data.region).toBe(teacher?'430100':'430200');
    const expected={career,region:teacher?'430100':'430200',cohort:2030,employed:true};
    const allowed=['calibration','operations'].map(purpose=>({purpose,facts:expected}));
    const evaluated=async()=> (await readCalibrationOutcomes(service.db,[student])).map(({owner,career,region,cohort})=>({owner,career,region,cohort}));
    const sample=[{owner:student,career,region:expected.region,cohort:2030}];
    expect(await contributions(student)).toEqual(accepts?allowed:[]);
    expect(await evaluated()).toEqual(accepts?sample:[]);
    if(evaluate){
      const rollback=await evaluate();
      expect((await records(page,'admissions')).decision).toEqual(frozenDecision);
      await rollback();
    }
    if(choice==='decline'){
      await authorize(page,true);
      expect(await contributions(student)).toEqual([]);expect(await evaluated()).toEqual([]);
      await page.getByRole('button',{name:'求职与录用',exact:true}).click();
      await page.getByRole('button',{name:'本人确认去向'}).click();
      await expect.poll(()=>contributions(student)).toEqual(allowed);expect(await evaluated()).toEqual(sample);
      await authorize(page,false);
      expect(await contributions(student)).toEqual([]);expect(await evaluated()).toEqual([]);
    }
    if(choice==='revoke'){
      await page.getByRole('button',{name:'撤回本人去向'}).click();
      await expect.poll(()=>contributions(student)).toEqual([]);expect(await evaluated()).toEqual([]);
      await page.getByRole('button',{name:'学期成长',exact:true}).click();
      await page.getByRole('button',{name:'撤回高考资料带入'}).click();
      await expect.poll(async()=>(await records(page)).transfer??[]).toEqual([]);
      await authorize(page,false);
    }
    await page.reload();await page.getByRole('button',{name:'学校与运营',exact:true}).click();
    await expect(page.getByRole('region',{name:'学校与运营',exact:true})).toContainText('没有可用的学校或运营权限');
    expect(await evaluated()).toEqual(choice==='grant'?sample:[]);
    if(teacher){
      await page.getByRole('button',{name:'授权与反馈',exact:true}).click();
      await page.getByLabel('资料或活动标识').fill('school-practice-'+choice);await page.getByLabel('描述问题').fill('见习地点标错');
      await page.getByRole('button',{name:'提交纠错'}).click();
      await expect(page.getByRole('region',{name:'反馈与纠错'})).toContainText('纠错回执');
    }
    const saved=await records(page);expect(saved.profile[0].data.region).toBe('430100');expect(saved.evidence[0].data.verification).toBe('self');
    expect(saved.evidence[0].data.verificationMethod).toBe('由指导老师复核，待核实');
    expect(saved.application).toHaveLength(2);
    if(choice==='revoke')for(const a of saved.application)expect(a.data.growthSource).toBeUndefined();
    expect(saved.outcome??[]).toHaveLength(choice==='revoke'?0:1);
    expect(saved.offer.filter((r:any)=>r.data.status==='accepted')).toHaveLength(1);expect(errors).toEqual([]);
    if(teacher){
      const alias='other-'+choice;
      await localActor(request,service,alias);
      await page.evaluate(async({email,password})=>{
        const api=(window as any).GaojiuAccount;await api.signOut();await api.signIn(email,password);
      },{email:'cohort-'+alias+'@example.test',password});
      const fresh=await records(page);
      for(const key of ['profile','application','outcome','evidence','offer'])expect(fresh[key]??[]).toEqual([]);
      await page.getByRole('button',{name:'求职与录用',exact:true}).click();
      await expect(page.getByRole('region',{name:'申请进度与主求职岗位'})).not.toContainText('2030 初中语文教师');
      await expect(page.getByLabel('最终实际工作城市')).toHaveValue('');
    }
}
