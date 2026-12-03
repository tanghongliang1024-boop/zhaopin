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
    if (!key || key === 'home') return 'home';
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
  const formatCount = value => Number.isInteger(value) ? value.toLocaleString('zh-CN') : '—';
  function entryStats(type) {
    const counts = entryCounts();
    const items = type === 'admissions'
      ? [['schools','院校','所'],['majors','本科专业','个']]
      : [['companies','就业企业','家'],['positions','需求岗位','个']];
    return `<div class="gj-entry-stats"><dl aria-label="${names[type]}已收录数据">${items.map(([key,label,unit])=>`<div><dt>${label}</dt><dd><strong data-entry-count="${key}">${formatCount(counts[key])}</strong><span>${unit}</span></dd></div>`).join('')}</dl><p>${type==='admissions'?'已收录的院校与本科专业':'已收录的企业与岗位条目，非招聘人数'}</p></div>`;
  }
  function refreshEntryCounts() {
    const counts = entryCounts();
    document.querySelectorAll('[data-entry-count]').forEach(el=>{el.textContent = formatCount(counts[el.dataset.entryCount]);});
  }
  function chooserContent(modal = false) {
    const state = identity.state();
    const title=state.canChoose&&state.identity?'切换你的默认身份':'你现在主要想做什么？';
    let note=state.owner?'默认身份跟随当前账号保存，登录其他设备后也会恢复。':'未登录时保存在此浏览器，登录后使用账号自己的默认身份。';
    if (!state.canChoose) {
      note=!state.ready?'正在读取登录状态和默认身份。':state.phase==='offline'?'浏览器当前离线，联网后可以重新读取默认身份。':'暂未读到账号的默认身份，可以稍后重新读取。';
      note+=' 先浏览不会更改已保存的身份。';
    }
    const cards=['admissions','careers'].map(type=>{
      const admission=type==='admissions';
      const action=state.canChoose
        ? `<button type="button" class="gj-primary" data-choose-identity="${type}">${state.identity===type?'保留此身份并进入':'设为默认并进入'}</button>`
        : `<a class="gj-primary" href="${admission?'#admissions':'#positions'}" data-close-identity>${admission?'先看高考志愿':'先看招聘岗位'}</a>`;
      const current=state.canChoose&&state.identity===type?'当前默认身份':state.canChoose&&!state.identity&&state.suggested===type?'你上次查看的模块 · 请确认选择':'';
      return `<article class="gj-entry-card ${admission?'gj-admission-entry':''}"><span class="gj-audience">${admission?'高中生与家长':'大学生与毕业生'}</span><h2>${names[type]}</h2><p>${admission?'查院校、选专业，整理自己的志愿方案。':'找央国企岗位、准备考试，跟进每一次投递。'}</p>${entryStats(type)}${current?`<p class="gj-identity-current">${current}</p>`:''}${action}</article>`;
    }).join('');
    const retry=state.ready&&!state.canChoose?'<button type="button" class="gj-secondary" data-shell-action="retry-identity">重新读取</button>':'';
    return `<div class="gj-welcome"><h${modal?'2':'1'} ${modal?'id="identityDialogTitle"':''}>${title}</h${modal?'2':'1'}><p>${state.canChoose?'选择一次，以后默认进入对应首页。随时可以在顶部或“我的”切换。':'选择本次要浏览的内容。'}</p></div><div class="gj-entry-grid">${cards}</div><p class="gj-sync-note" role="status">${note}</p>${retry}<p class="gj-identity-error" data-identity-error role="status"></p>`;
  }
  function home() {sections.home.innerHTML = `<div class="gj-portal">${chooserContent()}</div>`;}
  function profileCard(type) {
    return type === 'admissions' ? `<section class="gj-profile-card"><h2>我的高考档案</h2><p>${esc(candidateSummary())}</p><ul class="gj-record-links"><li><a href="#admissions/profile">考生资料 <small>省份 · 选科 · 成绩</small></a></li><li><a href="#admissions/plans">我的志愿草稿</a></li><li><a href="#admissions/schools?favorites=1">收藏的院校</a></li><li><a href="#admissions/majors?favorites=1">收藏的专业</a></li></ul></section>` : `<section class="gj-profile-card"><h2>我的求职档案</h2><p>${esc(careerSummary())}</p><ul class="gj-record-links"><li><a href="#positions?preferences=1">选岗偏好 <small>届别 · 专业 · 工作地</small></a></li><li><button type="button" data-shell-action="resume">我的简历</button></li><li><a href="#saved">岗位与公告收藏</a></li><li><a href="#tracking">我的投递与考试安排</a></li><li><button type="button" data-shell-action="papers">试卷资料与练习记录</button></li></ul></section>`;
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
      if(href==='#home') return current==='home'||(active==='admissions'&&location.hash==='#admissions')||(active==='careers'&&['#positions','#board'].includes(location.hash));
      if(href==='#admissions/schools')return /^#admissions\/(school|major)/.test(location.hash);
      if(href==='#admissions/plans')return location.hash.startsWith(href);
      if(href==='#positions?find=1')return current==='careers'&&!['#positions','#board','#tracking'].includes(location.hash);
      return location.hash===href;
    }
    document.querySelectorAll('.gj-global-nav,.gj-bottom-nav').forEach(nav=>{nav.style.setProperty('--gj-nav-count',String(links.length));nav.innerHTML=links.map(([href,label])=>`<a href="${href}"${isActive(href)?' class="active" aria-current="page"':''}>${label}</a>`).join('');});
    const cross = active && ['admissions','careers'].includes(current) && current!==active;
    context.hidden = current==='growth' || (!cross && (Boolean(active)||current==='home'));
    context.innerHTML = cross ? `<span>正在查看${current==='careers'?'招聘内容':'高考志愿'}，默认身份仍为${names[active]}。</span><a href="#home">返回${names[active]}首页</a>` : `<span>${state.ready?'确认默认身份后，下次直接进入你的首页。':'正在读取默认身份，可以继续浏览。'}</span><button type="button" data-shell-action="switch-identity">选择身份</button>`;
  }
  function syncNote() {document.querySelectorAll('[data-shell-sync]').forEach(el=>{el.textContent=window.GaojiuChoices?.describe()||'资料保存在此浏览器。';});}
  function preferences() {
    if(moduleForHash()!=='careers')return;
    const params = new URLSearchParams(location.hash.split('?')[1]);
    const box=document.getElementById('eligibilityBox');
    if(params.get('preferences')==='1') {
      box.open=true;
      if(box.querySelector('form'))requestAnimationFrame(()=>{box.scrollIntoView({block:'start'});box.querySelector('[name=year]')?.focus({preventScroll:true});});
    } else if(params.get('find')==='1') requestAnimationFrame(()=>{document.getElementById('results').scrollIntoView({block:'start'});document.getElementById('search').focus({preventScroll:true});});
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
    if(current==='admissions')window.GaojiuAdmissions?.render();
    if(current==='growth')window.dispatchEvent(new Event('gaojiu:growth-route'));
    preferences();
  }
  function openChooser() {
    const wasOpen=chooser.open, focused=document.activeElement;
    const chosen=chooser.contains(focused)?focused.dataset.chooseIdentity:null;
    const action=chooser.contains(focused)?focused.dataset.shellAction:null;
    chooser.innerHTML=`<div class="gj-dialog-head"><span>默认使用身份</span><button type="button" data-shell-action="close-identity" aria-label="关闭身份选择">×</button></div>${chooserContent(true)}`;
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
    if(action==='account')window.GaojiuAccount?.signInUI();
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
  document.addEventListener('gaojiu:recruitment-ready',()=>{refreshEntryCounts();preferences();});
  if(window.JOB_UPDATES_READY)Promise.resolve(window.JOB_UPDATES_READY).then(refreshEntryCounts);
  window.GaojiuShell={moduleForHash,render};
  render();
})();
