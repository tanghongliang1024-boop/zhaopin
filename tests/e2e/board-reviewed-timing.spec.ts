import {expect} from '@playwright/test';
import {test} from './fixtures/offline-board';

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
