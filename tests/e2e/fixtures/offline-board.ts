import {test as base, expect, type Page} from '@playwright/test';

export async function openFullBoard(page:Page) {
  await page.goto('/#positions');
  await page.getByRole('link',{name:'浏览全部岗位',exact:true}).click();
  await expect(page.locator('#resultCount')).toHaveText(/^\d+$/);
}

// Full-board journeys exercise local services. The real board also checks a public
// manifest on startup; an unavailable feed keeps these tests on the shipped seed.
const manifestUrl = 'https://raw.githubusercontent.com/tanghongliang1024-boop/zhaopin/job-data/manifest.json';

export const test = base.extend<{offlineBoardNetwork:void}>({
  offlineBoardNetwork:[async({context},use)=>{
    const unexpected:string[]=[];
    await context.route(/^https?:\/\//,async route=>{
      const url=new URL(route.request().url());
      if (url.href===manifestUrl && route.request().method()==='GET') {
        await route.fulfill({status:503,contentType:'application/json',body:'{"error":"offline test fixture"}',
          headers:{'access-control-allow-origin':'*'}});
      } else if (['127.0.0.1','localhost','[::1]'].includes(url.hostname)) {
        await route.continue();
      } else {
        unexpected.push(route.request().method()+' '+url.origin+url.pathname);
        await route.abort();
      }
    });
    await use();
    expect(unexpected,'Unexpected external HTTP requests from the full job board').toEqual([]);
  },{auto:true}]
});
