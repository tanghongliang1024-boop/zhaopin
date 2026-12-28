import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import path from 'node:path';
import {chromium} from 'playwright';

// Two isolated browser stores. Only auth/session discovery and the unrelated
// ordinary choices list are synthesized. Every admissions read, CAS and retry
// goes through the built account adapter and the local workerd / D1 / PG stack.
export async function verifyAdmissionsClients({owner,call,dispatch,clear}){
  const profile='gaojiu:admissions-profile:1',plans='gaojiu:admissions-plans:1';
  const first={province:'湖南',year:'2026',subjects:['物理','化学','生物'],track:'新高考选科',
    batch:'本科批',examType:'普通类',score:'600',rank:'18876',scoreMode:'estimate'};
  const start={activeId:'a',plans:{a:{province:'湖南',year:'2026',id:'a',name:'双端演练',
    createdAt:'2026-12-28T07:00:00.000Z',updatedAt:'2026-12-28T07:00:00.000Z',entries:{}}}};
  const read=async key=>(await call({op:'legacy.read'})).choices.find(x=>x.choice_key===key);
  async function seedAfterClear(){
    for(const [key,value] of [[profile,first],[plans,start]]){
      assert.deepEqual(await read(key),{choice_key:key,revision:1,value:null});
      const result=await call({op:'legacy.save',key,value,expectedRevision:1,commandId:randomUUID()});
      assert.equal(result.revision,2);
      assert.deepEqual((await read(key)).value,value);
    }
  }
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||(process.platform==='win32'?'chrome':undefined)});
  const base='https://client.test/',endpoint=base+'api/journey/v4';
  const errors=[],saves=[],barriers=new Map();
  const refresh=page=>page.evaluate(()=>GaojiuChoices.refresh());
  const button=(p,name)=>p.getByRole('button',{name,exact:true});
  const snapshot=(page,key)=>page.evaluate(k=>JSON.parse(GaojiuChoices.getItem(k)),key);
  async function client(which){
    const p=await browser.newPage({viewport:{width:which==='A'?375:1280,height:812},serviceWorkers:'block'});
    p.setDefaultTimeout(12000);
    p.on('pageerror',e=>errors.push(e.message));
    await p.clock.setFixedTime(new Date(which==='B'?'2026-12-28T08:56:00Z':'2026-12-28T08:00:00Z'));
    await p.addInitScript(id=>{
      const session={user:{id,email:'synthetic@example.test'},access_token:'isolated-test-only'};
      window.GAOJIU_CLOUD={url:location.origin,publishableKey:'local',journeyUrl:location.origin+'/api/journey/v4'};
      window.supabase={createClient:()=>({auth:{onAuthStateChange(){},getSession:async()=>({data:{session}})}})};
    },owner);
    await p.route('**/*',async route=>{
      const request=route.request(),url=new URL(request.url());
      try{
        assert.equal(url.origin,new URL(base).origin);
        if(request.url()===endpoint&&request.method()==='POST'){
          const body=request.postDataJSON();
          assert.ok(['legacy.read','legacy.save'].includes(body.op));
          if(which==='A'&&body.op==='legacy.save')await barriers.get(body.key)?.promise;
          const response=await dispatch(body);
          if(body.op==='legacy.save')saves.push([which,body.key,body.expectedRevision,response.status]);
          return route.fulfill({contentType:'application/json',body:await response.text(),status:response.status});
        }
        assert.equal(request.method(),'GET');
        if(url.pathname==='/rest/v1/gaojiu_choices'){
          assert.equal(url.searchParams.get('user_id'),'eq.'+owner);
          return route.fulfill({json:[]});
        }
        if(url.pathname==='/account-config.js'||url.pathname.startsWith('/supabase-')){
          return route.fulfill({contentType:'application/javascript',body:'/* synthetic session installed above */'});
        }
        const file=path.resolve('dist',decodeURIComponent(url.pathname.slice(1))||'index.html');
        assert.ok(file.startsWith(path.resolve('dist')+path.sep));
        return await route.fulfill({path:file});
      }catch(error){
        errors.push([which,url.pathname,error.message]);return route.abort();
      }
    });
    await p.goto(base+'#admissions/plans');
    await refresh(p);
    assert.deepEqual(await snapshot(p,profile),which==='empty'?null:first);
    assert.deepEqual(await snapshot(p,plans),which==='empty'?null:start);
    return p;
  }
  try{
    // A first offline edit can race an explicit account clear of previously empty data.
    const fresh=await client('empty');
    await fresh.context().setOffline(true);
    await fresh.waitForFunction(()=>!navigator.onLine);
    const edits=[[profile,first,'高考信息'],[plans,start,'志愿表']];
    for(const [key,value] of edits){
      await fresh.evaluate(([k,v])=>GaojiuChoices.setItem(k,JSON.stringify(v)),[key,value]);
      assert.deepEqual(await snapshot(fresh,key),value);
      assert.equal((await read(key))?.revision??0,0);
    }
    await clear();
    await fresh.context().setOffline(false);
    await fresh.waitForFunction(()=>navigator.onLine);
    await refresh(fresh);
    assert.deepEqual(saves.filter(x=>x[3]===200),[],'stale offline edit must never overwrite a newer clear');
    for(const [key,value,label] of edits){
      assert.deepEqual(await read(key),{choice_key:key,value:null,revision:1});
      const conflict=await fresh.evaluate(k=>GaojiuChoices.conflict(k),key);
      assert.deepEqual(conflict.local,value);assert.equal(conflict.remote,null);
      await button(fresh.locator('[data-ad-conflict="'+label+'"]'),'核对两版').click();
      const dialog=fresh.getByRole('dialog',{name:'核对'+label,exact:true});
      assert.match(await dialog.innerText(),/该版没有保留记录/);
      await button(dialog,'保留已同步版').click();
      await button(dialog,'确认选择').click();await refresh(fresh);
      assert.equal(await snapshot(fresh,key),null);
      assert.equal(await fresh.evaluate(k=>GaojiuChoices.conflict(k),key),null);
    }
    assert.deepEqual(saves.filter(x=>x[3]===200),[]);
    await fresh.context().close();
    console.log('Empty to cleared revision for both offline admissions records, no automatic republishing, confirmed empty copies.');
    await seedAfterClear();
    const a=await client('A'),b=await client('B');
    const race=async(key,update,expected=2)=>{
      const startAt=saves.length;
      const gate=Promise.withResolvers();barriers.set(key,gate);
      try{
        await Promise.all([a.waitForRequest(req=>req.url()===endpoint&&req.method()==='POST'&&req.postDataJSON().key===key),update(a)]);
        await update(b);await refresh(b);
        assert.equal((await read(key)).revision,expected+1);
      }finally{barriers.delete(key);gate.resolve()}
      await refresh(a);
      assert.deepEqual(saves.slice(startAt).filter(row=>row[1]===key).slice(0,2),[['B',key,expected,200],['A',key,expected,409]]);
    };
    await race(plans,async p=>{
      await p.locator('[data-rec-search]').fill('武汉大学');
      await p.locator('.rec-expand[data-group="213"]').first().click();
      const picker=p.getByRole('dialog',{name:'可填专业',exact:true});
      await button(picker,'加入志愿表').click();
      await button(picker,'保存志愿').click();
      await p.locator('.rec-saved').waitFor();
    });
    const sameMajor=await read(plans),remote=sameMajor.value;
    assert.equal(sameMajor.revision,3,'an equivalent save must not write a fourth revision');
    assert.equal(remote.plans.a.updatedAt,'2026-12-28T08:56:00.000Z');
    const rows=Object.values(remote.plans.a.entries).filter(Boolean);
    assert.equal(rows.length,1,'simultaneous saves must not duplicate the major');
    assert.deepEqual([rows[0].schoolId,rows[0].groupCode,rows[0].planMajor],['whu','213','药学(中外合作办学)']);
    await refresh(b);
    for(const p of [a,b]){
      assert.deepEqual(await snapshot(p,plans),remote);
      assert.equal(await p.evaluate(k=>GaojiuChoices.status(k).phase,plans),'synced');
      await button(p,'志愿表(1)').click();
      const group=p.locator('.vs-main .vs-row[data-index="1"]');
      await button(group,'已填专业1').click();
      assert.deepEqual(await group.locator('.vs-major-info h4').allTextContents(),['药学(中外合作办学)']);
    }
    const mine={...first,score:'601',rank:'18383'},theirs={...first,year:'2027',rank:''};
    await race(profile,p=>p.evaluate(([key,value])=>GaojiuChoices.setItem(key,JSON.stringify(value)),[profile,p===a?mine:theirs]));
    assert.deepEqual(await read(profile),{choice_key:profile,revision:3,value:theirs});
    assert.deepEqual(await snapshot(a,profile),theirs);
    await button(a,'核对两版').click();
    const compare=a.getByRole('dialog',{name:'核对高考信息',exact:true});
    assert.match(await compare.innerText(),/高三2027年高考/);
    assert.match(await compare.innerText(),/往届2026年高考/);
    await button(compare,'采用本机版').click();
    assert.equal((await read(profile)).revision,3);
    await button(compare,'确认选择').click();
    await refresh(a);await refresh(b);
    assert.deepEqual(await read(profile),{choice_key:profile,revision:4,value:mine});
    assert.deepEqual(saves.filter(x=>x[0]!=='empty'&&x[1]===profile),[['B',profile,2,200],['A',profile,2,409],['A',profile,3,200]]);
    for(const p of [a,b]){
      await p.reload();await refresh(p);
      assert.deepEqual(await snapshot(p,profile),mine);
      assert.deepEqual(await snapshot(p,plans),remote);
      assert.equal(await p.locator('[data-ad-conflict]').count(),0);
    }
    await button(a.locator('.vs-sheet'),'新建').click();
    await button(a.getByRole('dialog',{name:'新建志愿表'}),'确定').click();
    await refresh(a);await refresh(b);
    const prior=await read(plans),active=prior.value.activeId,current=prior.value.plans[active];
    assert.notEqual(active,'a');assert.deepEqual(current.entries,{});
    assert.deepEqual(prior.value.plans.a,remote.plans.a);
    for(const p of [a,b]){
      await p.evaluate(()=>{location.hash='admissions/plans'});
      await p.locator('[data-rec-search]').waitFor();
      assert.equal(await p.locator('#ad-plan-select').inputValue(),active);
    }
    await race(plans,async p=>{
      const code=p===a?'213':'107';
      await p.locator('[data-rec-search]').fill('武汉大学');
      const card=p.locator('.rec-expand[data-group="'+code+'"]').first();
      await card.click();
      const picker=p.getByRole('dialog',{name:'可填专业',exact:true});
      const target=p===a?picker:picker.locator('.md-card').filter({hasText:'法学'});
      await button(target,'加入志愿表').click();
      await button(picker,'保存志愿').click();
      await p.locator('.rec-saved').waitFor();
      assert.equal(await card.innerText(),'志愿1·已选1');
    },prior.revision);
    const stored=await read(plans);
    assert.equal(stored.revision,prior.revision+1,'a competing claim to slot 1 requires confirmation');
    assert.deepEqual(Object.values(stored.value.plans[active].entries).filter(Boolean).map(e=>e.groupCode),['107']);
    await button(a,'核对两版').click();
    assert.doesNotMatch(await a.locator('.ad-status').innerText(),/志愿已保存到/,'during competing slot review');
    const versions=a.getByRole('dialog',{name:'核对志愿表',exact:true}).locator('.ad-versions section');
    assert.equal(await versions.count(),2);
    for(const [index,code] of ['213','107'].entries()){
      const contents=await versions.nth(index).innerText();
      assert.ok(contents.includes(current.name));
      const candidate=contents.split(current.name).at(-1).split(start.plans.a.name)[0];
      assert.ok(candidate.includes('志愿1')&&candidate.includes(code+' 组'),candidate);
    }
    await button(a,'保留已同步版').click();await button(a,'确认选择').click();
    await refresh(a);
    assert.deepEqual(await snapshot(a,plans),stored.value);
    assert.doesNotMatch(await a.locator('.ad-status').innerText(),/志愿已保存到/,'after choosing the other group');
    assert.deepEqual(await read(plans),stored);
    // Exercise the account button and verify the receipt against the actual
    // store on the last free slot, then when the next import cannot fit.
    const filled=structuredClone(stored.value);
    for(let index=0;index<27;index++){
      const id='slot'+index;
      filled.plans[id]={...start.plans.a,id,name:'容量测试'+index};
    }
    assert.equal(Object.keys(filled.plans).length,29);
    const seeded=await call({op:'legacy.save',key:plans,value:filled,expectedRevision:stored.revision,commandId:randomUUID()});
    await refresh(b);
    const guestImport=async id=>{
      const guest={activeId:id,plans:{[id]:{...start.plans.a,id,name:'本机访客'+id}}};
      await b.evaluate(([key,value])=>localStorage.setItem(key,JSON.stringify(value)),[plans,guest]);
      await b.locator('#accountEntry').click();
      const dialog=b.locator('#accountDialog');
      await button(dialog,'合并本机访客记录').click();
      const status=dialog.locator('[data-status]');
      await status.filter({hasText:/合并|未导入|失败|未完成|同步/}).waitFor();
      const receipt=await status.innerText();
      await dialog.locator('[data-close]').click();
      assert.deepEqual(await b.evaluate(k=>JSON.parse(localStorage.getItem(k)),plans),guest);
      return {receipt,guest};
    };
    const last=await guestImport('last');
    assert.equal(last.receipt,'已合并本机访客记录。');
    const full=await read(plans);
    assert.equal(full.revision,seeded.revision+1);
    assert.deepEqual(full.value,{...filled,plans:{...filled.plans,...last.guest.plans}});
    const count=saves.length;
    const extra=await guestImport('extra');
    assert.match(extra.receipt,/未导入.*志愿表.*30/);
    assert.doesNotMatch(extra.receipt,/已合并/);
    assert.equal(saves.length,count);
    assert.deepEqual(await read(plans),full);
    assert.deepEqual(await snapshot(b,plans),full.value);
    console.log('Account import button matched persisted data for 29+1 and 30+1; both guest originals retained.');
    assert.deepEqual(errors,[]);
    console.log('Two Chrome contexts, account-service, workerd, D1, PostgREST and PostgreSQL: three 409 conflicts, one 213 major, confirmed profile, reload and implicit slot protection passed.');
  }catch(error){console.error({errors,saves});throw error}
  finally{await browser.close()}
}
