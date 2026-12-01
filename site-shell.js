(() => {
  'use strict';
  const sections = {home:document.getElementById('portalApp'),admissions:document.getElementById('admissionsApp'),careers:document.getElementById('careersApp'),my:document.getElementById('myApp')};
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const record = key => { try { return JSON.parse(window.GaojiuChoices.getItem(key)); } catch { return null; } };
  function moduleForHash() {
    const key = location.hash.slice(1).split('?')[0];
    if (!key || key === 'home') return 'home';
    if (key === 'admissions' || key.startsWith('admissions/')) return 'admissions';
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
  function home() {
    const last = record('gaojiu:portal:1')?.lastModule;
    const continuation = last === 'admissions' ? ['#admissions','继续上次的志愿规划'] : last === 'careers' ? ['#positions','继续上次的求职准备'] : null;
    sections.home.innerHTML = `<div class="gj-portal"><div class="gj-welcome"><p class="gj-eyebrow">从选择专业，到找到工作</p><h1>你的下一步，从高就开始</h1><p>为高考做选择，为职业做准备。</p></div>
      <div class="gj-entry-grid"><article class="gj-entry-card gj-admission-entry"><span class="gj-audience">高中生与家长</span><h2>高考志愿</h2><p>查院校、选专业，整理自己的志愿方案。</p><div class="gj-entry-links"><a href="#admissions/schools">查大学</a><a href="#admissions/majors">查专业</a><a href="#admissions/plans">我的志愿草稿</a></div><a class="gj-primary" href="#admissions">进入高考志愿</a></article>
      <article class="gj-entry-card"><span class="gj-audience">大学生与毕业生</span><h2>央国企招聘</h2><p>找岗位、准备考试，跟进每一次投递。</p><div class="gj-entry-links"><a href="#positions">找岗位</a><a href="#companies">查企业</a><button type="button" data-shell-action="papers">历年试卷</button></div><a class="gj-primary" href="#positions">进入央国企招聘</a></article></div>
      <section class="gj-topic-strip"><div><h2>专业与职业，放在一起看</h2><p>了解专业方向，再查看近期央国企岗位的具体要求。</p><div class="gj-inline-actions"><a href="#positions?major=${encodeURIComponent('电气')}">电气相关岗位</a><a href="#positions?major=${encodeURIComponent('计算机')}">计算机相关岗位</a></div></div><a class="gj-secondary" href="#admissions/majors">了解专业与就业</a></section>
      <div class="gj-section-heading"><h2>继续你的准备</h2>${continuation?`<a href="${continuation[0]}">${continuation[1]}</a>`:''}</div>
      <div class="gj-profile-grid"><section class="gj-profile-card"><h3>我的高考资料</h3><p>${esc(candidateSummary())}</p><div class="gj-inline-actions"><a href="#admissions/profile">完善考生档案</a><a href="#admissions/plans">查看志愿草稿</a></div></section><section class="gj-profile-card"><h3>我的求职资料</h3><p>${esc(careerSummary())}</p><div class="gj-inline-actions"><a href="#positions?preferences=1">设置选岗偏好</a><a href="#tracking">查看投递进度</a></div></section></div><p class="gj-sync-note" data-shell-sync></p></div>`;
    syncNote();
  }
  function my() {
    const user = window.GaojiuAccount?.user();
    sections.my.innerHTML = `<div class="gj-my-heading"><div><p class="gj-eyebrow">一个账号，陪伴不同阶段</p><h1>我的高就</h1><p>${user?esc(user.email):'登录后，将志愿资料、简历和求职记录保存到账号。'}</p></div><button type="button" class="gj-secondary" data-shell-action="account">${user?'管理账号':'登录 / 注册'}</button></div>
      <div class="gj-profile-grid"><section class="gj-profile-card"><h2>高考档案</h2><p>${esc(candidateSummary())}</p><ul class="gj-record-links"><li><a href="#admissions/profile">考生资料 <small>生源省份 · 选科 · 成绩</small></a></li><li><a href="#admissions/plans">我的志愿草稿</a></li><li><a href="#admissions/schools?favorites=1">收藏的院校</a></li><li><a href="#admissions/majors?favorites=1">收藏的专业</a></li></ul></section>
      <section class="gj-profile-card"><h2>求职档案</h2><p>${esc(careerSummary())}</p><ul class="gj-record-links"><li><a href="#positions?preferences=1">选岗偏好 <small>毕业届别 · 专业 · 工作地</small></a></li><li><button type="button" data-shell-action="resume">我的简历</button></li><li><a href="#saved">岗位与公告收藏</a></li><li><a href="#tracking">我的投递与考试安排</a></li><li><button type="button" data-shell-action="papers">试卷资料与练习记录</button></li></ul></section></div>
      <section class="gj-topic-strip"><div><h2>录取后，继续大学阶段的准备</h2><p>在求职档案中填写实际就读专业和毕业届别，再探索实习与招聘。</p></div><a class="gj-secondary" href="#positions?preferences=1">完善求职档案</a></section><p class="gj-sync-note" data-shell-sync></p>`;
    syncNote();
  }
  function syncNote() { document.querySelectorAll('[data-shell-sync]').forEach(el => {el.textContent=window.GaojiuChoices?.describe() || '资料保存在此浏览器。';}); }
  function preferences() {
    if (moduleForHash() !== 'careers' || new URLSearchParams(location.hash.split('?')[1]).get('preferences') !== '1') return;
    const box = document.getElementById('eligibilityBox');
    box.open = true;
    if (box.querySelector('form')) requestAnimationFrame(() => {box.scrollIntoView({block:'start'});box.querySelector('[name=year]')?.focus({preventScroll:true});});
  }
  function render(remember = false) {
    const current = moduleForHash();
    document.body.dataset.module = current;
    Object.entries(sections).forEach(([key,el]) => {el.hidden=key!==current;});
    document.querySelectorAll('[data-module]').forEach(el => {const active=el.dataset.module===current;el.classList.toggle('active',active);if(active)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current');});
    document.title = ({home:'高就 · 高考志愿与央国企招聘',admissions:'高考志愿 · 高就',careers:'央国企招聘 · 高就',my:'我的高就'})[current];
    document.getElementById('siteFooterNote').textContent=current==='careers'?'集团及法人子公司按招聘主体计数 · 报名以招聘原文为准':'招生信息以考试院和高校发布为准，招聘报名以招聘原文为准。';
    if(current==='home')home();
    if(current==='my')my();
    if(current==='admissions')window.GaojiuAdmissions?.render();
    if(remember && ['admissions','careers'].includes(current)) {
      try {window.GaojiuChoices.setItem('gaojiu:portal:1',JSON.stringify({lastModule:current}));} catch {}
    }
    preferences();
  }
  document.getElementById('siteMain').addEventListener('click',event=>{
    const action=event.target.closest('[data-shell-action]')?.dataset.shellAction;
    if(action==='account')window.GaojiuAccount?.signInUI();
    if(action==='resume')window.openGaojiuResume?.();
    if(action==='papers')window.openGaojiuPapers?.();
  });
  window.addEventListener('hashchange',()=>render(true));
  document.addEventListener('gaojiu:choices-changed',()=>{if(['home','my'].includes(moduleForHash()))render();});
  document.addEventListener('gaojiu:choices-status',syncNote);
  document.addEventListener('gaojiu:recruitment-ready',preferences);
  window.GaojiuAccount?.subscribe(()=>{if(moduleForHash()==='my')my();});
  window.GaojiuShell = {moduleForHash,render};
  render();
})();
