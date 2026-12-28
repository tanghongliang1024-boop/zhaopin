'use strict';
// Real production storage/renderer. Only the account service is an in-memory two-revision transport.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const base='http://reconcile.test/',dir=process.env.SYNC_EVIDENCE;
const pkey='gaojiu:admissions-profile:1',skey='gaojiu:admissions-plans:1';
const first={province:'湖南',year:'2026',score:'600',rank:'18876',subjects:['物理','化学','生物'],track:'新高考选科',batch:'本科批',examType:'普通类'};
const note=text=>({activeId:'a',plans:{a:{id:'a',name:'合成表',year:'2026',province:'湖南',createdAt:'same',updatedAt:'then',entries:{n:{
  id:'n',note:text,schoolId:'whu',planId:'whu-whu-plan-18-2026-da39a3-15',planMajor:'法学',majorId:'',order:0,groupCode:'107'
}}}}});
const coldPlan=label=>{
  const sheet=note('手写笔记 '+label);
  sheet.plans.a.entries={
    m:{id:'m',schoolId:'whu',majorId:'major-030101K',groupCode:'107',order:0,note:'手写笔记 '+label,reserve:true,sheetPosition:10},
    n:{id:'n',schoolId:'whu',majorId:'',planId:'whu-whu-plan-18-2026-da39a3-74',groupCode:'213',order:1,
      planMajor:'药学(中外合作办学)',note:'2026 · 物理类 · 本科批（普通） · 中外合作办学 · 物理+化学 · whu-plan-18-2026-da39a3.json / list[73]'}
  };
  return sheet;
};
const cases=[
  ['profile-local',320,'admissions/profile','local'],
  ['profile-remote',1280,'admissions/plans','remote'],
  ['plans-local',375,'admissions/plans?view=sheet','local'],
  ['plans-remote',320,'admissions/plans','remote'],
  ['plans-quota-favorite',375,'admissions/plans','retry'],
  ['plans-quota-added',320,'admissions/plans','retry'],
  ['plans-quota-grade',1280,'admissions/plans','retry'],
  ['plans-receipt-fast',375,'admissions/plans','remote'],
  ['plans-receipt-race',375,'admissions/plans','remote'],
  ['plans-receipt-clear',1280,'admissions/plans','remote'],
  ['plans-receipt-later',320,'admissions/plans','remote'],
  ['profile-receipt-race',375,'admissions/profile','remote'],
  ['plans-switch',375,'admissions/plans','remote'],
  ['plans-dirty-open',375,'admissions/profile','remote'],
  ['plans-dirty-closed',1280,'admissions/profile','remote'],
  ['plans-cold',320,'admissions/profile','remote'],
  ['plans-cold-retry',1280,'admissions/profile','remote'],
];
const button=(p,name)=>p.getByRole('button',{name,exact:true});
async function run(browser,[name,width,route,prefer]){
  const sheet=name.startsWith('plans'),key=sheet?skey:pkey;
  const receipt=name.includes('-receipt-'),quota=name.startsWith('plans-quota-');
  const cold=name.startsWith('plans-cold');
  const start=cold?coldPlan('原'):sheet?note('原始笔记'):first;
  const local=cold?coldPlan('本机'):sheet?note('本机核对稿'):{...first,score:'601',rank:'18383'};
  let revision=2;
  let remote=cold?coldPlan('已同步'):sheet?note('已同步笔记'):{...first,year:'2027',rank:''};
  if(receipt&&sheet){
    start.plans.a.entries={};
    remote.plans.a.entries.extra={...remote.plans.a.entries.n,id:'extra',planId:'other',
      order:1,planMajor:'大数据管理与应用'};
    if(name.endsWith('-clear'))remote=null;
  }
  if(name==='plans-switch'){
    for(const version of [start,local,remote]){
      version.plans.b={...note('乙表笔记').plans.a,id:'b',name:'乙表'};
    }
  }
  const ctx=await browser.newContext({viewport:{width,height:width===320?640:812},serviceWorkers:'block'});
  const page=await ctx.newPage(),errors=[];let directories=0;
  page.setDefaultTimeout(6500);page.on('pageerror',e=>errors.push(e.message));
  await ctx.route('**/*',r=>{
    const req=r.request(),url=new URL(req.url()),file=path.join('dist',url.pathname.substring(1)||'index.html');
    if(!req.url().startsWith(base)||req.method()!=='GET'||!fs.existsSync(file)||!fs.statSync(file).isFile()){
      errors.push(url.pathname);return r.abort();
    }
    if(url.pathname==='/admissions-data.js'&&++directories===1&&name==='plans-cold-retry')return r.abort();
    return r.fulfill({path:file});
  });
  const shot=async suffix=>{if(dir){fs.mkdirSync(dir,{recursive:true});await page.screenshot({path:path.join(dir,name+'-'+suffix+'.png')})}};
  try{
    await page.clock.setFixedTime(new Date('2026-12-28T08:00:00Z'));
    await page.goto(base+'#admissions');
    await page.locator('.ad-profile').waitFor();
    await page.evaluate(async({key,pkey,start,first,local,remote,receipt,quota})=>{
      const c=GaojiuChoices;
      const release=Promise.withResolvers();
      if(!receipt&&!quota)localStorage.setItem('gaojiu:account-choices:1:A/'+key,JSON.stringify({revision:1,value:local,base:start,pending:true}));
      let user='A',subscriber;
      const rows={[pkey]:{choice_key:pkey,revision:1,value:first},[key]:{choice_key:key,revision:2,value:remote}};
      if(receipt||quota)rows[key]={choice_key:key,revision:1,value:start};
      const calls=[];
      c.connect({ready:async()=>{},user:()=>({id:user}),subscribe:f=>{subscriber=f;return ()=>{}},
        readChoices:async(id,group)=>id==='A'&&group==='admissions'?structuredClone(Object.values(rows)):[],
        saveChoice:async(k,value,rev,id)=>{
          calls.push({key:k,value,rev,id});
          if(id!=='A'||k!==key)throw Error('unexpected owner or key');
          if(receipt){
            await release.promise;
            if(rev!==rows[key].revision)throw Object.assign(new Error('version conflict'),{code:'conflict'});
          }
          if(rev!==rows[key].revision)throw Error('unexpected revision');
          rows[k]={choice_key:k,revision:rev+1,value};return rev+1;
        }});
      await c.refresh();
      window.testOtherRecord=async grade=>{
        const changed=grade?pkey:'gaojiu:admissions-favorites:1';
        const value=grade?{...first,score:'601',rank:'18383'}:{schools:{whu:true},majors:{}};
        rows[changed]={choice_key:changed,value,revision:2};
        await c.refresh();
        return JSON.parse(c.getItem(changed));
      };
      window.testReceipt=async later=>{
        if(later){release.resolve();await c.refresh()}
        rows[key]={choice_key:key,value:remote,revision:rows[key].revision+1};
        release.resolve();await c.refresh();
      };
      window.testState=()=>({raw:JSON.parse(c.getItem(key)),calls,remote:rows[key].value,phase:c.status(key).phase});
      window.testIncoming=async value=>{rows[key]={choice_key:key,value,revision:rows[key].revision+1};await c.refresh()};
      window.testSwitch=async next=>{user=next;subscriber({id:user});await c.refresh()};
    },{key,pkey,start,first,local,remote,receipt,quota});
    await page.goto(base+'#'+route);
    const view=page.locator('[data-ad-conflict]');
    const state=()=>page.evaluate(()=>testState());
    if(quota){
      const editor=page.locator('.ad-entry-form[data-entry-form=n]');
      const input=editor.locator('[name=note]'),save=button(editor,'保存备注');
      const text='空间不足，尚未写入的本机笔记';
      assert.equal(await input.inputValue(),'原始笔记');
      await input.fill(text);
      await page.evaluate(key=>{
        const set=Storage.prototype.setItem;
        Storage.prototype.setItem=function(k,v){
          if(k==='gaojiu:account-choices:1:A/'+key){
            Storage.prototype.setItem=set;
            throw new DOMException('容量测试','QuotaExceededError');
          }
          return set.call(this,k,v);
        };
      },key);
      await save.click();
      const failure=page.locator('.ad-status');
      assert.match(await failure.innerText(),/保存未完成.*存储空间/);
      const inline=editor.locator('[data-unsaved]');
      assert.equal(await inline.count(),1,'编辑区旁边应立即出现未保存提示');
      assert.match(await inline.innerText(),/未保存/);
      assert.ok(await inline.evaluate(el=>{
        const r=el.getBoundingClientRect();
        return r.top>=0&&r.bottom<=innerHeight&&el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      }),'失败反馈应在视口内且不被底栏遮挡');
      const grade=name.endsWith('-grade'),added=name.endsWith('-added');
      const expected=structuredClone(start);
      if(added){
        expected.plans.a.entries.m={...expected.plans.a.entries.n,id:'m',order:1,planId:'another',
          planMajor:'大数据管理与应用',note:'另一页独立新增'};
        await page.evaluate(book=>testIncoming(book),expected);
      }else{
        const received=await page.evaluate(grade=>testOtherRecord(grade),grade);
        if(grade)assert.equal(received.score,'601');else assert.equal(received.schools.whu,true);
      }
      await shot('after');
      assert.equal(await input.inputValue(),text);
      assert.deepEqual(await state(),{raw:expected,remote:expected,phase:'synced',calls:[]});
      assert.match(await failure.innerText(),/保存未完成.*存储空间/,'无关更新不能覆盖未写入错误');
      assert.equal(await failure.getAttribute('role'),'alert');
      assert.match(await inline.innerText(),/未保存/);
      await save.click();
      await page.evaluate(()=>GaojiuChoices.refresh());
      const stored=await state();
      assert.equal(stored.raw.plans.a.entries.n.note,text);
      assert.deepEqual(stored.remote,stored.raw);
      if(added)assert.deepEqual(stored.raw.plans.a.entries.m,expected.plans.a.entries.m);
      assert.deepEqual(stored.calls,[{key,value:stored.raw,rev:added?2:1,id:'A'}]);
      assert.match(await failure.innerText(),/核验笔记已保存/);
      assert.doesNotMatch(await failure.innerText(),/保存未完成/);
      assert.equal(await failure.getAttribute('role'),'status');
      assert.equal(await inline.count(),0);
      await shot('retry');assert.deepEqual(errors,[]);console.log('PASS',name);return;
    }
    if(receipt){
      if(sheet){
        await page.locator('[data-rec-search]').fill('武汉大学');
        await page.locator('.rec-expand[data-group="213"]').first().click();
        const dialog=page.getByRole('dialog',{name:'可填专业',exact:true});
        await button(dialog,'加入志愿表').click();
        await button(dialog,'保存志愿').click();
        if(!name.endsWith('-fast'))await page.locator('.rec-saved').waitFor();
      }else{
        await page.locator('#ad-profile-form [name=year]').selectOption({label:'高一2029年高考'});
        await button(page,'保存高考信息').click();
      }
      const status=page.locator('.ad-status span');
      const previous=sheet?/志愿已保存到「合成表」，共 1 项/:/高考信息已保存/;
      await status.filter({hasText:previous}).waitFor();
      await page.waitForFunction(()=>testState().calls.length===1);
      const submitted=await state();
      if(sheet)assert.deepEqual(Object.values(submitted.raw.plans.a.entries).map(e=>e.groupCode),['213']);
      else assert.equal(submitted.raw.year,'2029');
      const later=name.endsWith('-later');
      await page.evaluate(later=>testReceipt(later),later);
      const history=[];
      if(!later){
        await view.waitFor();
        assert.equal((await state()).phase,'conflict');
        history.push(await status.innerText());
        await shot('review');
        await button(view,'核对两版').click();
        await button(page,'保留已同步版').click();
        await button(page,'确认选择').click();
        await page.evaluate(()=>GaojiuChoices.refresh());
      }
      await view.waitFor({state:'detached'});
      assert.deepEqual(await state(),{raw:remote,remote,phase:'synced',calls:[{key,value:submitted.raw,rev:1,id:'A'}]});
      if(sheet){
        await page.locator('[data-rec-search]').waitFor();
        assert.equal(await page.locator('.ad-entry').count(),remote?2:0);
        if(remote)assert.match(await page.locator('.ad-audit').innerText(),/2 项/);
        assert.equal(await page.locator('.rec-saved').count(),0);
      }else assert.match(await page.locator('.ad-profile').innerText(),/2027 年高考/);
      history.push(await status.innerText());
      await shot('final');
      assert.doesNotMatch(history.join(' | '),previous,'新版本不能沿用已被替换的保存提示');
      assert.deepEqual(errors,[]);console.log('PASS',name);return;
    }
    await view.waitFor();
    assert.deepEqual(await state(),{raw:remote,calls:[],remote,phase:'conflict'});
    assert.match(await view.innerText(),sheet?/志愿表/:/高考信息/);
    if(name==='plans-switch'){
      const select=page.locator('#ad-plan-select');
      const input=page.locator('.ad-entry-form [name=note]');
      assert.equal(await select.inputValue(),'a');
      assert.equal(await input.inputValue(),'已同步笔记');
      await select.selectOption('b');
      await shot('denied');
      assert.match(await page.locator('.ad-status').innerText(),/核对/);
      assert.deepEqual(await state(),{raw:remote,calls:[],remote,phase:'conflict'});
      assert.equal(await select.inputValue(),'a','拒绝后表名必须和编辑区、活动表一致');
      assert.equal(await input.inputValue(),'已同步笔记');
      await button(view,'核对两版').click();
      await button(page,'保留已同步版').click();
      await button(page,'确认选择').click();
      await view.waitFor({state:'detached'});
      assert.doesNotMatch(await page.locator('.ad-status').innerText(),/请先核对两个版本/,'选择已解决后需撤销旧错误');
      await select.selectOption('b');
      await page.evaluate(()=>GaojiuChoices.refresh());
      assert.equal(await select.inputValue(),'b');
      assert.equal(await input.inputValue(),'乙表笔记');
      const next={...remote,activeId:'b'};
      assert.deepEqual(await state(),{raw:next,remote:next,phase:'synced',calls:[{key,value:next,rev:2,id:'A'}]});
      await shot('switched');assert.deepEqual(errors,[]);console.log('PASS',name);return;
    }
    if(name.startsWith('plans-dirty')){
      const input=page.locator('#ad-profile-form [name=score]');await input.fill('607');
      const other=await ctx.newPage();await other.goto(base+'#home');
      await other.evaluate(async()=>{
        GaojiuChoices.connect({ready:async()=>{},user:()=>({id:'A'}),subscribe:()=>()=>{},
          readChoices:async()=>[],saveChoice:async()=>{throw Error('unexpected write')}});
        await GaojiuChoices.refresh();
      });
      await page.evaluate(k=>{
        window.savedElsewhere=new Promise(resolve=>{
          const hear=e=>{if(e.detail?.keys?.includes(k)){document.removeEventListener('gaojiu:choices-changed',hear);resolve(true)}};
          document.addEventListener('gaojiu:choices-changed',hear);
        });
      },key);
      const box=page.getByRole('dialog',{name:'核对志愿表',exact:true});
      if(name.endsWith('open')){
        await button(view,'核对两版').click();await button(box,'采用本机版').click();
        await button(box,'确认选择').waitFor();
      }
      await other.evaluate(k=>GaojiuChoices.resolveConflict(k,GaojiuChoices.conflict(k),'remote'),key);
      await page.waitForFunction(()=>window.savedElsewhere);
      await shot('other');
      assert.equal(await box.count(),0,'其他标签完成处理后应移除过时确认框');
      assert.equal(await view.count(),0,'未打开对比框也应移除过时入口');
      assert.equal(await input.inputValue(),'607');assert.ok(await input.isEnabled());
      assert.deepEqual(await state(),{raw:remote,calls:[],remote,phase:'synced'});
      await other.close();assert.deepEqual(errors,[]);console.log('PASS',name);return;
    }
    if(cold){
      assert.equal(directories,0,'核对前不加载完整院校数据');
      await button(view,'核对两版').click();
      if(name==='plans-cold-retry'){
        await view.getByText(/暂时无法读取院校和专业/).waitFor();
        assert.equal(directories,1);
        await button(view,'核对两版').click();
      }
      const box=page.getByRole('dialog',{name:'核对志愿表',exact:true});
      await box.waitFor();await shot('cold');
      const summary=await box.innerText();
      assert.match(summary,/武汉大学/);assert.match(summary,/法学/);
      assert.match(summary,/备选10/);assert.match(summary,/志愿1/);
      assert.match(summary,/药学[(]中外合作办学[)]/);
      assert.match(summary,/手写笔记 本机/);assert.match(summary,/手写笔记 已同步/);
      assert.doesNotMatch(summary,/未指定|whu|major-030101K|[.]json/);
      assert.equal(directories,name==='plans-cold-retry'?2:1);
      const details=box.locator('details').first();await details.locator('summary').click();
      assert.match(await details.innerText(),/whu-plan-18-2026-da39a3[.]json/);
      await button(box,'暂不处理').click();
      assert.deepEqual(await state(),{raw:remote,calls:[],remote,phase:'conflict'});
      assert.deepEqual(errors,[]);console.log('PASS',name);return;
    }
    if(name==='profile-local'){
      const form=page.locator('#ad-profile-form');
      assert.ok(await form.locator('[name=year]').isDisabled(),'两版待核对时不可编辑第三份成绩');
      assert.ok(await button(form,'保存高考信息').isDisabled());
    }
    await button(view,'核对两版').click();
    const box=page.getByRole('dialog',{name:sheet?'核对志愿表':'核对高考信息',exact:true});
    await box.waitFor();
    for(const text of (sheet?['本机核对稿','已同步笔记','法学']:['2026','601','18383','2027','600'])){
      assert.ok((await box.innerText()).includes(text),text);
    }
    assert.equal(await box.evaluate(e=>e.scrollWidth<=e.clientWidth),true);
    await shot('compare');
    if(sheet){
      assert.doesNotMatch(await box.innerText(),/whu-whu-plan/,'内部标识不应挤占专业摘要');
      const identifier=box.locator('details').first();
      await identifier.locator('summary').click();
      assert.match(await identifier.innerText(),/whu-whu-plan-18-2026-da39a3-15/);
      await identifier.locator('summary').click();
    }else{
      assert.match(await box.innerText(),/高三2027年高考/);
      assert.match(await box.innerText(),/往届2026年高考/);
    }
    await button(box,'采用本机版').click();
    assert.match(await box.innerText(),sheet?/全部志愿表/:/本账号的高考信息/);
    await button(box,'返回核对').click();
    assert.equal(await button(box,'确认选择').count(),0);
    await button(box,'暂不处理').click();
    assert.equal((await state()).calls.length,0);
    await button(view,'核对两版').click();
    await page.evaluate(()=>testSwitch('B'));
    assert.equal(await box.count(),0);assert.equal(await view.count(),0);
    assert.equal((await state()).raw,null);
    assert.doesNotMatch(await page.locator('#admissionsApp').innerText(),/本机核对稿|已同步笔记|18383/);
    await page.evaluate(()=>testSwitch('A'));
    await button(view,'核对两版').click();
    await page.keyboard.press('Escape');
    await box.waitFor({state:'detached'});
    if(name==='profile-local')assert.ok(await page.locator('#ad-profile-form').isVisible());
    assert.deepEqual(await state(),{raw:remote,calls:[],remote,phase:'conflict'});
    await button(view,'核对两版').click();
    if(name==='plans-local'||name==='profile-remote'){
      await button(box,'采用本机版').click();
      const old=await button(box,'确认选择').elementHandle();
      remote=sheet?note('更新的合成笔记'):{...remote,year:'2029'};
      revision++;
      await page.evaluate(next=>testIncoming(next),remote);
      assert.equal(await box.count(),0);
      await old.evaluate(b=>b.click());await old.dispose();
      assert.deepEqual(await state(),{raw:remote,calls:[],remote,phase:'conflict'});
      await button(view,'核对两版').click();
      assert.match(await box.innerText(),sheet?/更新的合成笔记/:/高一2029年高考/);
    }
    await button(box,prefer==='local'?'采用本机版':'保留已同步版').click();
    assert.equal((await state()).calls.length,0,'确认前不能覆盖另一版');
    await button(box,'确认选择').click();
    await page.evaluate(()=>GaojiuChoices.refresh());
    await view.waitFor({state:'detached'});
    const result=await state(),value=prefer==='local'?local:remote;
    assert.deepEqual(result,{raw:value,remote:value,phase:'synced',calls:prefer==='local'?[{key,value:local,rev:revision,id:'A'}]:[]});
    assert.equal(await box.count(),0);
    if(name==='profile-local'){
      const field=page.locator('#ad-profile-form [name=year]');
      assert.equal(await field.inputValue(),'2026');
      assert.ok(await field.isEnabled());
      assert.ok(await button(page,'保存高考信息').isEnabled());
    }
    if(name==='plans-remote')assert.equal(await page.locator('.ad-entry-form [name=note]').inputValue(),'已同步笔记');
    await shot('resolved');assert.deepEqual(errors,[]);console.log('PASS',name);
  }catch(e){console.error('FAIL',name,errors,e.stack);process.exitCode=1;await shot('failure')}
  finally{await ctx.close()}
}
(async()=>{
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||(process.platform==='win32'?'chrome':undefined)});
  try{for(const item of cases)await run(browser,item)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
