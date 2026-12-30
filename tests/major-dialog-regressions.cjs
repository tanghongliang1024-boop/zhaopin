'use strict';
const ui431=require('./recommendation-controls.cjs');
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

async function check(browser,title,test,{province='湖南',width=1280,height=820}={}){
  const context=await browser.newContext({viewport:{width,height},serviceWorkers:'block',reducedMotion:'reduce'});
  const page=await context.newPage(),errors=[];
  page.setDefaultTimeout(7500);
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>{
    const u=new URL(r.request().url());
    const file=path.join('dist',u.pathname.slice(1)||'index.html');
    if(u.host!=='fixture.test'||r.request().method()!=='GET'||!fs.existsSync(file)||!fs.statSync(file).isFile())return r.abort();
    return r.fulfill({path:file});
  });
  await page.addInitScript(p=>localStorage.setItem('gaojiu:admissions-profile:1',JSON.stringify(p)),
    {province,year:'2026',examType:'普通类',batch:'本科批',track:'新高考选科',subjects:['物理','化学','生物'],scoreMode:'estimate',score:'600',rank:province==='湖南'?'18876':''});
  const dlg=page.getByRole('dialog',{name:'可填专业'}),field=page.locator('[data-rec-search]');
  const open=async(school,group='')=>{
    await field.fill(school);
    const trigger=page.locator('.rec-card .rec-expand[data-group="'+group+'"]').first();
    if(!await trigger.count())await page.getByRole('button',{name:'显示更多'}).click();
    await trigger.click();await dlg.waitFor();
  };
  async function picture(key){
    if(process.env.DIALOG_EVIDENCE){
      fs.mkdirSync(process.env.DIALOG_EVIDENCE,{recursive:true});
      await page.screenshot({path:path.join(process.env.DIALOG_EVIDENCE,title+'-'+key+'.png')});
    }
  }
  try{
    await page.goto('http://fixture.test/#admissions/plans');
    await field.waitFor();
    await test({page,dlg,open,picture});
    assert.deepEqual(errors,[]);console.log('PASS',title);
  }catch(err){
    await picture('failed');console.error('FAIL',title,err.message.slice(0,420),errors);
    process.exitCode=1;
  }finally{await context.close()}
}
async function reachable(b){
  assert.ok(await b.evaluate(el=>{
    const r=el.getBoundingClientRect();
    return r.top>=0&&r.bottom<=innerHeight&&[r.top+2,r.bottom-2].every(y=>el.contains(document.elementFromPoint(r.x+r.width/2,y)));
  }),await b.innerText()+' 被底部导航或遮罩挡住');
}
(async()=>{
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||(process.platform==='win32'?'chrome':undefined)});
  try{
    for(const reselect of [false,true])for(const filtered of [true,false]){
      await check(browser,(reselect?'171-reselect-':'170-position-')+filtered,async({page,dlg,open,picture})=>{
        const row=name=>dlg.locator('.md-card').filter({has:page.getByRole('button',{name,exact:true})}).locator('.md-add');
        const submit=async()=>{await dlg.locator('.md-save').click();await page.locator('.rec-saved').waitFor()};
        await open('太原理工大学','109');
        for(const name of ['化学工程与工艺','信息与计算科学','材料科学与工程'])await row(name).click();
        await submit();
        if(filtered)await ui431.filter(page,'专业','工学');
        await open('太原理工大学','109');
        assert.equal(await row('信息与计算科学').count(),filtered?0:1);
        await row('化学工程与工艺').click();
        assert.equal(await row('材料科学与工程').innerText(),'专业3');
        await row('工程力学').click();
        await picture('restored');
        assert.equal(await row('工程力学').innerText(),'专业1');
        if(reselect){
          await row('化学工程与工艺').click();
          await picture('reselect');
          assert.equal(await row('化学工程与工艺').innerText(),'专业4');
          assert.equal(await row('材料科学与工程').innerText(),'专业3');
        }
        await submit();await page.reload();
        await page.locator('.ad-entry').first().waitFor();
        const order=await page.locator('.ad-entry-heading p').evaluateAll(ps=>ps.map(p=>p.textContent.split(' · ')[0]));
        const expected=['工程力学','信息与计算科学','材料科学与工程'];
        if(reselect)expected.push('化学工程与工艺');
        assert.deepEqual(order,expected);
        await page.locator('.ad-entry').first().getByRole('button',{name:'修改专业'}).click();
        for(const [i,name] of expected.entries())assert.equal(await row(name).innerText(),'专业'+(i+1));
      });
    }
    await check(browser,'171-manual',async({page,dlg,open,picture})=>{
      const a='经济学(数智经济与管理创新班)',b='大数据管理与应用',c='经济学类';
      const entries=page.locator('.ad-entry');
      const pick=name=>dlg.locator('.md-card').filter({has:page.getByRole('button',{name,exact:true})}).locator('.md-add');
      const commit=async()=>{await dlg.locator('.md-save').click();await page.locator('.rec-saved').waitFor()};
      await open('武汉大学','107');await pick(a).click();await commit();
      const form=page.locator('#ad-add-entry');
      await form.getByRole('searchbox',{name:'搜索院校'}).fill('武汉大学');
      await form.getByRole('combobox').first().selectOption({label:'武汉大学 · 湖北'});
      await form.getByRole('searchbox',{name:'搜索专业'}).fill('法学');
      await form.getByRole('combobox').last().selectOption({label:'法学（普通本科 · 030101K）'});
      await form.getByRole('textbox',{name:'专业组代码（核验后填写）'}).fill('107');
      await form.getByRole('textbox',{name:'核验笔记'}).fill('手动条目备注');
      await form.getByRole('button',{name:'加入当前方案'}).click();await entries.nth(1).waitFor();
      const law=await entries.nth(1).locator('.ad-entry-heading p').innerText();
      assert.match(law,/^法学/);
      await open('武汉大学','107');await pick(b).click();await commit();
      await open('武汉大学','107');
      await pick(a).click();await pick(c).click();await pick(a).click();
      assert.equal(await pick(b).innerText(),'专业3');
      assert.equal(await pick(a).innerText(),'专业4');
      await commit();await page.reload();await entries.nth(3).waitFor();await picture('saved');
      assert.deepEqual(await page.locator('.ad-entry-heading p').allInnerTexts(),[c,law,b,a]);
      assert.equal(await entries.nth(1).locator('[name=note]').inputValue(),'手动条目备注');
    });
    for(const existing of [false,true]){
      await check(browser,'168-mode-'+existing,async({page,dlg,picture})=>{
        if(existing){
          await page.fill('#ad-create-plan input','快捷加入演练');await page.click('#ad-create-plan button');
        }
        await ui431.priority(page,'专业');
        await page.locator('[data-rec-search]').fill('药学(中外合作办学)');
        const card=page.locator('.rec-card').filter({hasText:'武汉大学'}).filter({hasText:'213 组'});
        const before=await card.innerText();
        for(const value of ['色弱','色盲','奥克兰大学','80000','第4年','3+1','078'])assert.ok(before.includes(value),value);
        await card.getByText('查看计划与来源',{exact:true}).click();
        await card.locator('a[href*="aoff.whu.edu.cn"]').waitFor();
        await picture('proof');
        await card.getByRole('button',{name:'加入志愿表',exact:true}).click();
        await dlg.locator('.md-card').filter({hasText:'第4年'}).waitFor();
        assert.equal(await page.locator('.ad-entry').count(),0);
        await dlg.getByRole('button',{name:'专业1',exact:true}).waitFor();
        if(existing){
          await ui431.savePick(page,1);
          await page.locator('.ad-entry').filter({hasText:'药学(中外合作办学)'}).waitFor();
          assert.equal(await page.locator('.ad-entry').count(),1);
          await card.getByRole('button',{name:'已加入',exact:true,disabled:true}).waitFor();
        }else{
          await ui431.savePick(page,1);
          await page.locator('.ad-entry').filter({hasText:'药学(中外合作办学)'}).waitFor();
          assert.equal(await page.locator('.ad-entry').count(),1);
        }
      });
    }
    for(const [school,group,line,diff,rehearsal] of [['长沙理工大学','210',485,115,77],['宁夏大学','106',548,52,49]]){
      await check(browser,'162-'+group,async({page,dlg,open,picture})=>{
        await open(school,group);await picture('line');
        const lead=(await dlg.locator('.md-lead').first().innerText()).replace(/\s/g,'');
        assert.ok(lead.includes('组线+'+diff+'分'),lead);
        await dlg.getByRole('button',{name:'院校分析'}).click();
        const analysis=(await page.getByRole('dialog',{name:'院校分析'}).innerText()).replace(/\s/g,'');
        for(const label of ['投档线'+line+'分','组线分差+'+diff+'分','演练分差+'+rehearsal+'分'])assert.ok(analysis.includes(label),label);
      });
    }
    await check(browser,'166-scope',async({page,dlg,open,picture})=>{
      await ui431.filter(page,'专业','法学');
      await open('武汉大学','107');await picture('law');
      const header=(await dlg.locator('.md-school').innerText()).replace(/\s/g,'');
      assert.ok(header.includes('招生人数22')&&header.includes('当前匹配2'),header);
      assert.equal(await dlg.locator('.md-card').count(),1);
    });
    await check(browser,'167-discipline',async({page,dlg,open,picture})=>{
      await ui431.filter(page,'专业','经济学');
      await page.locator('[data-rec-search]').fill('武汉大学');
      const economic=page.locator('.rec-expand[data-group="107"]');
      assert.equal(await economic.count(),1,'经济学应包括有校方分类码的专业类和专业方向');
      assert.match(await economic.innerText(),/可填专业\(2\)/);
      await open('武汉大学','107');await picture('economics');
      assert.deepEqual((await dlg.locator('.md-name').allTextContents()).sort(),['经济学(数智经济与管理创新班)','经济学类']);
      assert.match((await dlg.locator('.md-school').innerText()).replace(/\s/g,''),/招生人数22当前匹配12人/);
    });
    await check(browser,'163-unknown',async({dlg,open,picture})=>{
      await open('长沙理工大学');await picture('types');
      const tabs=dlg.getByRole('tab'),names=await tabs.allTextContents();
      assert.equal(new Set(names).size,names.length);
      assert.match(names.join(' '),/普通类/);assert.match(names.join(' '),/中外合作/);
      assert.match(await dlg.locator('.md-school').innerText(),/匹配计划合计/);
      assert.doesNotMatch(await dlg.locator('.md-school').innerText(),/招生人数/);
      const cards=await dlg.locator('.md-card').allInnerTexts();
      assert.ok(cards.length>=2);
      for(const text of cards)assert.match(text,/选科要求.+(物理|不限|不提科目要求)/);
    },{province:'江西'});
    for(const offscreen of [false,true]){
      await check(browser,'309-feedback-'+offscreen,async({page,dlg,picture})=>{
        const hold=()=>page.evaluate(()=>{
          const api=GaojiuAdmissionsFacts,read=api.recommendationData;
          window.waiters=[];window.restoreHistoryReader=()=>{api.recommendationData=read};
          api.recommendationData=(p,y,...rest)=>y!=='2025'?read(p,y,...rest):
            new Promise((resolve,reject)=>window.waiters.push(()=>read(p,y,...rest).then(resolve,reject)));
        });
        const host=page.locator('.ad-recommend'),field=host.locator('[data-rec-search]');
        const prior=host.locator('.rf-rank-status[data-state="done"]');
        if(offscreen)await hold();
        await ui431.priority(page,'专业');
        if(!offscreen)await host.getByRole('combobox',{name:'搜索范围'}).selectOption('院校');
        await field.fill(offscreen?'计算机科学与技术':'武汉大学 213');
        await host.getByRole('combobox',{name:'排序',exact:true}).selectOption('优先去年同位次可录取');
        if(!offscreen)await prior.waitFor();
        const entry=offscreen?'cnu-2026-3d49500391-43-12':'whu-whu-plan-18-2026-da39a3-74';
        const row=page.locator('.rec-card[data-plan="'+entry+'"]');
        await row.getByRole('button',{name:'加入志愿表'}).click();
        await dlg.getByRole('button',{name:'专业1',exact:true}).waitFor();
        if(!offscreen)await hold();
        await dlg.getByRole('button',{name:'保存志愿',exact:true}).click();
        const saved=page.locator('.rec-saved');
        await saved.waitFor();
        await page.waitForFunction(n=>window.waiters.length>=n,offscreen?2:1);
        const before=await saved.innerText();
        assert.match(before,offscreen?/首都师范大学.*112 组/:/武汉大学.*213 组/);
        const link=saved.getByRole('button',{name:'查看志愿表'});
        await link.focus();await picture('before');
        await page.evaluate(()=>{
          window.restoreHistoryReader();
          return Promise.all(window.waiters.map(send=>send()));
        });
        await prior.waitFor();
        if(offscreen)assert.ok(!(await host.locator('.rec-card').evaluateAll(es=>es.slice(0,6).some(e=>e.dataset.plan==='cnu-2026-3d49500391-43-12'))));
        assert.equal(await saved.count(),1,'重排后保留一次反馈');
        assert.equal(await saved.innerText(),before);
        assert.equal(await link.evaluate(l=>l===document.activeElement),true,'查看入口保留焦点');
        await picture('after');await link.click();
        await page.locator('.vs-summary').waitFor();
        assert.match(await page.locator('.vs-sheet').innerText(),offscreen?/首都师范大学.*112/:/武汉大学.*213/);
        await page.goBack();await field.waitFor();await prior.waitFor();
        assert.equal(await saved.count(),0,'已确认反馈不重复播放');
      },{width:375});
    }
    await check(browser,'431-priority-retry',async({page,picture})=>{
      await page.evaluate(()=>{
        const api=GaojiuAdmissionsFacts,read=api.recommendationData;
        api.recommendationData=(p,y,...rest)=>{
          if(y!=='2025')return read(p,y,...rest);
          if(!window.historyRetry)return Promise.reject(new Error('fixture: offline'));
          return new Promise((resolve,reject)=>{window.releasePrior=()=>read(p,y,...rest).then(resolve,reject)});
        };
      });
      await page.locator('[data-rec-search]').fill('武汉大学 107');
      const order=page.getByRole('combobox',{name:'排序',exact:true});
      await order.selectOption('优先去年同位次可录取');
      await page.getByRole('combobox',{name:'推荐模式'}).selectOption('专业');
      const status=page.locator('.rf-rank-status');
      await status.locator('button').waitFor();assert.equal(await status.getAttribute('data-state'),'error');
      assert.equal(await page.locator('.rec-card').count(),4);
      await page.evaluate(()=>{window.historyRetry=true});
      await status.getByRole('button',{name:'重新读取'}).click();
      await page.waitForFunction(()=>typeof window.releasePrior==='function');
      assert.equal(await status.getAttribute('data-state'),'loading');
      await order.selectOption('招生人数从高到低');
      await page.locator('[data-rec-search]').fill('武汉大学 213');
      await page.evaluate(()=>window.releasePrior());
      const cards=page.locator('.rec-card');
      assert.equal(await cards.count(),1);assert.match(await cards.innerText(),/药学/);
      assert.equal(await order.inputValue(),'招生人数从高到低');
      assert.doesNotMatch(await status.innerText(),/上年/);
      await order.selectOption('优先去年同位次可录取');
      assert.equal(await status.getAttribute('data-state'),'done');
      await page.locator('[data-rec-search]').fill('武汉大学 107');
      assert.match(await cards.filter({hasText:'法学'}).innerText(),/上年位次 2614 名/);
      await picture('recovered');
    });
    await check(browser,'history-retry',async({page,dlg,open})=>{
      await page.evaluate(()=>{
        const api=GaojiuAdmissionsFacts,read=api.recommendationData;
        let first=true;
        api.recommendationData=(p,y,...rest)=>{
          if(y==='2025'&&first){first=false;return Promise.reject(new Error('fixture: offline'))}
          if(y==='2024')return new Promise((resolve,reject)=>{
            window.deliverHistory=()=>read(p,y,...rest).then(resolve,reject);
          });
          return read(p,y,...rest);
        };
      });
      await open('武汉大学','107');
      const status=dlg.locator('.md-history');
      await status.getByText(/2025 年查询失败/).waitFor();
      const states=y=>dlg.locator('.md-card .md-await[data-history-year="'+y+'"]');
      assert.equal(await dlg.locator('.md-card').count(),4);
      assert.deepEqual(await states(2025).allTextContents(),Array(4).fill('2025 年查询失败，可在列表末尾重试'));
      assert.deepEqual(await states(2024).allTextContents(),Array(4).fill('2024 年查询中…'));
      await dlg.locator('.md-card').filter({hasText:'法学'}).locator('.md-add').click();
      await dlg.getByRole('button',{name:'重试'}).click();
      const law=dlg.locator('.md-card').filter({hasText:'法学'});
      await law.locator('.md-year[data-year="2025"]').getByText(/2614名/).waitFor();
      assert.equal(await law.locator('.md-add').getAttribute('aria-pressed'),'true');
      assert.equal(await dlg.getByText(/2025 年查询失败/).count(),0);
      assert.equal(await status.getByRole('button',{name:'重试'}).count(),0);
      assert.equal(await dlg.getByRole('button',{name:'专业1',exact:true}).count(),1);
      await dlg.getByRole('tab',{name:/213/}).click();
      await page.evaluate(()=>window.deliverHistory());
      await dlg.getByText(/同省同科类的历史参考包括同名专业，也含经核实的更名/).waitFor();
      assert.equal(await dlg.locator('.md-card').count(),1);
      assert.doesNotMatch(await dlg.locator('.md-list').innerText(),/法学|2614名|1958名/);
      assert.ok(await dlg.locator('.md-save').isDisabled());
    });
    for(const nested of ['clean','dirty','confirm','details']){
      await check(browser,'165-navigation-'+nested,async({page,dlg,open})=>{
        await page.goto('http://fixture.test/#home');
        await page.locator('#portalApp').waitFor();
        await page.goto('http://fixture.test/#admissions/plans');
        await open('武汉大学','213');
        if(nested!=='clean')await dlg.locator('.md-add').click();
        if(nested==='confirm')await dlg.locator('.md-close').click();
        if(nested==='details')await dlg.getByRole('button',{name:'院校详情'}).click();
        await page.goBack();await page.waitForURL('**/#home');
        await page.locator('#admissionsApp').waitFor({state:'hidden'});
        assert.equal(await page.locator('#admissionsApp dialog[open]').count(),0,'离开路由不能留下原生弹窗');
        assert.notEqual(await page.evaluate(()=>getComputedStyle(document.documentElement).overflow),'hidden');
        await page.locator('a[href="#my"]:visible').first().click();
        await page.waitForURL('**/#my');
        await page.goto('http://fixture.test/#admissions/plans');await page.locator('[data-rec-search]').waitFor();
        assert.equal(await page.locator('.ad-entry').count(),0);
        await open('武汉大学','213');assert.ok(await dlg.locator('.md-save').isDisabled());
      });
    }
    for(const [width,height] of [[480,320],[568,320],[740,360]]){
      await check(browser,'164-'+width,async({page,dlg,open,picture})=>{
        await open('武汉大学','107');
        for(const name of ['经济学(数智经济与管理创新班)','法学'])await dlg.locator('.md-card').filter({hasText:name}).locator('.md-add').click();
        await dlg.locator('.md-save').click();
        const review=page.locator('.rec-saved button');
        await review.waitFor();await picture('saved');await reachable(review);await review.click();
        const edit=page.locator('.vs-main .vs-row').first().getByRole('button',{name:'修改专业'});
        await edit.waitFor();
        await picture('list');await reachable(edit);
        await edit.click();await dlg.waitFor();assert.equal(await dlg.locator('.md-add[aria-pressed=true]').count(),2);
      },{width,height});
    }
    await require('./source-targets.cjs')(browser,{output:process.env.TARGET_EVIDENCE});
    await require('./sheet-counts.cjs')({output:process.env.COUNT_EVIDENCE});
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
