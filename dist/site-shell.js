(() => {
  'use strict';
  const sections = {home:document.getElementById('portalApp'),admissions:document.getElementById('admissionsApp'),careers:document.getElementById('careersApp'),my:document.getElementById('myApp'),growth:document.getElementById('growthApp')};
  const identity = window.GaojiuIdentity;
  const names = {admissions:'高考志愿',careers:'招聘就业'};
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const record = key => {try {return JSON.parse(window.GaojiuChoices.getItem(key));} catch {return null;}};
  let previous = identity.state(), landingAfterAccount = false;
  const chooser = document.createElement('dialog');
  chooser.id = 'identityDialog';
  chooser.setAttribute('aria-labelledby','identityDialogTitle');
  document.body.append(chooser);
  const context = document.createElement('div');
  context.className = 'gj-identity-context';
  context.hidden = true;
  document.getElementById('siteMain').prepend(context);
  function moduleForHash() {
    const key = location.hash.slice(1).split('?')[0];
    // The account SDK consumes key=value fragments after the entry links are available.
    if (!key || key === 'home' || key.includes('=')) return 'home';
    if (key === 'admissions' || key.startsWith('admissions/')) return 'admissions';
    if (key === 'growth' || key.startsWith('growth/')) return 'growth';
    return key === 'my' ? 'my' : 'careers';
  }
  function candidateSummary() {
    const p = record('gaojiu:admissions-profile:1');
    if (!p || !p.province) return '设置生源省份、选科与成绩，开始整理自己的志愿方案。';
    return [p.province,p.year ? p.year+'年高考' : '',Array.isArray(p.subjects)?p.subjects.join(' / '):p.subjects].filter(Boolean).join(' · ');
  }
  function careerSummary() {
    const p = record('xiangqi:eligibility:1');
    if (!p || ![p.year,p.education,p.major,p.city].some(Boolean)) return '设置毕业届别、学历、实际专业与意向工作地。';
    return [p.year?p.year+'届':'',p.education,p.major,p.city?'意向工作地 '+p.city:''].filter(Boolean).join(' · ');
  }
  function entryCounts() {
    const admissions = window.GaojiuAdmissionsData;
    return {
      schools: admissions?.schools?.length,
      majors: admissions?.majors?.length,
      companies: Array.isArray(window.RECRUITMENT) ? new Set(window.RECRUITMENT.map(row=>row.company).filter(Boolean)).size : undefined,
      positions: window.POSITIONS?.length
    };
  }
  function refreshEntryCounts() {
    const counts = entryCounts();
    document.querySelectorAll('[data-entry-count]').forEach(el=>{
      const count=counts[el.dataset.entryCount];
      if(Number.isInteger(count))el.textContent=count.toLocaleString('zh-CN');
    });
  }
  // The same links stay clickable (and focused) while account state resolves.
  function syncChooser(root) {
    const state=identity.state();
    let note=state.owner?'默认身份跟随当前账号保存，登录其他设备后也会恢复。':'未登录时保存在此浏览器，登录后使用账号自己的默认身份。';
    if(!state.canChoose) {
      note=state.ready?(state.phase==='offline'?'浏览器当前离线，联网后可以重新读取默认身份。':'暂未读到账号的默认身份，可以稍后重新读取。'):'';
      note+='直接浏览不会更改默认身份。';
    }
    root.querySelector('.gj-sync-note').textContent=note;
    root.querySelector('[data-shell-action="retry-identity"]').hidden=!state.ready||state.canChoose;
    for(const card of root.querySelectorAll('[data-entry]')) {
      const type=card.dataset.entry, actions=card.querySelector('.gj-entry-actions');
      const current=state.canChoose&&state.identity===type;
      const suggested=state.canChoose&&!state.identity&&state.suggested===type;
      let button=actions.querySelector('button');
      if(!state.canChoose)button?.remove();
      else {
        if(!button) {
          button=document.createElement('button');
          button.type='button';
          button.className='gj-secondary';
          button.dataset.chooseIdentity=type;
          actions.append(button);
        }
        button.textContent=current?'保留此身份并进入':'设为默认并进入';
      }
      card.querySelector('.gj-identity-current')?.remove();
      if(current||suggested) {
        const tip=document.createElement('p');
        tip.className='gj-identity-current';
        tip.textContent=current?'当前默认身份':'你上次查看的模块 · 请确认选择';
        actions.after(tip);
      }
    }
  }
  function home() {syncChooser(sections.home);}
  function profileCard(type) {
    return type === 'admissions' ? `<section class="gj-profile-card"><h2>高考信息</h2><p>${esc(candidateSummary())}</p><ul class="gj-record-links"><li><a href="#admissions/profile">考生资料 <small>省份 · 选科 · 成绩</small></a></li><li><a href="#admissions/plans?view=sheet">我的志愿草稿</a></li><li><a href="#admissions/schools?favorites=1">收藏的院校</a></li><li><a href="#admissions/majors?favorites=1">收藏的专业</a></li></ul></section>` : `<section class="gj-profile-card"><h2>我的求职档案</h2><p>${esc(careerSummary())}</p><ul class="gj-record-links"><li><a href="#positions?preferences=1">选岗偏好 <small>届别 · 专业 · 工作地</small></a></li><li><button type="button" data-shell-action="resume">我的简历</button></li><li><a href="#saved">岗位与公告收藏</a></li><li><a href="#tracking">我的投递与考试安排</a></li><li><button type="button" data-shell-action="papers">试卷资料与练习记录</button></li></ul></section>`;
  }
  function my() {
    const user = window.GaojiuAccount?.user(), state = identity.state(), active = state.identity;
    const wasExpanded = sections.my.querySelector('.gj-other-records')?.open;
    sections.my.innerHTML = `<div class="gj-my-heading"><div><p class="gj-eyebrow">${active?names[active]+' · 个人中心':'一个账号，陪伴不同阶段'}</p><h1>我的高就</h1><p>${user?esc(user.email):'登录后，将默认身份和个人资料保存到账号。'}</p></div><button type="button" class="gj-secondary" data-shell-action="account">${user?'管理账号':'登录 / 注册'}</button></div><section class="gj-identity-setting"><div><strong>默认身份：${active?names[active]:'尚未确认'}</strong><p>下次打开高就，直接进入对应首页。</p></div><button type="button" class="gj-secondary" data-shell-action="switch-identity">${active?'切换身份':'选择身份'}</button></section>${active?profileCard(active):'<p class="gj-sync-note">请先确认默认身份，也可以从下方查看已有资料。</p>'}<details class="gj-other-records" ${active?'':'open'}><summary>${active?'另一阶段的资料':'全部个人资料'}</summary><p>查看资料不会改变默认身份。</p>${active?profileCard(active==='admissions'?'careers':'admissions'):`<div class="gj-profile-grid">${profileCard('admissions')}${profileCard('careers')}</div>`}</details><section class="gj-profile-card"><h2>我的成长规划</h2><p>独立记录职业目标、能力证据、学期任务与历史快照。</p><a class="gj-primary" href="#growth">进入成长规划</a></section><p class="gj-sync-note" data-shell-sync></p>`;
    if(wasExpanded)sections.my.querySelector('.gj-other-records').open=true;
    syncNote();
  }
  function chrome() {
    const current = moduleForHash(), state = identity.state(), active = state.identity;
    document.body.dataset.identity = active || 'unconfirmed';
    document.getElementById('identityBrand').textContent = active ? '高就 · '+names[active] : '高就';
    document.getElementById('identitySwitch').textContent = active ? '切换身份' : '选择身份';
    const links = active==='admissions' ? [['#home','首页'],['#admissions/schools','院校专业'],['#admissions/plans','志愿方案'],['#my','我的']] : active==='careers' ? [['#home','首页'],['#positions?find=1','找岗位'],['#tracking','我的投递'],['#my','我的']] : [['#home','首页'],['#admissions','高考志愿'],['#positions','招聘就业'],['#my','我的']];
    links.splice(links.length-1,0,['./journey.html','生涯规划'],['#growth','成长规划'],['./graduate.html','毕业选岗']);
    function isActive(href) {
      if(href==='#growth') return current==='growth';
      if(href==='#home') return current==='home'||(active==='admissions'&&location.hash==='#admissions')||(active==='careers'&&location.hash==='#positions');
      if(href==='#admissions/schools')return /^#admissions\/(school|major)/.test(location.hash);
      if(href==='#admissions/plans')return location.hash.startsWith(href);
      if(href==='#positions?find=1')return current==='careers'&&!['#positions','#tracking'].includes(location.hash);
      return location.hash===href;
    }
    const shortNames={'高考志愿':'志愿','招聘就业':'就业','生涯规划':'生涯','成长规划':'成长','毕业选岗':'选岗','院校专业':'院校','志愿方案':'方案','找岗位':'岗位','我的投递':'投递'};
    document.querySelectorAll('.gj-global-nav,.gj-bottom-nav').forEach(nav=>{
      const compact=nav.classList.contains('gj-bottom-nav');
      nav.style.setProperty('--gj-nav-count',String(links.length));
      nav.innerHTML=links.map(([href,label])=>`<a href="${href}" aria-label="${label}"${isActive(href)?' class="active" aria-current="page"':''}>${compact?shortNames[label]||label:label}</a>`).join('');
    });
    const cross = active && ['admissions','careers'].includes(current) && current!==active;
    context.hidden=!cross;
    context.innerHTML=cross?`<span>正在查看${current==='careers'?'招聘内容':'高考志愿'}，默认身份仍为${names[active]}。</span><a href="#home">返回${names[active]}首页</a>`:'';
  }
  function syncNote() {document.querySelectorAll('[data-shell-sync]').forEach(el=>{el.textContent=window.GaojiuChoices?.describe()||'资料保存在此浏览器。';});}
  // Each URL runs once. Failed requests can be retried without executing a
  // partially successful workbook or registering handlers a second time.
  const resources=new Map();
  function loadAsset(source,decorative) {
    const key=source.getAttribute('src')||source.getAttribute('href');
    const schedule=start=>window.GaojiuBundledAssets?.enqueue(start,navigation,decorative) ?? start();
    const previous=resources.get(key);
    if(previous?.visit===navigation)return previous.request;
    // When two visits need the same live request, retain its place in the
    // new queue so a second large table cannot overtake it.
    if(previous?.started)return schedule(()=>previous.request);
    const entry={visit:navigation,started:false};
    const attach=()=>new Promise((resolve,reject)=>{
      if(entry.visit!==navigation){reject(new Error('Left section before loading '+key));return;}
      entry.started=true;
      const el=document.createElement(source.localName);
      for(const attr of source.attributes)el.setAttribute(attr.name,attr.value);
      el.onload=()=>resolve();
      el.onerror=()=>{el.remove();reject(new Error(key));};
      document.head.append(el);
    });
    entry.request=schedule(attach);
    resources.set(key,entry);
    entry.request.catch(()=>{if(resources.get(key)===entry)resources.delete(key);});
    return entry.request;
  }
  function loadGroup(id) {
    return Promise.all(Array.from(document.getElementById(id).content.children,
      source=>loadAsset(source,id==='careerArt')));
  }
  const accountReady=window.GaojiuAccount?Promise.resolve():
    new Promise(resolve=>document.addEventListener('DOMContentLoaded',resolve,{once:true}));
  const loadPapers=()=>loadGroup('examMaterials').then(()=>loadGroup('paperTools'));
  async function loadBoard(visit) {
    await Promise.all([
      loadGroup('boardBase').then(()=>visit===navigation?loadGroup('boardWorkbook'):null),
      loadGroup('boardFeatures')
    ]);
    if(visit!==navigation)return;
    await loadGroup('boardUpdates');
    await window.JOB_UPDATES_READY;
    if(visit===navigation)await loadGroup('boardApp');
  }
  window.loadGaojiuAdmissionsDirectory=()=>loadGroup('admissionsDirectory');
  function loadAdmissions(path) {
    const required=[loadGroup('admissionsCore')];
    if(['schools','school','majors','major','plans','data'].includes(path))required.push(window.loadGaojiuAdmissionsDirectory());
    if(path==='plans'||path==='profile')required.push(loadGroup('admissionsSimulation'));
    if(path==='plans')required.push(loadGroup('admissionsPlans'));
    if(path==='data')required.push(loadGroup('admissionsQuery'));
    if(path==='school')required.push(loadGroup('schoolProfile'));
    return Promise.all(required);
  }
  const sectionStatus=document.getElementById('sectionStatus');
  const retrySection=sectionStatus.querySelector('button');
  function feedback(message='',retry=null) {
    sectionStatus.hidden=!message;
    sectionStatus.querySelector('span').textContent=message;
    retrySection.hidden=!retry;
    retrySection.onclick=retry;
  }
  let navigation=0, toolRequest=0;
  const toolFeedback=document.createElement('div');
  toolFeedback.hidden=true;
  toolFeedback.className='gj-section-status';
  toolFeedback.setAttribute('role','status');
  function clearToolFailure() {
    toolFeedback.remove();
    toolFeedback.replaceChildren();
  }
  function toolFailure(host,message,retry) {
    const button=document.createElement('button');
    button.type='button';
    button.className='gj-secondary';
    button.textContent='重试';
    button.onclick=retry;
    toolFeedback.replaceChildren(message,button);
    toolFeedback.hidden=false;
    host.append(toolFeedback);
  }
  function careerExtras(visit) {
    // Neither the decoration nor the tool menu is required to search jobs.
    const menu=document.getElementById('careerToolsNav');
    loadGroup('careerTools').then(()=>{
      if(menu.contains(toolFeedback))clearToolFailure();
    }).catch(()=>{
      if(visit===navigation)toolFailure(menu,'求职工具暂时无法打开。',()=>careerExtras(visit));
    });
    const skyline=document.getElementById('skyline');
    if(window.GaojiuBundledAssets&&matchMedia('(max-width:760px)').matches)skyline.hidden=true;
    else loadGroup('careerArt').then(()=>{if(visit===navigation)skyline.hidden=false;})
      .catch(()=>{if(visit===navigation)skyline.hidden=true;});
  }
  async function openCareerTool(name,options) {
    const request=++toolRequest, visit=navigation, owner=identity.state().owner;
    // Job details may change in the same route while exam materials arrive.
    const detail=()=>document.querySelector('#detail[open] #dialogTitle');
    const source=detail();
    const current=()=>visit===navigation&&request===toolRequest&&owner===identity.state().owner&&source===detail();
    clearToolFailure();
    try {
      if(name==='exam') {
        await loadGroup('examMaterials');
        await loadGroup('examPractice');
        if(current())window.ExamPrep.open(options);
        return;
      }
      const views={resume:'profileTool',assessment:'profileTool',guide:'guideTool'};
      const view=name==='papers'?loadPapers():views[name]?loadGroup(views[name]):null;
      await Promise.all([loadGroup('careerTools'),view]);
      if(current())window.CareerTools.open(name,options);
    } catch {
      if(!current())return;
      // The dialog is reused. Keep a retry with the content that requested it.
      const host=source?.closest('#detailBody')||document.querySelector('#careerToolsDialog[open] [data-tool]')||
        (moduleForHash()==='my'?sections.my:document.getElementById('careerToolsNav'));
      toolFailure(host,'求职工具加载失败。',()=>{
        if(current())openCareerTool(name,options);
        else clearToolFailure();
      });
    }
  }
  // Legacy board controls call this entry until the real exam module takes over.
  window.ExamPrep={open:role=>openCareerTool('exam',role)};
  window.openGaojiuResume=()=>openCareerTool('resume');
  window.openGaojiuPapers=options=>openCareerTool('papers',options);

  const careerLanding=document.getElementById('careerLanding');
  careerLanding.querySelector('form').addEventListener('submit',event=>{
    event.preventDefault();
    const search=event.target.elements.search.value.trim();
    location.hash='positions?'+new URLSearchParams(search?{search}:{find:'1'});
  });
  async function showSection(current,visit) {
    const route=location.hash.split('?')[0];
    const landing=location.hash==='#positions';
    sections.careers.toggleAttribute('data-landing',landing);
    careerLanding.hidden=!landing;
    feedback();
    clearToolFailure();
    const deferExtras=current==='careers'&&!landing&&!!window.GaojiuBundledAssets;
    if(current==='careers'&&!deferExtras)careerExtras(visit);
    try {
      if(current==='admissions') {
        const path=route.split('/')[1];
        sections.admissions.hidden=true;
        document.getElementById('admissionShortcuts').hidden=!!path;
        if(path)feedback('正在读取高考志愿资料…');
        await loadAdmissions(path);
        if(visit!==navigation)return;
        sections.admissions.hidden=false;
        window.GaojiuAdmissions.render();
        document.getElementById('admissionShortcuts').hidden=true;
      } else if(current==='careers'&&!landing) {
        if(!boardReady)feedback('正在读取岗位明细…');
        await loadBoard(visit);
        if(visit===navigation)preferences();
      } else if(current==='growth') {
        const jobs=route==='#growth/jobs';
        sections.growth.hidden=true;
        sections.growth.toggleAttribute('data-jobs-pending',jobs&&!boardReady);
        if(jobs&&!boardReady)feedback('正在读取岗位明细…');
        await Promise.all([accountReady,jobs?loadBoard(visit):null]);
        if(visit!==navigation)return;
        await loadGroup('growthModule');
        if(visit!==navigation)return;
        sections.growth.removeAttribute('data-jobs-pending');
        sections.growth.hidden=false;
        window.dispatchEvent(new Event('gaojiu:growth-route'));
      }
      if(visit===navigation)feedback();
    } catch {
      if(visit===navigation)feedback('此栏目的资源加载失败。可以重试，或先浏览其他栏目。',render);
    } finally {
      if(deferExtras&&visit===navigation)careerExtras(visit);
    }
  }
  let boardReady=false;
  function preferences() {
    if(moduleForHash()!=='careers')return;
    const params = new URLSearchParams(location.hash.split('?')[1]);
    const box=document.getElementById('eligibilityBox');
    if(params.get('preferences')==='1') {
      box.open=true;
      if(box.querySelector('form'))requestAnimationFrame(()=>{box.scrollIntoView({block:'start'});box.querySelector('[name=year]')?.focus({preventScroll:true});});
    } else if(location.hash.startsWith('#positions?')&&['find','search','career','major'].some(key=>params.has(key))) {
      const visit=navigation;
      requestAnimationFrame(()=>{
        if(visit!==navigation)return;
        document.getElementById('results').scrollIntoView({block:'start'});
        if(params.get('find')==='1'&&matchMedia('(pointer:fine)').matches)
          document.getElementById('search').focus({preventScroll:true});
      });
    }
  }
  function resolveHome() {
    const state=identity.state();
    if(moduleForHash()!=='home'||!state.ready||!state.identity)return false;
    history.replaceState(null,'',identity.home());
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    return true;
  }
  function render() {
    if(resolveHome())return;
    const current=moduleForHash();
    document.body.dataset.module=current;
    Object.entries(sections).forEach(([key,el])=>{el.hidden=key!==current;});
    document.title=({home:'高就 · 选择默认身份',admissions:'高考志愿 · 高就',careers:'央国企招聘 · 高就',my:'我的高就',growth:'成长规划 · 高就'})[current];
    document.getElementById('siteFooterNote').textContent=current==='careers'?'集团及法人子公司按招聘主体计数 · 报名以招聘原文为准':'招生信息以考试院和高校发布为准，招聘报名以招聘原文为准。';
    chrome();
    if(current==='home')home();
    if(current==='my')my();
    document.getElementById('admissionShortcuts').hidden=true;
    showSection(current,++navigation);
  }
  function openChooser() {
    const wasOpen=chooser.open, focused=document.activeElement;
    const chosen=chooser.contains(focused)?focused.dataset.chooseIdentity:null;
    const action=chooser.contains(focused)?focused.dataset.shellAction:null;
    chooser.innerHTML='<div class="gj-dialog-head"><span>默认使用身份</span><button type="button" data-shell-action="close-identity" aria-label="关闭身份选择">×</button></div>';
    const panel=sections.home.querySelector('.gj-portal').cloneNode(true);
    const heading=document.createElement('h2');
    heading.id='identityDialogTitle';
    heading.textContent=identity.state().identity?'切换你的默认身份':'你现在主要想做什么？';
    panel.querySelector('h1').replaceWith(heading);
    panel.querySelector('[data-identity-error]').textContent='';
    chooser.append(panel);
    syncChooser(chooser);
    if(!chooser.open)chooser.showModal();
    if(wasOpen) {
      const target=chosen?chooser.querySelector(`[data-choose-identity="${chosen}"]`):action?chooser.querySelector(`[data-shell-action="${action}"]`):null;
      (target||chooser.querySelector('[data-choose-identity],button')).focus({preventScroll:true});
    }
  }
  document.addEventListener('click',event=>{
    const choice=event.target.closest('[data-choose-identity]');
    if(choice) {
      try {identity.choose(choice.dataset.chooseIdentity);chooser.close();if(location.hash===identity.home())render();else location.hash=identity.home();}
      catch(error) {const el=choice.closest('dialog,section')?.querySelector('[data-identity-error]');if(el)el.textContent=error.message||'保存未完成，请重试。';}
      return;
    }
    if(event.target.closest('[data-close-identity]'))chooser.close();
    const action=event.target.closest('[data-shell-action]')?.dataset.shellAction;
    if(action==='account'||(event.target.closest('#accountEntry')&&!window.GaojiuAccount?.signInUI)) {
      const visit=navigation;
      accountReady.then(()=>{if(visit===navigation)window.GaojiuAccount?.signInUI();});
    }
    if(action==='resume')window.openGaojiuResume?.();
    if(action==='papers')window.openGaojiuPapers?.();
    if(action==='switch-identity')openChooser();
    if(action==='close-identity')chooser.close();
    if(action==='retry-identity') {
      const retry=event.target.closest('button');
      retry.disabled=true;
      Promise.resolve().then(()=>window.GaojiuAccount?.reloadMissingComponents?.())
        .then(()=>identity.refresh()).catch(()=>{
          const feedback=retry.parentElement?.querySelector('[data-identity-error]');
          if(feedback)feedback.textContent='登录组件暂未加载，可以先浏览，稍后再试。';
        }).finally(()=>{retry.disabled=false;});
    }
  });
  window.addEventListener('hashchange',()=>{landingAfterAccount=false;render();});
  document.addEventListener('gaojiu:identity-changed',()=>{
    const state=identity.state();
    if(state.owner!==previous.owner) {
      // Restoring a session can finish after the visitor has opened a public entrance.
      const restoringFirstAccount=!previous.owner&&!previous.canChoose;
      landingAfterAccount=!restoringFirstAccount&&['','#home','#my','#positions','#admissions'].includes(location.hash);
      chooser.close();
    }
    previous=state;
    if(landingAfterAccount&&state.ready) {
      landingAfterAccount=false;
      history.replaceState(null,'',state.identity?identity.home():'#home');
      window.dispatchEvent(new HashChangeEvent('hashchange'));
      return;
    }
    if(resolveHome())return;
    chrome();
    if(moduleForHash()==='home')home();
    if(moduleForHash()==='my')my();
    if(chooser.open)openChooser();
  });
  document.addEventListener('gaojiu:choices-changed',()=>{if(moduleForHash()==='my')my();});
  document.addEventListener('gaojiu:choices-status',syncNote);
  document.addEventListener('gaojiu:recruitment-ready',()=>{
    boardReady=true;
    sections.careers.removeAttribute('data-board-pending');
    refreshEntryCounts();
  });
  window.GaojiuShell={moduleForHash,render,openCareerTool,accountReady};
  render();
})();
