'use strict';
// Synthetic visitor. No account or API writes. The expected examples are frozen independently in the test log.
const {chromium}=require('playwright');
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {FILTER_SITE:site,FILTER_EVIDENCE:dest,FILTER_CASES:target}=process.env;
if(site)assert.ok(['https://139.199.78.12/zhaopin/','https://tanghongliang1024-boop.github.io/zhaopin/'].includes(site));
const base=site||'http://filter.localhost/';
const profile={province:'湖南',year:'2026',batch:'本科批',examType:'普通类',track:'新高考选科',subjects:['物理','化学','生物'],score:'600',rank:'18876',scoreMode:'estimate'};
const role=(p,type,name)=>p.getByRole(type,{name,exact:typeof name==='string'});
const btn=(p,name)=>role(p,'button',name);
const select=(p,name)=>role(p,'combobox',name);
const click=async(p,n)=>{const b=btn(p,n);assert.equal(await b.count(),1,'唯一入口 '+n);await b.click()};
const tick=async(p,n)=>{const c=role(p,'checkbox',n);assert.equal(await c.count(),1,'唯一条件 '+n);await c.check();assert.ok(await c.isChecked())};
const has=async(l,re)=>assert.match(await l.innerText(),re);
async function run(browser,width,test,fn){
 const ctx=await browser.newContext({viewport:{width,height:width===1280?850:width===375?812:640},serviceWorkers:'block',reducedMotion:'reduce'});
 const page=await ctx.newPage(),errors=[];
 page.setDefaultTimeout(site?50000:4800);
 page.on('pageerror',e=>errors.push(e.message));
 page.on('requestfailed',r=>{if(r.isNavigationRequest())errors.push(r.failure()?.errorText)});
 page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
 await page.route('**/*',r=>{
   const req=r.request(),u=new URL(req.url());
   if(!u.href.startsWith(base)||!['GET','HEAD'].includes(req.method())){errors.push(req.method()+' '+u.origin);return r.abort()}
   if(site)return r.continue();
   const file=path.join(width===1280?'.':'dist',u.pathname.slice(1)||'index.html');
   return fs.existsSync(file)&&fs.statSync(file).isFile()?r.fulfill({path:file}):r.abort();
 });
 const shot=async label=>{if(dest){fs.mkdirSync(dest,{recursive:true});await page.screenshot({path:path.join(dest,[width,test,label].join('-')+'.png')})}};
 const field=page.locator('[data-rec-search]'),host=page.locator('.ad-recommend'),cards=host.locator('article.rec-card');
 const find=(s,g)=>cards.filter({hasText:s}).filter({hasText:g+' 组'});
 const inspect=async()=>{
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'无整页横向溢出');
  const over=await page.locator('.rf-main button,.rf-main select,.rf-main input,.rf-panel[open] footer button,.rf-panel[open] [role=tab]').evaluateAll(es=>es.flatMap(e=>{
    const r=e.getBoundingClientRect();if(!r.width)return [];
    return r.x<-.5||r.right>innerWidth+.5||r.height<30||e.tagName==='BUTTON'&&e.scrollWidth>e.clientWidth+1?[e.outerHTML.slice(0,110)]:[]
  }));
  assert.deepEqual(over,[],'操作按钮无裁切');
 };
 const open=async (label,name=label+'筛选')=>{await click(host,label);const pane=role(page,'dialog',name);await pane.waitFor();await inspect();return pane};
 const accept=async pane=>{await click(pane,'确定');await pane.waitFor({state:'detached'});await inspect()};
 const mode=async value=>{const el=select(host,'推荐模式');assert.equal(await el.count(),1,'模式下拉');await el.selectOption(value);await inspect()};
 const all=async()=>{await host.locator('[data-band="全部"]').click()};
 const q=async value=>{await field.fill(value);await field.press('Enter')};
 const ready=async()=>{await field.waitFor();await inspect()};
 const visit=async(patch={})=>{
   await page.addInitScript(({base,p})=>{if(!location.href.startsWith(base))return;
     const k='gaojiu:admissions-profile:1';if(!localStorage.getItem(k))localStorage.setItem(k,JSON.stringify(p));
   },{base,p:{...profile,...patch}});
   await page.goto(base+'#admissions/plans',{waitUntil:'domcontentloaded'});await ready();
 };
 const total=host.locator('.rec-total'),picker=role(page,'dialog','可填专业');
 try{
   await fn({page,host,field,cards,find,total,picker,inspect,open,accept,mode,all,q,ready,visit,shot});
   await inspect();assert.deepEqual(errors,[]);
   console.log('PASS',width,test,base);
 }catch(err){await shot('failed').catch(()=>{});console.error('FAIL',width,test,err.message,errors);throw err}
 finally{await ctx.close()}
}
const cases={
 async restriction({host,field,visit,mode,open,accept,cards,shot}){
  await visit();await mode('专业');await select(host,'搜索范围').selectOption('院校');
  await field.fill('武汉大学 213');
  for(const key of ['不看色弱','不看色盲']){
   assert.equal(await cards.count(),1);
   await has(cards,/色弱、色盲不录/);const p=await open('类型');await tick(p,key);await accept(p);
   assert.equal(await cards.count(),0,key+' 不得保留明确不录的药学');await click(host,'移除 '+key);
  }
  const p=await open('类型');await tick(p,'不看语种要求');await accept(p);
  assert.equal(await cards.count(),1,'入学后第一外语不是报考语种限制');await shot('preserved');
 },
 async teacher({host,visit,field,mode,open,accept,cards,shot}){
  await visit({province:'湖北',rank:''});await mode('专业');await select(host,'搜索范围').selectOption('院校');
  await field.fill('广西民族大学');
  const parent=await open('类型');await tick(parent,'师范');await accept(parent);
  const target='invschool-aca64bdd1bf6dbe2-11';
  assert.equal(await host.locator('[data-plan="'+target+'"]').count(),1,'招考方向师范类');
  for(const c of await cards.allInnerTexts())assert.match(c,/数学与应用数学|师范/);await shot('matched');
  const p=await open('类型');await click(p,'清空已选');await tick(p,'不看师范');await accept(p);
  if(await btn(host,'显示更多').count())await click(host,'显示更多');
  assert.equal(await btn(host,'显示更多').count(),0);assert.equal(await host.locator('[data-plan="'+target+'"]').count(),0);
 },
 async language({host,visit,mode,field,open,accept,cards,shot}){
  await visit({province:'湖北',rank:'',subjects:['历史','化学','生物']});
  await mode('专业');await select(host,'搜索范围').selectOption('院校');await field.fill('宜春学院');
  const target=host.locator('[data-plan="invschool-421c0f395b8a5b9c-2"]');
  const expand=async()=>{for(let i=0;i<8&&await btn(host,'显示更多').count();i++)await click(host,'显示更多');assert.equal(await btn(host,'显示更多').count(),0)};
  await expand();assert.equal(await target.count(),1);await has(target,/法语/);
  const p=await open('类型');await tick(p,'不看语种要求');await accept(p);await expand();
  assert.equal(await target.count(),0,'法语有英语语种要求');assert.ok(await cards.count());await shot('excluded');
 },
 async chips({page,host,visit,open,accept,total,shot}){
  await visit();
  const p=await open('专业');await tick(p,'法学');await role(p,'tab','具体专业').click();
  await p.getByRole('searchbox').fill('法学');await tick(p,'法学');await accept(p);
  const list=host.locator('.rf-remove');assert.equal(await list.count(),2);
  const text=await list.allInnerTexts();assert.deepEqual(text,['学科门类 法学','具体专业 法学']);
  await has(total,/7 条计划/);await shot('distinct');await click(host,'移除 具体专业 法学');
  await has(total,/18 条计划/);assert.equal(await list.count(),1);
  await click(host,'重置');await select(host,'排序').selectOption('招生人数从高到低');
  const visible=host.locator('.rf-rank-status');await has(visible,/整组招生人数从高到低/);
  assert.ok(await visible.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1));
  await select(host,'排序').selectOption('招生人数从低到高');await has(visible,/整组招生人数从低到高/);
  const sort=select(host,'排序');
  const fits=()=>sort.evaluate(field=>{
   const style=getComputedStyle(field),canvas=document.createElement('canvas').getContext('2d');
   canvas.font=[style.fontWeight,style.fontSize,style.fontFamily].join(' ');
   const pixels=canvas.measureText(field.selectedOptions[0].text).width+parseFloat(style.paddingLeft)+parseFloat(style.paddingRight)+22;
   return {text:field.selectedOptions[0].text,pixels,actual:field.clientWidth};
  });
  const measure=await fits();assert.ok(measure.pixels<=measure.actual,'排序需要完整可见 '+JSON.stringify(measure));
  await sort.scrollIntoViewIfNeeded();await shot('selected-control');
  await visible.scrollIntoViewIfNeeded();await shot('sort-order');
 },
 async savedOrder({page,host,visit,mode,field,picker,cards,shot}){
  await visit();await mode('专业');await select(host,'搜索范围').selectOption('院校');await field.fill('武汉大学 213');
  await select(host,'排序').selectOption('优先去年同位次可录取');
  const loaded=host.locator('.rf-rank-status[data-state="done"]');await loaded.waitFor();
  await click(cards,'加入志愿表');await picker.waitFor();await click(picker,'保存志愿');
  await picker.waitFor({state:'detached'});await loaded.waitFor();
  assert.equal(await host.locator('.rec-saved').count(),1,'历史缓存返回不得抹掉反馈');
  await has(cards,/已加入/);await shot('after-ranking');await click(host,'查看志愿表');
  await page.locator('.vs-summary').waitFor();await has(page.locator('.vs-sheet'),/武汉大学.*213/);
 },
 async pinpoint({picker,q,find,visit,shot}){
  await visit();const open=async(input,g)=>{
    await q(input);await find('武汉大学',g).locator('.rec-expand').click();await picker.waitFor();
    return picker.locator('.md-tab').evaluateAll(list=>list.map(x=>x.dataset.group));
  };
  assert.deepEqual(await open('武汉大学 107','107'),['107']);await shot('targeted');await click(picker,'关闭');
  assert.deepEqual(await open('4201 第213组','213'),['213']);await click(picker,'关闭');
  const tabs=await open('武汉大学','107');
  assert.ok(tabs.includes('213')&&tabs.includes('107')&&tabs.includes('317')&&tabs.includes('318'),tabs.join(' '));await shot('all');
 },
 async previous({host,mode,q,visit,cards,shot}){
  await visit();await mode('专业');const order=select(host,'排序');
  await order.selectOption('优先去年同位次可录取');await host.locator('.rf-rank-status[data-state="done"]').waitFor();
  for(const [name,id,rank,higher] of [['人工智能','cnu-2026-3d49500391-43-10',15860,false],['建筑学','invschool-4a3bbb627fc4f03c-20',110693,true]]){
    await q(name);const row=host.locator('.rec-card[data-plan="'+id+'"]');
    for(let k=0;k<16&&!await row.count()&&await btn(host,'显示更多').count();k++)await click(host,'显示更多');
    assert.equal(await row.count(),1);await row.locator('.score-year[data-year="2025"]').filter({hasText:'掌上高考'}).waitFor();
    await has(row,new RegExp('上年位次 '+rank+' 名 · 本人位次'+(higher?'达到':'低于')+'上年参考线'));
    const ranks=(await cards.allInnerTexts()).map(t=>t.includes('本人位次达到')?0:t.includes('本人位次低于')?1:2);
    assert.deepEqual(ranks,[...ranks].sort());await row.scrollIntoViewIfNeeded();await shot('verified-'+rank);
  }
  await q('化学类');const changed=host.locator('article[data-plan="univ-4114010108-2026-18-11"]');
  for(let k=0;k<16&&!await changed.count()&&await btn(host,'显示更多').count();k++)await click(host,'显示更多');
  await changed.locator('.score-year[data-year="2025"]').filter({hasText:'东山校区'}).waitFor();
  await has(changed,/上年位次待核/);
  await mode('院校');
  assert.match(await order.locator('option[value="招生人数从高到低"]').innerText(),/整组/);
  await mode('专业');
  assert.match(await order.locator('option[value="招生人数从高到低"]').innerText(),/专业/);
 },
 async scope({page,visit,q,host,mode,field,total,cards,shot,ready}){
  await visit();await q('武汉大学 213');assert.equal(await cards.count(),1);
  await mode('专业');assert.equal(await field.inputValue(),'武汉大学 213','切换结果展示保留生效中的院校约束');
  assert.equal(await select(host,'搜索范围').inputValue(),'院校');await has(total,/1 条计划/);
  await has(cards.first(),/药学/);await shot('kept-school');
  await select(host,'搜索范围').selectOption('专业');await q('计算机科学与技术');
  const before=await total.innerText();await mode('院校');
  assert.equal(await field.inputValue(),'计算机科学与技术');assert.equal(await select(host,'搜索范围').inputValue(),'专业');
  assert.equal((await total.innerText()).split('，')[0],before.split('，')[0]);
  await page.reload({waitUntil:'domcontentloaded'});await ready();
  assert.equal(await field.inputValue(),'计算机科学与技术');
  await select(host,'搜索范围').selectOption('院校');assert.equal(await field.inputValue(),'武汉大学 213');assert.equal(await cards.count(),1);
 },
 async labels({page,visit,q,host,find,picker,shot}){
  await visit();await q('广西大学 109');const guangxi=find('广西大学','109');await guangxi.locator('.rec-expand').click();
  const cs=picker.locator('.md-card').filter({has:page.locator('.md-name').filter({hasText:'计算机科学与技术'})});
  await cs.waitFor();await has(cs.locator('.md-major-tier'),/^专业 冲$/);
  await has(cs.locator('.md-band'),/^组线 稳$/);await shot('tiers');
  await click(picker,'关闭');await q('武汉大学 107');await find('武汉大学','107').locator('.rec-expand').click();
  const law=picker.locator('.md-card').filter({has:page.locator('.md-name').filter({hasText:'法学'})});
  await has(law.locator('.md-major-tier'),/^专业待核$/);await has(law.locator('.md-band'),/^组线 高风险$/);
  await shot('pending');
 },
 async employment({host,mode,visit,open,accept,q,total,cards,shot}){
  await visit();await mode('专业');await q('计算机科学与技术');const plans=async()=>{
   for(let k=0;k<12&&await btn(host,'显示更多').count();k++)await click(host,'显示更多');
   assert.equal(await btn(host,'显示更多').count(),0);
   return cards.evaluateAll(es=>es.map(e=>e.dataset.plan).sort());
  };
  const found=await plans(),broad=['scut-hn-26-023','scut-hn-26-024','scut-hn-26-047'];
  assert.equal(found.length,47);for(const id of broad)assert.ok(found.includes(id));
  const p=await open('就业');await role(p,'tab','职业库').click();await p.getByRole('searchbox').fill('软件');
  await tick(p,'软件开发');await role(p,'tab','行业方向').click();await tick(p,'软件和信息技术服务业');await shot('occupations');await accept(p);
  await has(total,/44 条计划/);assert.deepEqual(await plans(),found.filter(id=>!broad.includes(id)));
  await q('临床医学');assert.equal(await cards.count(),0);
  const panel=await open('就业');await click(panel,'清空已选');await accept(panel);assert.ok(await cards.count());
 },
 async intent({page,host,visit,open,accept,total,q,shot,cards}){
  await visit();let p=await open('意向','填报意向');await tick(p,'长沙市');await accept(p);
  const old=await total.innerText();assert.match(old,/共 [1-9]\d* 所院校/);
  p=await open('院校');await tick(p,'湖南');await accept(p);
  assert.equal(await total.innerText(),old);for(const meta of await cards.locator('.rec-meta').allInnerTexts())assert.match(meta,/长沙市/);
  p=await open('院校');await click(p,'清空已选');await tick(p,'湖北');await accept(p);
  await has(total,/未匹配/);assert.equal(await cards.count(),0);await shot('incompatible');
  await click(host,'移除 意向城市 长沙市');await q('武汉大学 107');assert.equal(await cards.count(),1);
  p=await open('意向','填报意向');await role(p,'tab','意向专业').click();await p.getByRole('searchbox').fill('法学');await tick(p,'法学');await accept(p);
  p=await open('专业');await tick(p,'法学');await accept(p);await has(total,/1 条计划/);await shot('aligned');
  await cards.locator('.rec-expand').click();const box=role(page,'dialog','可填专业');
  await box.waitFor();assert.deepEqual(await box.locator('.md-name').allTextContents(),['法学']);
  assert.equal(await box.locator('.md-tab').count(),1,'弹窗遵守筛选');await click(box,'关闭');
  await click(host,'重置');assert.ok((await cards.count())>1);
 },
 async tuition({page,host,visit,open,accept,mode,cards,q,total,shot}){
  await visit();await mode('专业');await q('药学');let p=await open('类型');
  await tick(p,'中外合作办学');await tick(p,'化学');await accept(p);await has(total,/[1-9]\d* 条计划/);
  const n=await total.innerText();p=await open('类型');await tick(p,'不看中外合作');await accept(p);await has(total,/未匹配/);
  await click(host,'移除 不看中外合作');assert.equal(await total.innerText(),n);
  p=await open('类型');await click(p,'清空已选');
  await p.getByLabel('最低学费',{exact:true}).fill('9000');await p.getByLabel('最高学费',{exact:true}).fill('5000');
  await click(p,'确定');await has(p.getByRole('alert'),/最低学费/);await shot('validation');
  await p.getByLabel('最低学费',{exact:true}).fill('0');await accept(p);await q('');
  assert.ok(await cards.count());for(const text of await cards.allInnerTexts()){
   const fee=text.match(/学费\/学制\s*(\d+)/);assert.ok(fee&&Number(fee[1])<=5000);
  }
  await page.reload();await host.locator('[data-rec-search]').waitFor();p=await open('类型');
  assert.equal(await p.getByLabel('最高学费',{exact:true}).inputValue(),'5000');await click(p,'清空已选');await accept(p);
  assert.equal(await host.locator('.rf-remove').count(),0);
 },
 async order({host,mode,visit,cards,shot,field,page,ready}){
  await visit();const sort=select(host,'排序');
  for(const v of ['院校','专业']){
   await mode(v);
   for(const [sortName,dir] of [['招生人数从低到高',1],['招生人数从高到低',-1]]){
    await sort.selectOption(sortName);await click(host,'显示更多');
    const texts=await cards.allInnerTexts();
    const nums=texts.map(t=>Number(t.match(v==='院校'?/(?:年招生|匹配计划合计)\s*(\d+)\s*人/:/专业计划\s*(\d+)\s*人/)?.[1]));
    assert.ok(nums.length>=10&&nums.every(x=>x>0));assert.deepEqual(nums,[...nums].sort((a,b)=>dir*(a-b)));
   }
  }
  await field.fill('计算机');await sort.selectOption('优先去年同位次可录取');
  await host.locator('.rf-rank-status[data-state="done"]').waitFor();await has(cards.first(),/上年位次/);await shot('rank');
  await mode('院校');await click(host,'重置');await field.fill('武汉大学');await page.evaluate(()=>{const k='gaojiu:admissions-profile:1';localStorage.setItem(k,JSON.stringify({...JSON.parse(localStorage.getItem(k)),score:'610',rank:''}))});
  await page.reload({waitUntil:'domcontentloaded'});await ready();assert.equal(await field.inputValue(),'','分数变更后未带入旧查询');
 },
 async choose({page,host,visit,mode,field,find,picker,shot,ready}){
  await visit();await mode('专业');
  const key='gaojiu:admissions-plans:1';
  const book=()=>page.evaluate(k=>JSON.parse(GaojiuChoices.getItem(k)),key);
  const entries=async()=>{const s=await book();return s?Object.values(s.plans[s.activeId].entries).filter(Boolean).sort((a,b)=>a.order-b.order):[]};
  for(const [i,query] of ['法学','大数据管理与应用'].entries()){
   const original=await book();await field.fill(query);
   const card=find('武汉大学','107').filter({hasText:'专业计划'});
   if(!i){assert.equal(await card.count(),0,'首屏之外的计划');await click(host,'显示更多')}
   assert.equal(await card.count(),1,'武汉大学 107 组目标唯一');await click(card,'加入志愿表');await picker.waitFor();
   assert.deepEqual(await book(),original,'点击加入只预选不入库');
   const selected=btn(picker,'专业'+(i+1));assert.equal(await selected.count(),1);
   await shot('selected-'+i);await click(picker,'关闭');await click(role(page,'dialog','提示'),'取消');await picker.waitFor({state:'detached'});
   assert.deepEqual(await book(),original,'放弃未提交草稿不得改表');
   await click(card,'加入志愿表');await picker.waitFor();await click(picker,'保存志愿');await ready();await btn(card,'已加入').waitFor();
   assert.equal(await field.inputValue(),query);
   assert.deepEqual((await entries()).map(e=>e.planMajor),['法学','大数据管理与应用'].slice(0,i+1));
   await click(card,'查看志愿表');await page.locator('.vs-summary').waitFor();await shot('sheet-'+i);
   await has(page.locator('.vs-sheet'),/武汉大学/);await page.goBack();await ready();assert.equal(await field.inputValue(),query);
  }
  await page.reload({waitUntil:'domcontentloaded'});await ready();assert.equal(await field.inputValue(),'大数据管理与应用');assert.equal((await entries()).length,2);
 },
 async search({page,host,field,cards,find,visit,q,mode,ready,shot}){
  await visit();await q('4201 213');assert.equal(await find('武汉大学','213').count(),1,'院校代码加专业组');
  await q('武汉大学 213');assert.equal(await cards.count(),1);
  await q('武汉大学');await click(host,'显示更多');const n=await cards.count();assert.ok(n>6);
  await mode('院校');assert.equal(await field.inputValue(),'武汉大学');assert.equal(await cards.count(),n);
  await mode('专业');assert.equal(await field.inputValue(),'武汉大学');await select(host,'搜索范围').selectOption('专业');
  await q('大数据管理与应用');await mode('院校');assert.equal(await field.inputValue(),'大数据管理与应用');
  await select(host,'搜索范围').selectOption('院校');assert.equal(await field.inputValue(),'武汉大学');
  await select(host,'搜索范围').selectOption('专业');assert.equal(await field.inputValue(),'大数据管理与应用');
  assert.equal(await select(host,'推荐模式').inputValue(),'院校');await q('法学');
  await select(host,'搜索范围').selectOption('院校');await q('武汉大学 213');await select(host,'排序').selectOption('招生人数从高到低');
  await page.reload({waitUntil:'domcontentloaded'});await ready();assert.equal(await field.inputValue(),'武汉大学 213');
  assert.equal(await select(host,'排序').inputValue(),'招生人数从高到低');assert.equal(await cards.count(),1);
  await select(host,'搜索范围').selectOption('专业');assert.equal(await field.inputValue(),'法学');
  await click(host,'重置');assert.equal(await field.inputValue(),'');await click(host,'显示更多');await shot('restored');
 },
 async compound({page,host,field,find,cards,visit,open,accept,q,shot,ready}){
  await visit();const popup=await open('院校');await tick(popup,'长沙市');await tick(popup,'武汉市');await has(popup,/已选\s*2/);
  await shot('draft');await page.keyboard.press('Escape');await popup.waitFor({state:'detached'});
  assert.equal(await host.locator('.rf-remove').count(),0);
  let panel=await open('院校');await tick(panel,'长沙市');await tick(panel,'武汉市');
  await role(panel,'tab','院校类型').click();await tick(panel,'985');await shot('type');await accept(panel);
  assert.ok((await cards.count())>0);for(const s of await cards.locator('.rec-meta').allInnerTexts())assert.match(s,/长沙市|武汉市/);
  await q('中南大学');assert.ok(await cards.count());await q('武汉大学 107');assert.equal(await cards.count(),1);
  panel=await open('院校');await click(panel,'清空已选');await has(panel,/已选\s*0/);await click(panel,'取消');
  assert.ok(await host.locator('.rf-remove').count()>=3);await page.reload({waitUntil:'domcontentloaded'});await ready();
  assert.equal(await field.inputValue(),'武汉大学 107');assert.ok(await host.locator('.rf-remove').count()>=3);
  await click(host,'移除 武汉市');assert.equal(await cards.count(),0);await click(host,'重置');
  assert.equal(await host.locator('.rf-remove').count(),0);await q('武汉大学 107');assert.equal(await find('武汉大学','107').count(),1);
  await shot('toolbar');
 },
 async cooperative({host,visit,open,accept,mode,cards,total,q,shot}){
  await visit();await mode('专业');await q('计算机科学与技术');let p=await open('类型');await tick(p,'中外合作办学');await accept(p);
  await has(total,/[1-9]\d* 条计划/);const n=await total.innerText();p=await open('专业');await tick(p,'工学');await shot('category');await accept(p);
  assert.equal(await total.innerText(),n);p=await open('就业');await role(p,'tab','职业关键词').click();await tick(p,'计算机');await shot('keyword');await accept(p);
  assert.equal(await total.innerText(),n);for(let k=0;k<10&&await btn(host,'显示更多').count();k++)await click(host,'显示更多');assert.equal(await btn(host,'显示更多').count(),0);
  assert.ok((await cards.filter({hasText:'中南大学'}).filter({hasText:'邓迪'}).count())>0,'邓迪专业方向可检索');
  for(const c of await cards.allInnerTexts())assert.match(c,/中外合作/);
  await shot('intersection');
 },
 async tiers({host,mode,open,visit,accept,cards,total,shot}){
  await visit();await mode('专业');const p=await open('专业');
  await role(p,'tab','具体专业').click();await p.getByRole('searchbox').fill('计算机科学与技术');await tick(p,'计算机科学与技术');
  await accept(p);const n=Number((await total.innerText()).match(/(\d+) 条计划/)[1]);assert.ok(n>=26);
  await has(host.locator('[data-band="全部"]'),new RegExp('全部专业\\s*'+n+'$'));
  const counts=await host.locator('.rec-bands button:not([data-band="全部"])').allInnerTexts();
  assert.equal(counts.reduce((a,s)=>a+Number(s.match(/\d+$/)[0]),0),n);
  await host.locator('[data-band="冲"]').click();const row=cards.filter({hasText:'广西大学'});
  assert.equal(await row.count(),1,'专业 610 独立分档');await has(row,/610\s*分/);assert.equal(await row.locator('h3 [data-tier="冲"]').count(),1);
  await host.locator('[data-band="待核"]').click();assert.ok(await cards.count()>0);await shot('unknown');
 }
};
(async()=>{
 const selected=target?target.split(','):Object.keys(cases);
 assert.ok(selected.length&&selected.every(s=>Object.hasOwn(cases,s)));
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||(process.platform==='win32'?'chrome':undefined)});
 const failed=[];
 try{for(const w of [1280,375,320])for(const t of selected){try{await run(browser,w,t,cases[t])}catch(e){failed.push([w,t,e.message.slice(0,180)])}}}
 finally{await browser.close()}
 assert.deepEqual(failed,[]);
})().catch(e=>{console.error(e);process.exitCode=1});
