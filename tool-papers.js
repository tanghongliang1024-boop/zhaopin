(() => {
  'use strict';
  const tools = window.CareerTools ||= {};
  const papers = window.GaojiuExamPapers || [];
  const materials = [
    {year:'2024', kind:'企业招聘题库', title:'国家电网 · 企业文化、电力与能源战略', source:'国家电网有限公司 · 四川电力职业技术学院就业网转载', note:'打开公告，在“招聘考试大纲”下选择参考题库 PDF。适合了解当年电力行业知识的命题范围。', url:'https://zj.scdy.edu.cn/index/index/newsdetail.html?data=MDAwMDAwMDAwMJG6n3_Ed6imi4qQtcOeeJWKqLKvsoizpsp5u9GGrZ6ujs6WZMKGcdKLoJDStXqn1ZDPqaE'},
    {year:'2022', kind:'企业招聘题库', title:'国家电网 · 校招参考题库与专业大纲', source:'国家电网有限公司人力资源部 · 哈尔滨石油学院转载', note:'公告附件提供企业文化、电力与能源战略参考题库，另有财务、通信、电工等专业的考试大纲。', url:'https://www.hip.edu.cn/jyzx/info/1018/2616.htm'},
    {year:'2024', kind:'公共能力例题', title:'中央机关公务员考试 · 行测大纲例题', source:'福建省公务员考试录用网', note:'可按题型查看数量关系、判断推理和资料分析的例题与解释，用于通用能力练习。', url:'https://gwykl.fujian.gov.cn/portal/policy/c7de377d-8784-4a9d-8f63-00c9c33e5d4a'},
    {year:'2026', kind:'专业竞赛原题', title:'全国大学生数学建模竞赛 · 2026 年赛题', source:'全国大学生数学建模竞赛组委会', note:'数据分析与建模方向拓展练习。组委会原文提供当届赛题压缩包。', url:'https://www.mcm.edu.cn/html_cn/node/27b6e148f8113f09b0269f64a02629fb.html'},
    {year:'2025', kind:'专业竞赛原题', title:'全国大学生数学建模竞赛 · 2025 年赛题', source:'全国大学生数学建模竞赛组委会', note:'从原文附件下载该届竞赛赛题，可用来练习定义问题、建立模型和验证结果。', url:'https://www.mcm.edu.cn/html_cn/node/03c91a444e62eee81a3740fa97a461a6.html'}
  ];
  const exercises = [
    {skill:'资料分析', stem:'配送中心上月完成 600 单，本月完成 720 单。本月订单量比上月增长了多少？', options:['16.7%','20%','25%','120%'], correct:1, why:'增加了 120 单。以原有的 600 单为基数，120 ÷ 600 = 20%。'},
    {skill:'逻辑判断', stem:'仓库规定所有获准独立盘点的员工都已经通过培训。小李还没有通过培训。据此能确定什么？', options:['小李已获准独立盘点','小李不能参加培训','小李尚未获准独立盘点','通过培训就一定获准独立盘点'], correct:2, why:'通过培训是获准独立盘点的必要条件，缺少这个条件就不能获准。'},
    {skill:'数量关系', stem:'某生产线原计划每天交付 48 件，5 天完成。若交付总量相同，改为 4 天完成，每天需比原计划多交付多少件？', options:['12 件','10 件','15 件','16 件'], correct:0, why:'总量是 48 × 5 = 240 件。每天需交付 240 ÷ 4 = 60 件，比原计划多 12 件。'}
  ];

  const storageKey = 'gaojiu:papers:1';
  function practice(region, state, save) {
    function show() {
      const current = state.current, question = exercises[current];
      region.innerHTML = `<div class="ct-card"><p class="ct-muted">高就原创练习 · 第 ${current + 1} / ${exercises.length} 题 · ${question.skill}</p>
        <form><fieldset><legend>${question.stem}</legend>${question.options.map((choice, i) => `<label style="display:block;padding:6px"><input type="radio" required name="answer" value="${i}"> ${choice}</label>`).join('')}</fieldset>
        <div class="ct-actions"><button class="ct-primary" type="submit">核对答案</button></div></form><div data-feedback aria-live="polite"></div></div>`;
      const form = region.querySelector('form');
      const choices = form.querySelectorAll('input');
      const selected = state.answers[current];
      if (Number.isInteger(selected)) choices[selected].checked = true;
      form.onchange = () => {
        state.answers[current] = Number(new FormData(form).get('answer'));
        save();
      };
      form.onsubmit = event => {
        event.preventDefault();
        if (state.checked[current]) return;
        state.answers[current] = Number(new FormData(form).get('answer'));
        state.checked[current] = true;
        save();
        feedback(true);
      };
      function feedback(focus) {
        const right = state.answers[current] === question.correct;
        form.querySelector('fieldset').disabled = true;
        form.querySelector('.ct-actions').remove();
        const feedback = region.querySelector('[data-feedback]');
        feedback.innerHTML = `<div class="ct-result"><strong>${right ? '答对了' : '正确答案为“' + question.options[question.correct] + '”'}</strong><p>${question.why}</p></div>`;
        const next = document.createElement('button');
        next.type = 'button';
        next.className = 'ct-secondary';
        const finished = current === exercises.length - 1;
        if (finished) {
          const total = document.createElement('p');
          const score = exercises.filter((item, i) => state.checked[i] && item.correct === state.answers[i]).length;
          total.textContent = `本次练习答对 ${score} / ${exercises.length} 题。`;
          feedback.append(total);
        }
        next.textContent = finished ? '重新练习' : '下一题';
        next.onclick = () => {
          state.current = finished ? 0 : current + 1;
          if (finished) { state.checked = []; state.answers = []; }
          save();
          show();
          region.querySelector('input').focus();
        };
        feedback.append(next);
        if (focus) next.focus();
      }
      if (state.checked[current]) feedback(false);
    }
    show();
  }

  tools.papers = function (panel, options = {}) {
    let saved;
    try { saved = JSON.parse(window.GaojiuChoices.getItem(storageKey)); } catch {}
    const years = [...new Set([...papers, ...materials].map(item => String(item.year)))].sort().reverse();
    const regions = [...new Set(papers.map(item => item.region))].sort((a,b) => a.localeCompare(b,'zh-CN'));
    const state = {
      year: years.includes(saved?.year) ? saved.year : '',
      region: regions.includes(saved?.region) ? saved.region : '',
      type: ['公开题本', '回忆卷'].includes(saved?.type) ? saved.type : '',
      query: typeof saved?.query === 'string' ? saved.query.slice(0, 100) : '',
      page: Number.isSafeInteger(saved?.page) && saved.page >= 0 ? saved.page : 0,
      mode: saved?.mode === 'practice' ? 'practice' : 'archive',
      current: 0, answers: [], checked: []
    };
    if (options.mode === 'practice' || options.mode === 'archive') {
      state.mode = options.mode;
    }
    if (typeof options.query === 'string') {
      state.query = options.query.slice(0, 100);
      state.year = ''; state.region = ''; state.type = ''; state.page = 0;
    }
    for (let i = 0; i < exercises.length; i++) {
      const answer = saved?.answers?.[i];
      if (!Number.isInteger(answer) || answer < 0 || answer >= exercises[i].options.length) break;
      state.answers[i] = answer;
      state.checked[i] = saved?.checked?.[i] === true;
      if (!state.checked[i]) break;
      if (saved.current > i) state.current = Math.min(i + 1, exercises.length - 1);
    }
    function save() {
      try { window.GaojiuChoices.setItem(storageKey, JSON.stringify(state)); } catch {}
    }
    panel.innerHTML = `<div class="ct-actions"><button class="ct-primary" type="button" data-mode="archive" aria-pressed="true">历年试卷</button>
      <button class="ct-secondary" type="button" data-mode="practice" aria-pressed="false">原创练习 · 3 题</button></div>
      <section data-archive><div class="ct-form"><label>地区 <select aria-label="试卷地区"><option value="">全部地区</option></select></label>
        <label>年份 <select aria-label="资料年份"><option value="">全部年份</option></select></label>
        <label>类型 <select aria-label="试卷类型"><option value="">全部类型</option><option>公开题本</option><option>回忆卷</option></select></label>
        <label>查找试卷 <input type="search" data-search maxlength="100" placeholder="输入企业或试卷名称"></label></div>
        <p class="ct-muted">地区取自招聘公告或考生记载的考点，具体归属见每套说明。集团统考和地点未公开的试卷可在“未分省”中查找。</p>
        <p data-count role="status" class="ct-muted"></p><div data-papers></div>
        <div class="ct-actions" data-pages hidden><button type="button" class="ct-secondary" data-prev>上一页</button>
        <select data-jump aria-label="跳至页码"></select><span data-page></span><button type="button" class="ct-secondary" data-next>下一页</button></div>
        <details data-extra><summary>参考题库与拓展资料</summary><div data-list></div></details></section>
      <section data-practice hidden></section>`;
    const archive = panel.querySelector('[data-archive]');
    const quiz = panel.querySelector('[data-practice]');
    const year = archive.querySelector('[aria-label="资料年份"]');
    const region = archive.querySelector('[aria-label="试卷地区"]');
    const type = archive.querySelector('[aria-label="试卷类型"]');
    const search = archive.querySelector('[data-search]');
    for (const value of years) year.add(new Option(value, value));
    for (const value of regions) region.add(new Option(value, value));
    const size = 10;
    search.value = state.query;
    function card(item) {
      const node = document.createElement('article');
      node.className = 'ct-card';
      const line = (tag, value, css) => {
        const el = document.createElement(tag);
        el.textContent = value;
        if (css) el.className = css;
        node.append(el);
        return el;
      };
      line('div', [item.region, item.year + ' 年', item.kind, item.questionCount && ('收录 ' + item.questionCount + ' 题')].filter(Boolean).join(' · '), 'ct-muted');
      line('h3', item.title);
      if (item.note) line('p', item.note);
      line('p', '来源：' + item.source, 'ct-muted');
      const link = line('a', item.linkLabel || '查看原文', 'ct-secondary');
      link.href = item.url; link.target = '_blank'; link.rel = 'noopener noreferrer';
      link.setAttribute('aria-label', link.textContent + '：' + item.title);
      if (item.verificationUrl) {
        const reference = line('a', '查看来源标注', 'ct-secondary');
        reference.href = item.verificationUrl;
        reference.target = '_blank';
        reference.rel = 'noopener noreferrer';
      }
      return node;
    }
    function list() {
      const query = search.value.trim().toLowerCase();
      const matches = item => (!year.value || String(item.year) === year.value) &&
        (!region.value || item.region === region.value) &&
        (!type.value || item.type === type.value) &&
        (!query || [item.company, item.title, item.region, item.source].join(' ').toLowerCase().includes(query));
      const rows = papers.filter(matches);
      const pages = Math.max(1, Math.ceil(rows.length / size));
      const page = state.page = Math.min(state.page, pages - 1);
      archive.querySelector('[data-count]').textContent = rows.length ? '找到 ' + rows.length + ' 套招聘笔试卷' : '没有找到符合条件的试卷。可更换地区、年份或关键词。';
      archive.querySelector('[data-papers]').replaceChildren(...rows.slice(page * size, (page + 1) * size).map(card));
      archive.querySelector('[data-pages]').hidden = pages < 2;
      archive.querySelector('[data-page]').textContent = (page + 1) + ' / ' + pages;
      const jump = archive.querySelector('[data-jump]');
      if (jump.options.length !== pages) {
        jump.replaceChildren(...Array.from({length:pages}, (_, i) => new Option('第 ' + (i + 1) + ' 页', String(i))));
      }
      jump.value = String(page);
      archive.querySelector('[data-prev]').disabled = page === 0;
      archive.querySelector('[data-next]').disabled = page + 1 >= pages;
      const extras = materials.filter(matches);
      archive.querySelector('[data-extra]').hidden = !extras.length;
      archive.querySelector('[data-list]').replaceChildren(...extras.map(card));
    }
    year.value = state.year;
    region.value = state.region;
    type.value = state.type;
    year.onchange = region.onchange = type.onchange = () => {
      state.year = year.value; state.region = region.value; state.type = type.value;
      state.page = 0; save(); list();
    };
    search.oninput = () => { state.query = search.value; state.page = 0; list(); save(); };
    function turnPage(delta) {
      state.page += delta;
      list();
      save();
      archive.scrollIntoView({block:'start'});
    }
    archive.querySelector('[data-prev]').onclick = () => turnPage(-1);
    archive.querySelector('[data-next]').onclick = () => turnPage(1);
    archive.querySelector('[data-jump]').onchange = event => turnPage(Number(event.target.value) - state.page);
    list();
    const tabs = panel.querySelectorAll('[data-mode]');
    function showMode() {
      const studying = state.mode === 'practice';
      archive.hidden = studying;
      quiz.hidden = !studying;
      if (studying && !quiz.firstChild) practice(quiz, state, save);
      for (const tab of tabs) {
        const active = tab.dataset.mode === state.mode;
        tab.className = active ? 'ct-primary' : 'ct-secondary';
        tab.setAttribute('aria-pressed', String(active));
      }
    }
    for (const tab of tabs) tab.onclick = () => { state.mode = tab.dataset.mode; save(); showMode(); };
    showMode();
  };
})();
