import {expect} from '@playwright/test';
import {test} from './fixtures/offline-board';

const auditAt=new Date('2026-12-12T20:27:00+08:00');

test('metadata refreshes cannot reopen corrected vacancies or create university reminders',async({page})=>{
  await page.route('**/workbook.js*',async route=>{
    const response=await route.fetch();
    await route.fulfill({response,body:await response.text()+`
      ;window.POSITIONS.find(row=>row.code==='221723853682902517').verifiedAt='2026-12-09';
      Object.assign(window.POSITIONS.find(row=>row.company==='武汉光迅科技股份有限公司'&&row.title==='嵌入式软件工程师'),
        {verifiedAt:'2026-12-09',deadlineAt:'2026-12-30T15:59:00Z'});
      document.documentElement.dataset.timingFixture='applied';
    `});
  });
  await page.clock.setFixedTime(auditAt);
  await page.goto('/#job?id=gp-221723853682902517');
  await expect(page.locator('html')).toHaveAttribute('data-timing-fixture','applied');
  const detail=page.locator('#detail');
  await expect(detail).toContainText('已截止');
  await expect(detail).toContainText('2026年12月1日 12:39:12');
  await expect(detail.locator('[data-calendar]')).toHaveCount(0);
  await page.getByRole('button',{name:'关闭详情',exact:true}).click();
  await page.goto('/#positions');
  await page.locator('#search').fill('武汉光迅科技股份有限公司 嵌入式软件工程师');
  await page.locator('#cards .articlebtn').click();
  await expect(detail).toContainText('报名期限待核实');
  await expect(detail.locator('[data-calendar]')).toHaveCount(0);
});

test('V2 electrical jobs and each corresponding detail agree after a source correction',async({page})=>{
  await page.clock.setFixedTime(auditAt);
  await page.goto('/#growth/targets');
  await page.getByRole('button',{name:'添加职业目标',exact:true}).click();
  await page.getByLabel('目标 1 · 职业').selectOption('electrical-automation');
  await page.getByRole('button',{name:'全选该目标的试点地区'}).click();
  await page.getByRole('link',{name:'真实岗位',exact:true}).click();
  const employer='中国联合水泥集团有限公司';
  const range=page.getByLabel('岗位范围');
  await range.selectOption('uncertain');
  await expect(page.locator('.gr-job').filter({hasText:employer})).toHaveCount(0);
  await range.selectOption('history');
  const found:string[]=[];
  for(;;){
    for(const card of await page.locator('.gr-job').filter({hasText:employer}).all()){
      await expect(card).toContainText('已截止');
      await expect(card).toContainText('2026-12-01');
      found.push((await card.getByRole('link',{name:'查看站内岗位详情'}).getAttribute('href'))!);
    }
    const next=page.getByRole('button',{name:'下一页岗位'});
    if(await next.isDisabled())break;
    await next.click();
  }
  expect(found.sort()).toEqual(['221723850059023861','221723851115988469','221723853682902517'].map(id=>'#job?id=gp-'+id));
  for(const href of found){
    await page.goto('/'+href);
    await expect(page.locator('#detail')).toContainText('已截止');
    await expect(page.locator('#detail [data-calendar]')).toHaveCount(0);
    await page.getByRole('button',{name:'关闭详情',exact:true}).click();
  }
});

test('the Wuhan platform date stays visible as provenance without an employer reminder',async({page})=>{
  await page.clock.setFixedTime(auditAt);
  await page.goto('/#positions');
  await page.locator('#search').fill('武汉光迅科技股份有限公司 嵌入式软件工程师');
  const card=page.locator('#cards .articlebtn');
  await expect(card).toHaveCount(1);
  await card.click();
  const detail=page.locator('#detail');
  await expect(detail).toContainText('报名期限待核实');
  await expect(detail).toContainText('职位页有效期');
  await expect(detail).toContainText('2026-12-30');
  await expect(detail.locator('[data-calendar]')).toHaveCount(0);
  await expect(detail.getByRole('link',{name:'查看岗位原文'})).toHaveAttribute('href',/^https:\/\/jy\.scu\.edu\.cn\//);
});

test('open, rolling and unverified vacancies are counted separately on a narrow screen',async({page})=>{
  await page.clock.setFixedTime(auditAt);
  await page.goto('/#positions');
  const total=Number(await page.locator('#resultCount').innerText());
  const deadline=page.locator('#deadlineFilter');
  await deadline.selectOption('future');
  const open=Number(await page.locator('#resultCount').innerText());
  await deadline.selectOption('rolling');
  const rolling=Number(await page.locator('#resultCount').innerText());
  expect(rolling).toBeGreaterThan(0);
  expect(total-open-rolling).toBeGreaterThan(0);
  await page.setViewportSize({width:320,height:820});
  const stats=page.locator('#metrics');
  await expect(stats).toContainText(open+' 个报名期内岗位');
  await expect(stats).toContainText(rolling+' 个招满即止');
  await expect(stats).toContainText((total-open-rolling)+' 个期限待核实');
  expect(await stats.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
});

test('a previously saved posting retains its original source and disables application after reviewed closure',async({page})=>{
  const source='https://www.iguopin.com/job/detail?id=225413387322917926';
  // The shipped row has no separate apply URL. Give this one fixture a link so both
  // sides of the existing application-button gate can be exercised in a real browser.
  await page.route('**/workbook.js*',async route=>{
    const response=await route.fetch();
    await route.fulfill({response,body:await response.text()+
      ';window.POSITIONS.find(row=>row.source==='+JSON.stringify(source)+').applyUrl='+JSON.stringify(source)+';'});
  });
  await page.clock.setFixedTime(new Date('2026-12-06T20:14:59+08:00'));
  await page.goto('/#positions');
  await page.locator('#search').fill('西安华山金属材料科技有限公司 人力资源专员');
  const card=page.locator('#cards .articlebtn');
  await expect(card).toHaveCount(1);
  await card.click();
  const detail=page.locator('#detail');
  await expect(detail.getByRole('link',{name:'前往报名平台'})).toBeVisible();
  await detail.getByRole('button',{name:'收藏岗位',exact:true}).click();
  await detail.getByRole('button',{name:'关闭详情',exact:true}).click();

  await page.clock.setFixedTime(new Date('2026-12-06T20:15:00+08:00'));
  await page.goto('/?reviewed=1#saved');
  const saved=page.locator('#cards .articlebtn');
  await expect(saved).toHaveCount(1);
  await saved.click();
  await expect(detail).toContainText('已截止');
  await expect(detail).toContainText('2026年12月2日 15:02:14');
  await expect(detail.locator('[data-apply]')).toHaveCount(1);
  await expect(detail.locator('[data-apply]')).toBeHidden();
  await expect(detail.getByRole('link',{name:'查看岗位原文'})).toHaveAttribute('href',source);
});
