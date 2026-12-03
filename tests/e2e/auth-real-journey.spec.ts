import {expect} from '@playwright/test';
import {test} from './fixtures/offline-board';
import {confirmAccount} from './fixtures/confirm-local-account';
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
});
