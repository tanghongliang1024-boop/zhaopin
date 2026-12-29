'use strict';
// Observed reference journey, synthetic profile, isolated browser. No account or production API writes.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const evidence=process.env.DIALOG_EVIDENCE;
async function exercise(browser,width,height,folder,site){
  const base=site||'http://example.test/';
  const context=await browser.newContext({viewport:{width,height},serviceWorkers:'block',reducedMotion:'reduce'});
  const page=await context.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.context().route('**/*',r=>{
    const req=r.request(),url=new URL(req.url());
    if(!['GET','HEAD'].includes(req.method())||!url.href.startsWith(base))return r.abort();
    if(site)return r.continue();
    const file=path.join(folder,url.pathname.slice(1)||'index.html');
    return fs.existsSync(file)&&fs.statSync(file).isFile()?r.fulfill({path:file}):r.abort();
  });
  page.setDefaultTimeout(site?45000:9000);
  const shot=async name=>{
    if(evidence){
      fs.mkdirSync(evidence,{recursive:true});
      await page.screenshot({path:path.join(evidence,width+'-'+name+'.png')});
    }
  };
  const button=(locator,name)=>locator.getByRole('button',{name,exact:typeof name==='string'});
  const dlg=page.getByRole('dialog',{name:/可填专业/});
  const closed=()=>dlg.waitFor({state:'detached'});
  const close=()=>button(dlg,'关闭').click();
  const checkPrompt=async label=>{
    const prompt=page.getByRole('dialog',{name:'提示'});
    await prompt.waitFor();await shot('prompt-'+label);
    const size=await prompt.evaluate(el=>{
      const rect=el.getBoundingClientRect(),buttons=[...el.querySelectorAll('button')];
      return {
        centered:Math.abs(rect.top+rect.bottom-innerHeight)<3&&Math.abs(rect.left+rect.right-innerWidth)<3,
        accessible:buttons.length===2&&buttons.every(b=>{
          const r=b.getBoundingClientRect();
          return r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth&&
            b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
        }),
        blank:Math.round(rect.bottom-buttons.at(-1).getBoundingClientRect().bottom)
      };
    });
    assert.ok(size.centered&&size.accessible&&size.blank>=0&&size.blank<=36,
      '保存提示应居中贴合内容，两个按钮均可点 '+JSON.stringify(size));
  };
  const tab=code=>dlg.getByRole('tab',{name:new RegExp(code)});
  const card=name=>dlg.locator('.rec-major').filter({hasText:name});
  const add=name=>button(card(name),'加入志愿表').click();
  const save=()=>button(dlg,'保存志愿');
  const reset=()=>button(dlg,'重置志愿');
  const search=dlg.getByPlaceholder('请输入专业名称');
  const field=page.locator('[data-rec-search]');
  const entries=page.locator('.ad-entry');
  const stored=()=>page.evaluate(()=>JSON.parse(GaojiuChoices.getItem('gaojiu:admissions-plans:1')||'null'));
  const open=async(code,school='武汉大学')=>{
    await field.fill(school);
    await page.locator('[data-band="全部"]').click();
    const row=page.locator('.rec-card').filter({hasText:code+' 组]'});
    const trigger=row.locator('.rec-expand');
    const label=await trigger.innerText();
    const available=Number(await trigger.getAttribute('data-available'));
    assert.ok(available>0);
    if(label.startsWith('志愿')){
      const state=await stored(),items=Object.values(state.plans[state.activeId].entries).filter(e=>e?.groupCode===code&&e.planId);
      assert.ok(items.length>0);
      assert.match(label,new RegExp('^志愿[1-9][0-9]*·已选'+items.length+'$'));
    }else assert.equal(label,'可填专业('+available+')');
    await trigger.click();
    await dlg.or(row.locator('.rec-major:visible')).first().waitFor();
    assert.equal(await dlg.count(),1,school+code+' 应打开独立“可填专业”弹窗');
    assert.equal(await row.locator('.rec-major').count(),0);
    assert.equal(await tab(code).getAttribute('aria-selected'),'true');
    assert.equal(await button(dlg,'加入志愿表').count()+await button(dlg,/^专业\d+$/).count(),available);
    assert.ok(await dlg.evaluate(d=>d.matches(':modal')&&d.contains(document.activeElement)));
    return trigger;
  };
  try{
    await page.goto(base+'#admissions/profile',{waitUntil:'domcontentloaded'});
    const profile=page.locator('#ad-profile-form');
    await profile.locator('summary').click();
    for(const [key,value] of [['province','湖南'],['year','2026'],['track','新高考选科']])await profile.locator('[name='+key+']').selectOption(value);
    await profile.locator('summary').click();
    for(const s of ['物理','化学','生物'])await profile.locator('input[value="'+s+'"]').check();
    await profile.locator('[name=score]').fill('600');
    await profile.locator('.exam-range').filter({hasText:/18384.*18876/}).waitFor();
    await profile.locator('.exam-start').click();
    await field.waitFor();
    if(!site&&width===1280){
      // Real storage events, same guest across two tabs. Wait for the event explicitly.
      const second=await page.context().newPage();
      const external=async action=>{
        await page.evaluate(()=>{
          window.changedFromOtherTab=new Promise(resolve=>window.addEventListener('storage',function receive(e){
            if(!e.key?.startsWith('gaojiu:admissions-'))return;
            window.removeEventListener('storage',receive);
            resolve();
          }));
        });
        await action();
        await page.evaluate(()=>window.changedFromOtherTab);
      };
      await second.goto(base+'#admissions/plans');
      await open('213');await add('药学');
      await search.fill('药学');
      await second.locator('[data-rec-search]').fill('武汉大学');
      await second.locator('.rec-expand[data-group="107"]').click();
      const modal=second.getByRole('dialog',{name:'可填专业'});
      await button(modal.locator('.rec-major').filter({hasText:'法学'}),'加入志愿表').click();
      await external(()=>button(modal,'保存志愿').click());
      const other=await stored();
      assert.equal(await dlg.count(),1,'另一页保存不能销毁本页未提交的志愿');
      assert.equal(await search.inputValue(),'药学');
      await button(dlg,'专业1').waitFor();
      assert.match(await dlg.getByRole('alert').innerText(),/已更新/);
      assert.ok(await save().isDisabled());
      await shot('conflict');
      await close();
      await checkPrompt('stale');
      await button(page.getByRole('dialog',{name:'提示'}),'放弃并刷新').click();
      await closed();
      await entries.filter({hasText:'法学'}).waitFor();
      assert.deepEqual(await stored(),other);
      await open('213');await add('药学');
      await second.goto(base+'#admissions/profile');
      await second.locator('#ad-profile-form [name=year]').selectOption('2027');
      await external(()=>second.locator('#ad-profile-form .exam-start').click());
      assert.ok(await save().isDisabled());
      assert.match(await dlg.getByRole('alert').innerText(),/已更新/);
      await button(dlg,'专业1').waitFor();
      assert.deepEqual(await stored(),other);
      await page.evaluate(()=>document.dispatchEvent(new CustomEvent('gaojiu:choices-changed',{detail:{ownerChanged:true}})));
      await closed();
      assert.equal(await page.locator('.md-picker').count(),0,'切换身份必须清除旧弹窗');
      await second.close();
      await page.evaluate(()=>{
        const key='gaojiu:admissions-profile:1',p=JSON.parse(GaojiuChoices.getItem(key));
        GaojiuChoices.setItem(key,JSON.stringify({...p,year:'2026',score:'600',rank:'18876'}));
        GaojiuChoices.removeItem('gaojiu:admissions-plans:1');GaojiuAdmissions.render();
      });
      await field.waitFor();
      console.log('PASS 真实双标签首次建表及高考年份更新，身份切换清除弹窗');
    }
    const before=await stored();
    if(width===1280&&!site){
      for(const [w,h] of [[568,320],[640,360],[812,375],[384,380]]){
        await page.setViewportSize({width:w,height:h});
        await open('213');await add('药学');
        await tab('107').click();
        await add('法学');
        await shot('short-'+w);
        for(const control of [button(dlg,'关闭'),tab('107'),button(card('法学'),/^专业1$/),save(),search]){
          assert.ok(await control.evaluate(el=>{
            const r=el.getBoundingClientRect();
            return r.y>=0&&r.bottom<=innerHeight&&el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
          }),'短屏 '+w+' 控件应可操作 '+await control.innerText());
        }
        await close();
        await checkPrompt('short-'+w);
        await button(page.getByRole('dialog',{name:'提示'}),'取消').click();
        await closed();
      }
      await page.setViewportSize({width,height});
    }
    // Use the real local shards in both completion orders. Public smoke
    // checks never intercept the admissions data API or delay a response.
    const slowYear=site||width===1280?'':width===375?'2024':'2025';
    if(slowYear){
      await page.evaluate(year=>{
        const api=window.GaojiuAdmissionsFacts,read=api.recommendationData.bind(api);
        let release;
        const gate=new Promise(resolve=>{release=resolve});
        api.recommendationData=async(province,y,...args)=>{
          if(y===year){
            api.recommendationData=read;
            window.releaseHistory=release;
            await gate;
          }
          return read(province,y,...args);
        };
      },slowYear);
    }
    const trigger=await open('213');
    const text=await dlg.innerText();
    for(const pattern of [/武汉大学中外合作/,/4201/,/招生人数\s*2/,/专业代码\s*078/,/药学\(中外合作办学\)/,/80,?000/,/色弱/,/色盲/,/奥克兰/])assert.match(text,pattern);
    assert.ok(await save().isDisabled()&&await reset().isDisabled());
    const checkBounds=async()=>{
      for(const el of [dlg,save(),reset(),search,tab(await dlg.locator('[role=tab][aria-selected=true]').getAttribute('data-group'))]){
        const b=await el.boundingBox();
        assert.ok(b&&b.x>=-1&&b.x+b.width<=width+1&&b.y>=-1&&b.height+b.y<=height+1,JSON.stringify(b));
      }
      assert.ok(await dlg.evaluate(d=>[d,...d.querySelectorAll('.rec-major')].every(el=>el.scrollWidth<=el.clientWidth+1)));
    };
    await checkBounds();await shot('213');
    await button(dlg,/院校详情/).click();
    await page.getByRole('dialog',{name:'院校详情'}).getByText(/武汉大学/).first().waitFor();
    await page.keyboard.press('Escape');
    await button(dlg,/院校分析/).click();
    await page.getByRole('dialog',{name:'院校分析'}).getByText(/投档/).first().waitFor();
    await page.keyboard.press('Escape');
    await add('药学');
    await button(dlg,'专业1').waitFor();
    assert.deepEqual(await stored(),before,'未保存不创建或改写方案');
    await search.fill('法学');
    await dlg.getByText('暂无数据',{exact:true}).waitFor();
    await tab('107').click();
    assert.equal(await search.inputValue(),'');
    assert.equal(await button(dlg,'加入志愿表').count(),4);
    assert.match(await dlg.innerText(),/招生人数\s*22/);
    assert.ok(await save().isDisabled());
    const law=card('法学'),status=dlg.locator('.md-history');
    // WHU's published plan counts (jhrs) differ from students admitted (lqrs).
    const expectedYears=[
      ['26年招生2人','最低分—','最低位次—','比我位次—','等效分—','等效分差—'],
      ['25年招生5人','最低分647分','最低位次2614名','比我位次靠前16262名','等效分653分','等效分差高53分'],
      ['24年招生5人','最低分653分','最低位次1958名','比我位次靠前16918名','等效分658分','等效分差高58分']
    ];
    const readLawYears=()=>law.locator('.md-year').evaluateAll(rows=>rows.map(row=>
      Array.from(row.children).map(cell=>cell.textContent)
    ));
    if(slowYear){
      await law.getByText(slowYear==='2024'?'2614名':'1958名',{exact:true}).waitFor();
      const pending=await status.innerText(),partial=await readLawYears();
      assert.match(pending,/查询历年专业记录中/);
      assert.deepEqual(partial,[expectedYears[0],expectedYears[slowYear==='2024'?1:2]]);
      assert.equal(await law.getByText(slowYear==='2024'?'1958名':'2614名',{exact:true}).count(),0);
      console.log('PASS',width,'法学',pending,JSON.stringify(partial));
      await shot('pending-'+slowYear);
      await law.locator('.md-years').scrollIntoViewIfNeeded();
      await shot('pending-law-'+slowYear);
      await page.evaluate(()=>window.releaseHistory());
    }
    await status.filter({hasText:/同省同科类同名专业历史参考|查询失败/}).waitFor();
    assert.doesNotMatch(await status.innerText(),/查询失败/);
    const byYear=await readLawYears();
    assert.deepEqual(byYear,expectedYears);
    console.log('PASS',width,'法学',slowYear?'延后 '+slowYear:'自然到达',JSON.stringify(byYear));
    await card('法学').getByText(/2614/).first().waitFor();
    assert.match(await card('法学').innerText(),/647.*2614.*653.*1958/s);
    assert.doesNotMatch(await card('法学').innerText(),/26年招生.{0,18}最低分\s*647/);
    await checkBounds();await shot('107');
    // The four choices are groups and directions, not their constituent subjects.
    assert.deepEqual(await dlg.locator('.md-name').allTextContents(),['经济学类','大数据管理与应用','经济学(数智经济与管理创新班)','法学']);
    for(const [code,n,seats] of [['317',2,11],['318',4,25],['V14',1,2],['V15',4,18]]){
      await page.locator('dialog.md-picker[open] [role=tab][data-group="'+code+'"]').click();
      const view=page.getByRole('dialog',{name:'查看专业',exact:true});
      assert.equal(await view.locator('.rec-major').count(),n);
      assert.match(await view.innerText(),/须另核专项资格/);
      assert.match(await view.innerText(),new RegExp('招生人数 '+seats+'\\b'));
      assert.equal(await button(view,'加入志愿表').count(),0);
      assert.ok(await button(view,'保存志愿').isDisabled());
    }
    await page.getByRole('dialog',{name:'查看专业'}).locator('[role=tab][data-group="110"]').click();
    const choices=dlg.locator('.md-add');
    for(let i=0;i<6;i++)await choices.nth(i).click();
    assert.equal(await button(dlg,/^专业[1-6]$/).count(),6);
    assert.ok(await choices.nth(6).isDisabled());
    await button(dlg,'专业4').click();
    await choices.nth(6).click();
    await button(dlg,'专业4').waitFor();
    await reset().click();
    assert.equal(await button(dlg,'加入志愿表').count(),17);
    await tab('213').click();
    await button(dlg,'加入志愿表').waitFor();
    await tab('107').click();
    const sort=dlg.getByRole('combobox',{name:'排序'});
    assert.deepEqual(await sort.locator('option').allTextContents(),['录取概率','招生人数','最低位次','学费']);
    await sort.selectOption({label:'招生人数'});
    assert.match(await dlg.locator('.rec-major').first().innerText(),/经济学类/);
    await sort.selectOption({label:'学费'});
    assert.match(await dlg.locator('.rec-major').first().innerText(),/大数据管理与应用/);
    await add('大数据管理与应用');await add('法学');
    await button(card('大数据管理与应用'),'专业1').click();
    await button(card('法学'),'专业2').waitFor();
    await add('经济学类');
    await button(card('经济学类'),'专业1').waitFor();
    await search.fill('法学');
    assert.equal(await dlg.locator('.rec-major').count(),1);
    await button(dlg,'专业2').waitFor();
    await reset().click();
    assert.ok(await reset().isDisabled()&&await save().isDisabled());
    await search.fill('');
    await add('法学');
    await close();
    const confirm=page.getByRole('dialog',{name:'提示'});
    assert.match(await confirm.innerText(),/已经修改，是否保存/);
    await checkPrompt('dismiss');
    await button(confirm,'取消').click();
    await closed();
    assert.deepEqual(await stored(),before);
    assert.ok(await trigger.evaluate(el=>el===document.activeElement));
    await open('107');
    await add('经济学(数智经济与管理创新班)');await add('经济学类');
    const adjust=dlg.getByRole('combobox',{name:'专业服从'});
    assert.equal(await adjust.inputValue(),'');
    await adjust.selectOption({label:'服从'});
    await shot('picks');
    const pickerHeight=await adjust.locator('..').boundingBox();
    assert.ok(pickerHeight.height<=40,'专业服从与下拉应同一行');
    if(width>=1100)assert.ok((await dlg.locator('.md-more').first().boundingBox()).height<=32,'专业辅助操作不应套用旧版大按钮样式');
    await page.keyboard.press('Escape');
    await checkPrompt('save');
    await button(confirm,'确定').click();
    await closed();await entries.nth(1).waitFor();
    assert.match(await entries.first().innerText(),/经济学\(数智经济与管理创新班\)/);
    assert.match(await entries.nth(1).innerText(),/经济学类/);
    assert.match(await entries.first().innerText(),/服从/);
    assert.match(await page.locator('.ad-audit').innerText(),/专业待选 0/);
    assert.equal(await field.inputValue(),'武汉大学');
    const visibleCenter=locator=>locator.evaluate(el=>{
      const b=el.getBoundingClientRect();
      return b.top>=0&&b.bottom<=innerHeight&&el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));
    });
    const savedView=page.locator('.rec-card').getByRole('status');
    assert.equal(await savedView.count(),1,'保存反馈应在原卡片可见');
    assert.match(await savedView.innerText(),/已保存.*107.*2/s);
    const review=button(savedView,'查看志愿表');
    assert.ok(await visibleCenter(review));
    await shot('saved');
    await review.click();
    const firstGroup=page.locator('.vs-main .vs-row').first(),edit=button(firstGroup,'修改专业');
    await edit.waitFor();
    assert.ok(await visibleCenter(edit));
    assert.equal(await button(firstGroup,'已填专业2').count(),1);
    await shot('list');
    const back=button(page.locator('.vs-nav'),'模拟填报');
    await back.click();
    const origin=button(page,'志愿1·已选2');
    await origin.waitFor();
    assert.ok(await visibleCenter(origin),'返回模拟填报定位刚编辑的专业组');
    await button(page.locator('.ad-recommend'),'我的志愿表').click();
    await edit.waitFor();
    assert.ok(await visibleCenter(edit),'我的志愿表应直接定位已填意向');
    await edit.click();
    await button(card('经济学类'),'专业2').waitFor();
    await adjust.selectOption({label:'不服从'});
    await save().click();await closed();
    await firstGroup.filter({hasText:'专业服从：不服从'}).waitFor();
    await edit.click();
    await adjust.selectOption({label:'服从'});
    await save().click();await closed();
    await firstGroup.filter({hasText:'专业服从：服从'}).waitFor();
    await back.click();
    await entries.first().filter({hasText:'专业服从：服从'}).waitFor();
    await page.reload({waitUntil:'domcontentloaded'});
    await entries.nth(1).waitFor();
    assert.equal(await entries.count(),2);
    const discipline=page.getByRole('combobox',{name:'学科门类',exact:true});
    await discipline.selectOption({label:'法学'});
    await open('107');await add('法学');
    assert.equal(await button(card('法学'),/^专业\d+$/).innerText(),'专业3','筛选前选中的两个专业仍占据位置');
    assert.match(await dlg.innerText(),/已选 3 \/ 6/);
    assert.match(await dlg.innerText(),/另有 2 .*整组/);
    await save().click();await closed();
    await entries.nth(2).filter({hasText:'法学'}).waitFor();
    await discipline.selectOption({index:0});
    await open('107');
    await button(card('法学'),'专业3').click();
    await save().click();await closed();
    assert.equal(await entries.count(),2);
    await open('107');
    assert.equal(await adjust.inputValue(),'服从');
    await button(card('经济学类'),'专业2').click();
    const original=await stored();
    await reset().click();
    assert.equal(await button(dlg,/^专业\d+$/).count(),0);
    assert.equal(await button(dlg,'加入志愿表').count(),4);
    assert.ok(await save().isEnabled()&&await reset().isEnabled());
    assert.deepEqual(await stored(),original);
    await add('经济学(数智经济与管理创新班)');
    await button(card('经济学(数智经济与管理创新班)'),'专业1').waitFor();
    await save().click();await closed();
    assert.equal(await entries.count(),1);
    await open('216','华南理工大学');
    await add('工业设计');
    await save().click();await closed();await entries.nth(1).waitFor();
    assert.match(await entries.nth(1).innerText(),/工业设计（中外合作办学）/);
    assert.equal(await entries.nth(1).locator('[name=groupCode]').inputValue(),'216');
    await open('213');
    await add('药学');
    if(!site){
      const unchanged=await stored();
      await page.evaluate(()=>{
        const setter=GaojiuChoices.setItem;
        GaojiuChoices.setItem=(k,v)=>{if(k==='gaojiu:admissions-plans:1'){GaojiuChoices.setItem=setter;throw new Error('quota')}return setter(k,v)};
      });
      await save().click();
      await dlg.getByRole('alert').filter({hasText:/保存未完成/}).waitFor();
      assert.deepEqual(await stored(),unchanged);await button(dlg,'专业1').waitFor();
    }
    await save().click();await closed();await entries.nth(2).waitFor();
    assert.match(await entries.nth(2).innerText(),/药学\(中外合作办学\)/);
    if(width===1280&&!site){
      await open('107');await add('法学');
      await save().click();await closed();await entries.nth(3).waitFor();
      const order=()=>entries.locator('.ad-entry-heading p').evaluateAll(ps=>ps.map(p=>p.textContent.split(' · ')[0]));
      await entries.nth(1).locator('[data-ad-move=down]').click();
      assert.deepEqual(await order(),['工业设计（中外合作办学）','经济学(数智经济与管理创新班)','法学','药学(中外合作办学)']);
      // Independently reproduce a pre-fix split group, to retain the legacy order contract on adjustment.
      await page.evaluate(()=>{
        const key='gaojiu:admissions-plans:1',book=JSON.parse(GaojiuChoices.getItem(key));
        const items=Object.values(book.plans[book.activeId].entries).filter(Boolean).sort((a,b)=>a.order-b.order);
        [items[1],items[0],items[3],items[2]].forEach((e,i)=>{e.order=i;delete e.sheetPosition});
        GaojiuChoices.setItem(key,JSON.stringify(book));
      });
      await page.reload({waitUntil:'domcontentloaded'});await entries.nth(3).waitFor();
      const expected=['经济学(数智经济与管理创新班)','工业设计（中外合作办学）','药学(中外合作办学)','法学'];
      assert.deepEqual(await order(),expected);
      await button(entries.first(),'修改专业').click();
      await adjust.selectOption({label:'不服从'});
      await save().click();await closed();
      assert.deepEqual(await order(),expected,'修改服从不能移动其他组');
      await button(entries.nth(3),'修改专业').click();
      await button(card('法学'),/^专业\d+$/).click();
      await save().click();await closed();
      assert.deepEqual(await order(),expected.slice(0,3));
    }
    if(!site){
      const download=page.waitForEvent('download');
      await page.locator('[data-ad-export]').click();
      const file=await download,raw=fs.readFileSync(await file.path(),'utf8');
      assert.match(raw,/经济学\(数智经济与管理创新班\).*107.*工业设计（中外合作办学）.*216.*药学\(中外合作办学\).*213/s);
      await open('107');await add('法学');
      await page.evaluate(()=>{
        const key='gaojiu:admissions-plans:1';
        const state=JSON.parse(GaojiuChoices.getItem(key));
        state.plans[state.activeId].name='外部修改';
        GaojiuChoices.setItem(key,JSON.stringify(state));
      });
      const changed=await stored();
      await save().click();
      await dlg.getByRole('alert').filter({hasText:/更新/}).waitFor();
      assert.deepEqual(await stored(),changed,'同方案并发编辑不得覆盖');
    }
    assert.deepEqual(errors,[]);
    console.log('PASS',base,folder,width,height,'213 107 216 模态、选择、顺序、回显、保存、移除',site?'公网静态':'本地异常与 CSV');
  }finally{await context.close()}
}
(async()=>{
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||(process.platform==='win32'?'chrome':undefined)});
  try{
    for(const [width,height,folder] of [[1280,820,'.'],[375,812,'dist'],[320,640,'dist']]){
      await exercise(browser,width,height,folder,process.env.DIALOG_SITE);
    }
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
