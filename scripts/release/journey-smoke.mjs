import {createHash} from 'node:crypto';
import {siteReader} from './build-sites.mjs';
import {execFileSync} from 'node:child_process';
import {chromium,expect} from '@playwright/test';

const homes=['https://xiangqi-careers-board.tanghongliang1024.chatgpt.site/','https://tanghongliang1024-boop.github.io/zhaopin/'];
const files=['journey-v4.js','journey-v4.css','account-config.js','account-service.js'];
const homeFiles=['choices.js','identity.js','site-shell.js','account-service.js','app.js','job-snapshot-client.js'];
const cwd=new URL('../../',import.meta.url),sha=execFileSync('git',['rev-parse','HEAD'],{cwd,encoding:'utf8'}).trim();
const hash=data=>createHash('sha256').update(data).digest('hex');
const expected=Object.fromEntries([...new Set([...files,...homeFiles])].map(file=>[file,hash(execFileSync('git',['cat-file','blob',sha+':dist/'+file],{cwd,maxBuffer:25*1024*1024}))]));
// Only the Sites transport is bundled with the table decoder.
const siteExpected={...expected,'journey-v4.js':hash(await siteReader('journey-v4.js'))};
const publicAPI='https://gaojiu-journey-api.tanghongliang1024.chatgpt.site';
const browser=await chromium.launch({channel:'chrome'});
try{
  for(const home of homes){
    const context=await browser.newContext({viewport:{width:320,height:800},serviceWorkers:'block'});
    context.setDefaultTimeout(30000);
    try{
      const page=await context.newPage();
      const errors=[],writes=[],assets=new Map();
      page.on('pageerror',e=>errors.push(e.message));
      page.on('response',r=>{if(['script','stylesheet'].includes(r.request().resourceType()))assets.set(r.url(),r);});
      await context.route('**/*',async route=>{
        const req=route.request(),url=new URL(req.url());
        if(['GET','HEAD','OPTIONS'].includes(req.method()))return route.continue();
        if(req.method()==='POST'&&url.origin==='https://xaklxubzlqzxnaropcnt.supabase.co'&&url.pathname==='/rest/v1/rpc/read_journey_policy_v4'&&req.postData()==='{}')return route.continue();
        if(req.method()==='POST'&&url.origin===publicAPI&&url.pathname==='/api/journey/v4'&&req.postData()==='{"op":"read","domain":"career"}'&&!req.headers().authorization)return route.continue();
        if(url.pathname.startsWith('/cdn-cgi/'))return route.continue();
        writes.push(req.method()+' '+url.pathname);return route.abort();
      });
      expect((await page.goto(home))?.status()).toBe(200);
      const portal=page.locator('#portalApp');
      await expect(portal.getByRole('heading',{name:'你现在主要想做什么？'})).toBeVisible();
      for(const role of ['careers','admissions'])await expect(portal.locator('[data-choose-identity="'+role+'"]')).toBeEnabled();
      const homeHashes={};
      await page.goto(new URL('#positions?career=datacenter-operations',home).href);
      const boardCareer=page.getByLabel('标准职业',{exact:true});
      if(await page.locator('#expandFilters').isVisible())await page.locator('#expandFilters').click();
      await expect(boardCareer).toHaveValue('datacenter-operations');
      await expect(boardCareer.locator('option')).toHaveCount(82);
      await boardCareer.selectOption('unclassified');
      await expect(page.locator('#resultCount')).toHaveText(/^[1-9]\d*$/);
      await expect(page).toHaveURL(/career=unclassified/);
      for(const file of homeFiles){
        const url=await page.locator('script[src*="'+file+'"]').evaluate(script=>script.src);
        const res=assets.get(url);
        expect(res?.status(),file).toBe(200);
        homeHashes[file]=hash(await res.body());expect(homeHashes[file],file).toBe(expected[file]);
      }
      await page.locator('a[href*="journey.html"]:visible').first().click();
      await expect(page.getByRole('heading',{name:'学业与职业规划',exact:true})).toBeVisible();
      const select=page.getByLabel('选择职业',{exact:true});await expect(select.locator('option')).toHaveCount(80);
      for(const career of ['电气自动化','数据中心运维技术员','中小学教师']){
        await select.selectOption({label:career});await expect(select.locator('option:checked')).toHaveText(career);
        await expect(page.getByRole('region',{name:'职业资料'}).getByRole('link',{name:'查看职业依据'})).toHaveAttribute('href',/^https?:\/\//);
      }
      const hashes={};
      for(const file of files){
        const attr=file.endsWith('.js')?'src':'href',tag=page.locator((attr==='src'?'script':'link[rel=stylesheet]')+'['+attr+'*="'+file+'"]');
        await expect(tag).toHaveCount(1);
        const url=await tag.evaluate((el,key)=>el[key],attr);
        const response=assets.get(url);
        expect(response,'Resource loaded by this document: '+url).toBeDefined();expect(response.status()).toBe(200);
        hashes[file]=hash(await response.body());expect(hashes[file]).toBe((home===homes[0]?siteExpected:expected)[file]);
      }
      await page.getByRole('button',{name:'学期成长',exact:true}).click();
      await expect(page.getByRole('button',{name:'登录后保存个人资料'})).toBeVisible();
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
      const services=await page.evaluate(async api=>{
        const flags=await fetch(api+'/api/journey/v4/features',{credentials:'omit'});const health=await fetch(api+'/health',{credentials:'omit'});
        const guest=await fetch(api+'/api/journey/v4',{method:'POST',credentials:'omit',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'read',domain:'career'})});
        const config=window.GAOJIU_CLOUD;
        const policy=await fetch(config.url+'/rest/v1/rpc/read_journey_policy_v4',{method:'POST',credentials:'omit',headers:{apikey:config.publishableKey,'Content-Type':'application/json'},body:'{}'});
        const auth=await fetch(config.url+'/auth/v1/settings',{credentials:'omit',headers:{apikey:config.publishableKey}});
        return {flags:await flags.json(),status:health.status,service:await health.json(),anonymousRead:guest.status,
          policyStatus:policy.status,policyPhases:Object.keys(await policy.json()).sort(),authStatus:auth.status,signupEnabled:(await auth.json()).disable_signup===false};
      },publicAPI);
      expect(services.flags).toEqual({recommendations:true,transfer:true,notifications:true,schoolReports:true});
      expect(services).toMatchObject({status:200,service:{version:4,ready:true},anonymousRead:401,policyStatus:200,policyPhases:['admissions','career','study'],authStatus:200,signupEnabled:true});
      expect(errors).toEqual([]);expect(writes).toEqual([]);
      console.log(JSON.stringify({url:page.url(),at:new Date().toISOString(),sha,careers:80,mobileWidth:320,guestIdentityChoices:2,services,homeHashes,hashes,writes,errors}));
    }finally{await context.close();}
  }
}finally{await browser.close();}
