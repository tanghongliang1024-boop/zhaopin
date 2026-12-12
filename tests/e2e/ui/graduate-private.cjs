const assert = require('node:assert/strict');

// Intercept the account transport only. Forms, guards, local scope and the public data are production modules.
async function checkPrivate(page,base){
  await page.route('**/account-service.js*',r=>r.fulfill({contentType:'text/javascript',body:`
    (() => {
      const people=new Set(); let owner='alpha', fail=false, held=null, waitForEvidence=false;
      const store=new Map(), queued=[];
      const empty=()=>({revision:0,applications:[],outcome:null,statsConsent:false,firstIntent:null,growthLink:null});
      const state=()=>store.get(owner)||empty();
      const account={user:()=>owner?{id:owner,email:owner+'@example.test'}:null,ready:async()=>{},subscribe:fn=>{people.add(fn);return()=>people.delete(fn)},
        readChoices:async()=>[],growthV2Rpc:async(name,p)=>{
          if(name!=='get_growth_snapshot_v2')throw Error('unexpected growth RPC');
          const revision=p.p_revision;
          const r={revision,schemaVersion:2,savedAt:'2026-12-01',eventType:'profile.save',snapshot:{workspace:{
            profile:{education:'college',goals:[{careerId:'electrical-automation'}]},assessment:{suggestions:[
              {careerId:'electrical-automation',requirementId:'electrical-drawing',templateKey:'electrical-automation:electrical-drawing:job-search',title:'说明现场识图职责'}]},evidence:[
              {title:'仅目标版本'+revision,links:[{careerId:'electrical-automation'}]}]}}};
          if(waitForEvidence){waitForEvidence=false;return new Promise(resolve=>{held=()=>resolve(r)});}return r;
        },graduateRpc:async(name,p)=>{
          if(name==='list_job_growth_choices_v3')return [4,5].map(revision=>({revision,careerId:'electrical-automation'}));
          if(name==='read_job_metrics_v3')return {month:p.p_month,state:'observing',groups:[],correctionRate:{status:'ok',numerator:1,denominator:4}};
          if(name==='read_job_workspace_v3')return structuredClone(state());
          const c=p.p_command;
          if(name!=='mutate_job_workspace_v3')throw Error('unsupported fixture call');
          queued.push({id:p.p_command_id,type:c.type});
          if(fail){fail=false;throw Error('offline');}
          const next=structuredClone(state()); next.revision++;
          if(c.type==='application.add')next.applications=[{id:'application1',jobId:c.jobId,batch:c.batch,attempt:1,stage:'待投递'}];
          if(c.type==='application.update'){Object.assign(next.applications[0],{stage:c.stage,reason:c.reason,interviewAt:c.interviewAt,
            snapshot:{applicationTermsRetained:false,version:'v1',terms:{location:'历史页保留的地点',requirements:[
              {id:'source-conditions',quote:'请核对用人单位原文的学历、专业、经验及其他适用条件。',conditions:[]},
              {id:'shift',quote:'须轮班',conditions:[]}
            ]}}});}
          if(c.type==='outcome.save')next.outcome={status:c.status,workRegion:c.workRegion};
          if(c.type==='outcome.withdraw')next.outcome=null;
          if(c.type==='consent.stats')next.statsConsent=c.enabled;
          if(c.type==='consent.growth')next.growthLink=c.enabled===false?null:{revision:c.revision,careerId:c.careerId};
          store.set(owner,next);return structuredClone(next);
        }};
      window.GaojiuAccount=account;
      window.privateFixture={revokeElsewhere:()=>{const next=structuredClone(state());next.growthLink=null;next.revision++;store.set(owner,next);},hold:()=>waitForEvidence=true,held:()=>!!held,release:()=>held(),switch:id=>{owner=id;for(const cb of people)cb(account.user())},fail:()=>fail=true,queued:()=>queued};
    })();
    `}));
  await page.goto(base+'/graduate.html');
  await page.locator('#v3-outcome').waitFor();
  await page.evaluate(()=>window.privateFixture.switch(null));
  await page.locator('[data-job-id]').first().getByRole('button',{name:'查看岗位'}).click();
  await page.locator('#v3-detail').getByRole('button',{name:'加入待投递'}).click();
  await page.locator('#accountDialog[open]').waitFor();
  await page.evaluate(()=>window.privateFixture.switch('alpha'));
  await page.locator('#v3-outcome').waitFor();
  assert.equal(await page.locator('#accountDialog[open]').count(),0,'登录后应返回原岗位确认');
  assert.equal(await page.locator('#v3-applications article').count(),0,'登录本身不能创建投递');
  assert.match(await page.locator('#v3-message').innerText(),/确认/);
  await page.locator('#v3-detail').getByRole('button',{name:'加入待投递'}).click();
  const app=page.locator('#v3-applications article').first();
  await app.waitFor();await app.getByLabel('投递阶段').selectOption('面试');
  await app.getByLabel('选岗理由').fill('甲的私人理由');
  await app.getByRole('button',{name:'保存进度'}).click();
  await app.getByText('申请时的依据').click();
  await app.getByText('申请时条款未留存',{exact:true}).waitFor({timeout:2000});
  await app.getByText('历史页保留的地点').waitFor();
  assert.deepEqual(await app.locator('dt').filter({hasText:'招聘条件'}).evaluateAll(ns=>ns.map(n=>n.nextElementSibling.textContent)),['须轮班']);
  await app.getByText('核对提示',{exact:true}).waitFor({timeout:2000});
  await page.locator('#v3-outcome').getByLabel('去向状态').selectOption('employed');
  await page.locator('#v3-outcome').getByLabel('实际工作地').selectOption('430100');
  await page.evaluate(()=>window.privateFixture.fail());
  await page.getByRole('button',{name:'保存去向'}).click();
  await page.getByRole('button',{name:'重试未同步操作'}).waitFor();
  assert.match(await page.locator('#v3-message').innerText(),/未同步/);
  await page.getByRole('button',{name:'重试未同步操作'}).click();
  await page.getByRole('button',{name:'撤回去向',exact:true}).click();
  await page.getByRole('button',{name:'确认撤回去向'}).click();
  await page.waitForFunction(()=>!document.querySelector('[data-withdraw]'));
  const ids=await page.evaluate(()=>window.privateFixture.queued().filter(x=>x.type==='outcome.save').map(x=>x.id));
  assert.equal(ids.length,2);assert.equal(ids[0],ids[1]);
  await page.locator('[data-job-id="zime-10411-1"]').getByRole('button',{name:'查看岗位'}).click();
  await page.getByRole('button',{name:'选择档案版本'}).click();
  await page.locator('#v3-choice').selectOption('0');
  await page.evaluate(()=>window.privateFixture.hold());
  await page.getByRole('button',{name:'确认带入所选档案'}).click();
  await page.waitForFunction(()=>window.privateFixture.held());
  await page.locator('#v3-choice').selectOption('1');
  await page.getByRole('button',{name:'确认带入所选档案'}).click();
  await page.locator('#v3-detail').getByText('本人材料 · 仅目标版本5').waitFor();
  assert.equal(await page.locator('#v3-detail [data-task]').count(),0,'只有未知信息时不应建议任务');
  await page.locator('#v3-detail [data-fact="electrical-drawing"]').selectOption('false');
  await page.getByRole('button',{name:'重新核对'}).click();
  assert.equal(await page.locator('#v3-detail [data-task]').getAttribute('data-task',{timeout:2000}),'electrical-automation:electrical-drawing:job-search');
  await page.evaluate(()=>window.privateFixture.release());
  assert.ok(!(await page.locator('#v3-detail').innerText()).includes('仅目标版本4'));
  await page.evaluate(()=>{window.dispatchEvent(new Event('blur'));window.privateFixture.revokeElsewhere();window.dispatchEvent(new Event('focus'));});
  await page.waitForFunction(()=>!document.querySelector('#v3-revoke, [data-revoke]')&&!document.querySelector('#v3-detail').textContent.includes('仅目标版本5'),{},{timeout:2000});
  await page.getByRole('button',{name:'选择档案版本'}).click();
  await page.locator('#v3-choice').selectOption('1');
  await page.getByRole('button',{name:'确认带入所选档案'}).click();
  await page.locator('#v3-detail').getByText('本人材料 · 仅目标版本5').waitFor();
  await page.getByRole('button',{name:'撤回档案授权'}).click();
  assert.ok(!(await page.locator('#v3-detail').innerText()).includes('仅目标版本5'));
  await page.getByText('运营月报',{exact:true}).click();
  await page.getByRole('button',{name:'读取授权月报'}).click();
  await page.locator('[data-coverage-report]').waitFor({timeout:2000});
  assert.equal(await page.locator('[data-career-coverage] tbody tr').count(),80);
  assert.equal(await page.locator('[data-region-coverage] tbody tr').count(),42);
  assert.match(await page.locator('[data-coverage-report]').innerText(),/3,360|3360/);
  await page.getByText('岗位纠错率 · 1 / 4（25%）').waitFor({timeout:2000});
  await page.getByText('运营月报',{exact:true}).click();
  await page.getByText('运营月报',{exact:true}).click();
  assert.equal(await page.locator('[data-coverage-report]').count(),0,'重开月报必须重新读取');
  await page.getByRole('button',{name:'同意参与统计'}).click();
  await page.locator('#v3-outcome').getByLabel('去向状态').selectOption('seeking');
  await page.getByRole('button',{name:'保存去向'}).click();
  await page.getByText('运营月报',{exact:true}).click();
  await page.getByRole('button',{name:'读取授权月报'}).click();
  await page.locator('[data-coverage-report]').waitFor();
  await page.getByRole('button',{name:'撤回去向',exact:true}).click();
  await page.getByRole('button',{name:'确认撤回去向'}).click();
  await page.waitForFunction(()=>!document.querySelector('[data-withdraw]'));
  assert.equal(await page.locator('[data-coverage-report]').count(),0,'撤回成功后仍保留旧汇总');
  await app.getByRole('button',{name:'在比较表查看'}).click();
  assert.ok(await page.locator('#v3-compare tbody').count());
  await page.evaluate(()=>window.privateFixture.switch('beta'));
  assert.equal(await page.locator('#v3-compare tbody').count(),0,'旧账号的投递选择残留在比较列表');
  await page.locator('#v3-outcome').waitFor();assert.equal(await app.count(),0);
  assert.ok(!(await page.locator('#v3-personal').innerText()).includes('甲的私人理由'));
  console.log('Graduate UI fixture: application updates, missing historical terms, idempotent offline retry, withdrawal and account switch passed.');
}
module.exports={checkPrivate};
