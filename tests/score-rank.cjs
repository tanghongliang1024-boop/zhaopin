'use strict';
const withBrowser=require('./voluntary-browser.cjs');
// No account or live writes. Source rows and independent expected values in estimated-rank-429.md.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const site=process.env.RANK_SITE;
if(site)assert.ok(['https://139.199.78.12/zhaopin/','https://tanghongliang1024-boop.github.io/zhaopin/'].includes(site));
const base=site||'http://rank.test/',evidence=process.env.RANK_EVIDENCE;
const nextYear=JSON.stringify({records:[{type:'rank',year:2027,province:'湖南',category:'物理类',batch:'普通高考',score:600,count:100,cumulative:17200}]});
const nextPin='synthetic-rank-2027.json:sha256-'+require('node:crypto').createHash('sha256').update(nextYear).digest('base64');
function testDirectory(root,mode,fallback){
  if(site||!['missing','rollover','future'].includes(mode))return;
  const file=fallback?'admissions-db/manifest.json':'simulation-index.json';
  const manifest=JSON.parse(fs.readFileSync(path.join(root,file)));
  if(mode==='missing'){
    const hb=manifest.provinces.find(p=>p.province==='湖北');
    hb.files=hb.files.filter(f=>f.type!=='rank');
    if(fallback){hb.yearsByType.rank=[];hb.counts.rank=0}
  }else{
    const hn=manifest.provinces.find(p=>p.province==='湖南');
    hn.files.push({type:'rank',year:2027,records:1,file:'synthetic-rank-2027.json'});
    if(fallback){hn.counts.rank++;hn.yearsByType.rank.unshift(2027)}
  }
  const body=JSON.stringify(manifest);
  return {body,integrity:'sha256-'+require('node:crypto').createHash('sha256').update(body).digest('base64')};
}
async function run(browser,width,height,mode,fallback=false){
  const context=await browser.newContext({viewport:{width,height},serviceWorkers:'block',reducedMotion:'reduce'});
  const page=await context.newPage(),errors=[],trace=[],loads=[];
  const root=width===1280?'.':'dist';
  const fixture=testDirectory(root,mode,fallback),catalogs=[];
  const label=mode+(fallback?'-full':'');
  const shot=async name=>{
    if(!evidence)return;
    fs.mkdirSync(evidence,{recursive:true});
    await page.screenshot({path:path.join(evidence,width+'-'+label+'-'+name+'.png')});
  };
  page.setDefaultTimeout(site?45000:8000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400)errors.push([new URL(r.url()).pathname,r.status()])});
  await page.route('**/*',r=>{
    const req=r.request(),u=new URL(req.url());
    if(!req.url().startsWith(base)||req.method()!=='GET'){
      errors.push([u.origin,req.method()]);return r.abort();
    }
    if(u.pathname.includes('-rank-'))loads.push(path.basename(u.pathname));
    if(site)return r.continue();
    const file=path.join(root,u.pathname.slice(1)||'index.html');
    if(fixture){
      if(file===path.join(root,'index.html')){
        const attr=fallback?'data-simulation-manifest':'data-simulation-index';
        let html=fs.readFileSync(file,'utf8').replace(new RegExp(attr+'="[^"]+"'),attr+'="'+fixture.integrity+'"');
        if(mode!=='missing')html=html.replace('data-rank-integrity="','data-rank-integrity="'+nextPin+' ');
        return r.fulfill({body:html,contentType:'text/html'});
      }
      if(u.pathname.endsWith('/simulation-index.json')){
        catalogs.push('compact');
        if(fallback)return r.abort('failed');
        return r.fulfill({body:fixture.body,contentType:'application/json'});
      }
      if(u.pathname.endsWith('/admissions-db/manifest.json')){
        catalogs.push('full');
        if(fallback)return r.fulfill({body:fixture.body,contentType:'application/json'});
      }
    }
    if(['rollover','future'].includes(mode)&&u.pathname.endsWith('/synthetic-rank-2027.json')){
      return r.fulfill({body:nextYear,contentType:'application/json'});
    }
    if(!fs.existsSync(file)||!fs.statSync(file).isFile()){errors.push([u.pathname,'missing']);return r.abort()}
    return r.fulfill({path:file});
  });
  const form=page.getByRole('dialog',{name:'请填写您的高考信息'});
  const field=name=>form.locator('[name='+name+']');
  const score=form.getByRole('spinbutton',{name:'预估分数'}),rank=form.getByRole('spinbutton',{name:'对应位次'});
  const hint=form.locator('.exam-range');
  const subject=s=>form.locator('input[name=subjects][value="'+s+'"]').click();
  const verify=async(value,pattern,note)=>{
    await hint.filter({hasText:pattern}).waitFor();
    const actual=await rank.inputValue(),txt=await hint.innerText();
    trace.push([note,await field('year').inputValue(),await field('score').inputValue(),actual,txt]);
    assert.equal(actual,value,note);
    assert.match(txt,pattern,note);
    if(value){
      await rank.scrollIntoViewIfNeeded();
      assert.ok(await rank.evaluate(el=>{
        const r=el.getBoundingClientRect(),dialog=el.closest('dialog');
        const ctx=document.createElement('canvas').getContext('2d'),style=getComputedStyle(el);
        ctx.font=[style.fontWeight,style.fontSize,style.fontFamily].join(' ');
        return r.left>=0&&r.right<=innerWidth&&el===document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
          &&ctx.measureText(el.value).width<=el.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight)
          &&dialog.scrollWidth<=dialog.clientWidth;
      }),'对应位次必须完整可见、可点击且弹窗无横向溢出');
    }
  };
  const target=/2026 年.*18384.*18876/;
  const modeTo=async value=>{
    await form.locator('summary').click();
    await field('scoreMode').selectOption(value);
    const label=value==='official'?'高考分数':'预估分数';
    assert.equal(await field('score').getAttribute('aria-label'),label,'成绩状态与分数名称一致');
    assert.equal(await field('score').evaluate(el=>el.closest('.ei-row').querySelector('span').textContent),label);
    await form.locator('summary').click();
  };
  const profile=()=>page.evaluate(()=>GaojiuAdmissions.getProfile());
  const save=async()=>{
    await form.getByRole('button',{name:'保存高考信息',exact:true}).click();
    await form.waitFor({state:'hidden'});await page.locator('#ad-create-plan').waitFor();
  };
  const reopen=async()=>{
    await page.getByRole('link',{name:'修改高考信息',exact:true}).click();
    await form.waitFor();
  };
  await withBrowser.checkPage(context,page,errors,async()=>{
    await page.clock.setFixedTime(new Date('2026-12-29T02:00:00Z'));
    await page.goto(base+'#admissions/profile',{waitUntil:'domcontentloaded'});
    await form.waitFor();
    await field('province').selectOption('湖南');
    await score.fill('600');
    assert.equal(await rank.inputValue(),'','未选首选科目');
    await subject('物理');
    await verify('18876',target,'先输入分数再选首选科目');
    for(const s of ['化学','生物'])await subject(s);
    await verify('18876',target,'完整科目');
    await shot('physics');
    if(mode==='missing'){
      await field('province').selectOption('湖北');
      await verify('',/未收录|暂无.*位次/,'同分缺表不可跨省');
      assert.equal(loads.some(f=>f.includes('province-42-rank')),false);
    }else if(mode==='official'||mode==='legacy'){
      await field('year').selectOption('2026');
      await verify('18876',target,'同年估分自动回填');
      if(mode==='official'){
        await modeTo('official');
        await verify('18876',target,'正式成绩自动回填');
        await save();await page.reload();await reopen();
      }else{
        // 4.1.28 stored plain scores with no way to tell automatic and typed ranks apart.
        await page.evaluate(()=>{
          const legacy={province:'湖南',year:'2026',score:'600',rank:'18876',subjects:['物理','化学','生物'],
            examType:'普通类',batch:'本科批',track:'新高考选科',scoreMode:'estimate'};
          GaojiuChoices.setItem('gaojiu:admissions-profile:1',JSON.stringify(legacy));
        });
        await page.reload();
      }
      await verify('18876',target,'正式成绩或无标记旧数据重新打开');
      assert.doesNotMatch(await hint.innerText(),/已手动填写/,'无明确手填记录的位次不能称用户手填');
      if(mode==='legacy'){
        assert.match(await hint.innerText(),/已保存位次/);
        await save();await reopen();
        await verify('18876',target,'旧数据原样保存');
        assert.match(await hint.innerText(),/已保存位次/);
      }
      await rank.clear();await rank.fill('18876');
      await save();await page.reload();await reopen();
      await verify('18876',target,'与自动值完全相同的手填也应保留来源');
      assert.match(await hint.innerText(),/已手动填写/);
      await form.getByRole('spinbutton',{name:mode==='official'?'高考分数':'预估分数',exact:true}).fill('601');
      await verify('18383',/2026 年.*18383/,'编辑分数后恢复自动值');
      await page.evaluate(()=>GaojiuAdmissions.render());
      await verify('18383',/2026 年.*18383/,'自动状态重绘');
      assert.doesNotMatch(await hint.innerText(),/已手动填写/);
      await save();await reopen();
      await verify('18383',/2026 年.*18383/,'换分后重新保存');
      assert.doesNotMatch(await hint.innerText(),/已手动填写/);
    }else if(mode==='manual'){
      await field('year').selectOption('2029');
      await field('province').selectOption('江西');
      await subject('历史');await score.fill('599');
      const range=/2026 年历史类同分位次 2101–2203/;
      await verify('2203',range,'高一江西历史');
      assert.match(await hint.innerText(),/按同分末位估算/);
      for(const value of ['2188','','2203','2188']){
        await rank.fill(value);
        assert.equal(await rank.inputValue(),value);
        assert.match(await hint.innerText(),range);
        assert.match(await hint.innerText(),value?/已手动填写/:/已清空/);
        assert.doesNotMatch(await hint.innerText(),/按同分末位估算/);
        await shot('manual-'+(value||'clear'));
      }
      await save();await reopen();
      await verify('2188',range,'江西历史保存后手填');
      assert.match(await hint.innerText(),/已手动填写/);
      await rank.clear();
      await page.evaluate(()=>GaojiuAdmissions.render());
      await verify('',range,'手填清空后重绘');
      assert.match(await hint.innerText(),/已清空/);
      await score.fill('600');
      await verify('2100',/2026 年.*2010.*2100/,'更改分数后恢复自动');
      assert.match(await hint.innerText(),/按同分末位估算/);
    }else if(mode==='integrity'){
      await field('year').selectOption('2026');
      await verify('18876',target,'同年估分');
      await save();
      assert.equal((await profile()).rank,'18876');
      await reopen();await verify('18876',target,'重开同年估分');
      await score.fill('600.5');
      await verify('',/精确位次|整数/,'改为无位次的小数');
      await save();
      assert.equal((await profile()).rank,'','同年自动值不能在无匹配后被保留为手填');
      await page.locator('.ad-profile').filter({hasText:'暂无精确位次'}).waitFor();
    }else if(mode==='cold'){
      await save();
      await page.locator('.ad-profile').filter({hasText:'2026 年参考位次 18876'}).waitFor();
      await page.goto(base+'#admissions');
      await page.reload({waitUntil:'domcontentloaded'});
      await page.locator('.ad-profile').filter({hasText:'2026 年参考位次 18876'}).waitFor();
      assert.equal((await profile()).year,'2027');
      await page.getByRole('link',{name:'修改高考信息',exact:true}).click();
      await verify('18876',target,'志愿首页冷启动修改信息');
    }else if(mode==='empty'){
      const card=page.locator('.ad-profile');
      assert.doesNotMatch(await card.innerText(),/位次待查|位次待填/,'未保存资料不能在背景显示查询状态');
      await field('province').selectOption('广东');
      assert.match(await hint.innerText(),/未收录|暂无.*位次/,'不受支持的科类不应提示重复选科');
      assert.equal(await rank.inputValue(),'');
    }else if(mode==='rollover'){
      await field('year').selectOption('2026');
      await verify('18876',target,'未来表不能提前生效');
      await save();
      assert.equal((await profile()).rank,'18876');
      await page.clock.setFixedTime(new Date('2027-09-01T02:00:00Z'));
      await page.reload();
      await reopen();
      await verify('17200',/2027 年.*17101.*17200/,'下一届表生效后，自动值不能被上次保存的同年值挡住');
      await modeTo('official');
      await verify('18876',target,'往届正式成绩仍使用本人当年');
    }else if(mode==='future'){
      // A newer published table must inform the score preview without creating a plan-year rank.
      await field('year').selectOption('2029');
      await verify('18876',target,'高一预估');
      await page.clock.setFixedTime(new Date('2027-09-01T02:00:00Z'));
      await score.fill('600');
      await save();
      await page.locator('.ad-profile').filter({hasText:/2027 年参考位次 17200/}).waitFor();
      const panel=page.locator('.ad-recommend .rec-score');
      assert.match(await panel.innerText(),/2027 年参考同分位次 17101–17200/);
      assert.doesNotMatch(await panel.innerText(),/18876/);
      assert.deepEqual([(await profile()).year,(await profile()).rank],['2029','']);
      await page.getByRole('button',{name:'查看 2026 年历史演练'}).click();
      await page.locator('.ad-recommend .rec-range').filter({hasText:'18384–18876'}).waitFor();
      assert.doesNotMatch(await page.locator('.ad-recommend').innerText(),/17101–17200/);
      await page.getByRole('button',{name:'返回高考信息年份'}).click();
      await panel.waitFor();
      assert.match(await panel.innerText(),/2027 年参考同分位次 17101–17200/);
    }else if(mode==='yearGuard'){
      const panel=page.locator('.ad-recommend .rec-score');
      await modeTo('official');
      await verify('',/未收录|暂无.*位次/,'正式分不预估位次');
      await save();await panel.waitFor();
      assert.match(await panel.innerText(),/2027 年暂无精确同分位次/);
      assert.doesNotMatch(await panel.innerText(),/参考同分|18876/);
      await reopen();await modeTo('estimate');
      await verify('18876',target,'切换预估后可手填');
      await rank.fill('18555');await save();await panel.waitFor();
      assert.equal((await profile()).rank,'18555');
      assert.match(await page.locator('.ad-profile').innerText(),/位次 18555/);
      assert.match(await panel.innerText(),/2027 年暂无精确同分位次/);
      assert.doesNotMatch(await panel.innerText(),/参考同分|18876/);
      await reopen();await score.fill('600.5');await verify('',/精确位次|整数/,'小数不换算');
      await save();await panel.waitFor();
      assert.doesNotMatch(await panel.innerText(),/18384|18876|18555/);
    }else if(mode==='badYear'){
      const panel=page.locator('.ad-recommend .rec-score');
      await page.evaluate(()=>{
        const api=GaojiuAdmissionsFacts,original=api.rankFiles;
        api.rankFiles=async(...args)=>{
          if(!document.querySelector('.ad-recommend'))return original(...args);
          throw Error('synthetic outage on the plan screen');
        };
      });
      await save();await panel.waitFor();
      await page.locator('.ad-profile').filter({hasText:/参考位次暂不可用/}).waitFor();
      assert.match(await panel.innerText(),/参考位次暂不可用/);
      assert.doesNotMatch(await panel.innerText(),/18384|18876/);
      assert.equal((await profile()).rank,'');
      await page.reload({waitUntil:'domcontentloaded'});
      await page.locator('.ad-profile').filter({hasText:/2026 年参考位次 18876/}).waitFor();
      assert.match(await panel.innerText(),/2026 年参考同分位次 18384–18876/);
    }else if(mode==='lateYear'){
      // Block only the saved-profile lookup. Opening history and changing the profile must still work.
      await page.evaluate(()=>{
        const api=GaojiuAdmissionsFacts,original=api.rankFiles;
        window.heldRankCount=0;
        api.rankFiles=async(...args)=>{
          const files=await original(...args);
          if(!document.querySelector('.ad-recommend'))return files;
          window.heldRankCount++;
          if(window.heldRankCount===1)await new Promise(resolve=>{window.unblockSaved=resolve});
          return files;
        };
      });
      await save();
      const view=page.getByRole('button',{name:'查看 2026 年历史演练'});
      await view.waitFor();
      const panel=page.locator('.ad-recommend .rec-score');
      await page.waitForFunction(()=>typeof window.unblockSaved==='function');
      assert.equal(await page.evaluate(()=>window.heldRankCount),1);
      assert.match(await panel.innerText(),/正在查询参考位次/);
      await view.click();
      await page.locator('.rec-history-warning').waitFor();
      assert.match(await page.locator('.rec-range').innerText(),/18384–18876/);
      await reopen();await field('province').selectOption('湖北');
      await verify('23608',/2026 年.*23608/,'新省份估分');
      await save();await panel.waitFor();
      await page.locator('.ad-profile').filter({hasText:/2026 年参考位次 23608/}).waitFor();
      assert.match(await panel.innerText(),/2026 年参考同分位次 23040–23608/);
      await page.evaluate(async()=>{
        const api=GaojiuAdmissionsFacts,original=api.recommendationData;
        window.oldLookupCompleted=false;
        api.recommendationData=async(...args)=>{
          const data=await original(...args);
          if(args[0]==='湖南'&&args[1]==='2026'){
            api.recommendationData=original;
            requestAnimationFrame(()=>{window.oldLookupCompleted=true});
          }
          return data;
        };
        window.unblockSaved();
      });
      await page.waitForFunction(()=>window.oldLookupCompleted);
      assert.match(await panel.innerText(),/2026 年参考同分位次 23040–23608/);
      assert.doesNotMatch(await panel.innerText(),/18384|18876/);
      assert.equal((await profile()).rank,'');
    }else if(mode==='interleave'){
      const hold=async()=>{
        await page.evaluate(()=>{
          const api=GaojiuAdmissionsFacts,original=api.recommendationData;
          window.rankBlocked=new Promise(entered=>{
            api.recommendationData=async(...args)=>{
              api.recommendationData=original;
              const response=await original(...args);
              await new Promise(resolve=>{window.releaseRank=resolve;entered()});
              return response;
            };
          });
        });
      };
      const submitScore=async value=>{await score.fill(value);await page.evaluate(()=>window.rankBlocked)};
      const release=()=>page.evaluate(()=>window.releaseRank());
      await hold();await submitScore('599');await score.fill('601');
      await verify('18383',/2026 年.*18383/,'新输入先返回');
      await release();
      await verify('18383',/2026 年.*18383/,'前一分数迟到');
      await hold();await submitScore('600');await rank.fill('18400');await release();
      await verify('18400',target,'等待中手填');
      assert.match(await hint.innerText(),/已手动填写/,'等待中手填来源');
      await page.evaluate(()=>GaojiuAdmissions.render());
      await verify('18400',target,'重绘保留手填');
      assert.match(await hint.innerText(),/已手动填写/,'重绘保留手填来源');
      await save();
      assert.equal((await profile()).rank,'18400');
      await reopen();
      await verify('18400',target,'手填保存再编辑');
      assert.match(await hint.innerText(),/已手动填写/,'手填保存再编辑来源');
      await hold();await submitScore('601');await save();await release();
      assert.equal((await profile()).rank,'');
      await reopen();
      await verify('18383',/2026 年.*18383/,'输入后立即保存再编辑');
      await page.evaluate(()=>{
        const api=GaojiuAdmissionsFacts,original=api.recommendationData;
        api.recommendationData=async()=>{api.recommendationData=original;throw new Error('offline')};
      });
      await score.fill('600');
      await verify('',/查询失败/,'数据暂时不可用');
      await score.fill('599');
      await verify('19372',/2026 年.*19372/,'再次输入恢复');
    }else{
      await score.fill('601');
      await verify('18383',/2026 年.*18383/,'分数变化');
      await score.fill('600');
      await verify('18876',target,'重新输入');
      await subject('历史');
      await verify('2139',/2026 年.*2065.*2139/,'湖南历史');
      await shot('history');
      await field('province').selectOption('江西');
      await verify('2100',/2026 年.*2010.*2100/,'江西历史');
      await subject('物理');
      await verify('15022',/2026 年.*14630.*15022/,'江西物理');
      await score.fill('698');
      await verify('',/精确位次/,'合并分数段不能伪造精确值');
      await field('province').selectOption('湖北');await score.fill('600');
      await verify('23608',/2026 年.*23040.*23608/,'湖北物理 w1 第三栏 27 行');
      await subject('历史');
      await verify('3275',/2026 年.*3135.*3275/,'湖北历史 l1 第二栏 38 行');
      await score.fill('672');await verify('',/精确位次/,'未列分数不按相邻位次补齐');
      await score.fill('600');await subject('物理');
      await verify('23608',/2026 年.*23608/,'返回湖北物理');
      await shot('hubei');
      await field('province').selectOption('湖南');
      await verify('18876',target,'返回湖南');
      await modeTo('official');
      await verify('',/未收录|暂无.*位次/,'正式成绩不能继承参考位次');
      await modeTo('estimate');
      await verify('18876',target,'恢复估分');
      await score.clear();
      assert.equal(await rank.inputValue(),'');
      assert.doesNotMatch(await hint.innerText(),/18876/);
      await score.fill('600.5');await verify('',/精确位次|整数/,'小数不向下取整');
      await score.fill('600');await verify('18876',target,'再次输入');
      await page.evaluate(()=>GaojiuAdmissions.render());
      await verify('18876',target,'重绘后仍是跨年参考');
      await save();
      await page.locator('.ad-profile').filter({hasText:/2026 年参考位次 18876/}).waitFor();
      const stored=await profile();
      assert.deepEqual([stored.year,stored.score,stored.rank],['2027','600','']);
      await shot('summary');
      await reopen();
      await verify('18876',target,'保存后再编辑');
      assert.ok(loads.includes('province-43-rank-2026-01.json')&&loads.includes('province-36-rank-2026-01.json'));
    }
    assert.deepEqual(errors,[]);
    if(fixture){
      const each=fallback?['compact','full']:['compact'];
      assert.deepEqual(catalogs,mode==='rollover'?[...each,...each]:each,label);
    }
  },{
    failure:e=>{console.error('FAIL',width,label,e.message,trace.slice(-1));return shot('failure')},
    record:()=>{
      if(evidence)fs.writeFileSync(path.join(evidence,width+'-'+label+'.json'),JSON.stringify({base,width,height,mode,trace,loads,errors,...(fixture?{catalogs,fallback}:{})},null,2));
    },
  });
  console.log('PASS',site||root,width,height,label,trace.length,'次位次核对',loads.join(','));
}
(async()=>{
  const cases=[[1280,820,'lookup'],[375,812,'lookup'],[320,640,'lookup'],[375,812,'manual'],[320,640,'official']];
  if(!site)cases.push([1280,820,'missing'],[1280,820,'legacy'],[375,812,'interleave'],[1280,820,'rollover'],[375,812,'integrity'],[1280,820,'cold'],[320,640,'empty'],
    [375,812,'future'],[320,640,'yearGuard'],[1280,820,'badYear'],[375,812,'lateYear'],
    [1280,820,'missing',true],[1280,820,'rollover',true],[375,812,'future',true]);
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||(process.platform==='win32'?'chrome':undefined)});
  const failed=[];
  await withBrowser(browser,async()=>{
    for(const args of cases)try{await run(browser,...args)}catch(e){
      console.error('Rank scenario failed',...args,e.message);
      failed.push(e);
    }
    if(!site&&!evidence)await require('./fixtures/admissions-closing.cjs')(browser,[
      ['rank',b=>run(b,1280,820,'missing',true)],
    ]);
    if(failed.length)throw new AggregateError(failed,'对应位次 '+failed.length+' 个场景未通过');
  });
})().catch(err=>{console.error(err);process.exitCode=1});
