(() => {
  'use strict';
  const tools = window.CareerTools ||= {};
  const materials = [
    {year:'2025', kind:'招聘笔试原卷 · 台湾地区', title:'国营事业联招 · 电力系统与电机机械', source:'台湾电力公司', note:'台湾地区当届新进职员联招电机类原卷，含 6 道大题，原考试时间 120 分钟。适合电气专业练习计算题；内地企业的考试范围以各自公告为准。', url:'https://hc2.taipower.com.tw/media/nrvlw3cg/114年度新進職員甄試試題科目B_電機_電力系統電機機械.pdf?mediaDL=true'},
    {year:'2024', kind:'招聘笔试原卷 · 台湾地区', title:'国营事业联招 · 中文写作与英文', source:'台湾电力公司', note:'台湾地区当届联招公共科目原卷，参加企业包括台电、台糖等。PDF 含 1 道写作题和 40 道英文选择题，附英文答案。', url:'https://www.taipower.com.tw/media/ajjlepfx/113年度新進職員甄試試題解答_共同科目.pdf?mediaDL=true'},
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

  function practice(region) {
    let current = 0;
    let score = 0;
    function show() {
      const question = exercises[current];
      region.innerHTML = `<div class="ct-card"><p class="ct-muted">高就原创练习 · 第 ${current + 1} / ${exercises.length} 题 · ${question.skill}</p>
        <form><fieldset><legend>${question.stem}</legend>${question.options.map((choice, i) => `<label style="display:block;padding:6px"><input type="radio" required name="answer" value="${i}"> ${choice}</label>`).join('')}</fieldset>
        <div class="ct-actions"><button class="ct-primary" type="submit">核对答案</button></div></form><div data-feedback aria-live="polite"></div></div>`;
      const form = region.querySelector('form');
      form.onsubmit = event => {
        event.preventDefault();
        if (form.querySelector('fieldset').disabled) return;
        const right = Number(new FormData(form).get('answer')) === question.correct;
        if (right) score++;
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
          total.textContent = `本次练习答对 ${score} / ${exercises.length} 题。`;
          feedback.append(total);
        }
        next.textContent = finished ? '重新练习' : '下一题';
        next.onclick = () => {
          current = finished ? 0 : current + 1;
          if (finished) score = 0;
          show();
          region.querySelector('input').focus();
        };
        feedback.append(next);
        next.focus();
      };
    }
    show();
  }

  tools.papers = function (panel) {
    panel.innerHTML = `<div class="ct-actions"><button class="ct-primary" type="button" data-mode="archive" aria-pressed="true">历年资料</button>
      <button class="ct-secondary" type="button" data-mode="practice" aria-pressed="false">原创练习 · 3 题</button></div>
      <section data-archive><label>选择年份 <select aria-label="资料年份"><option value="">全部年份</option>${[...new Set(materials.map(m => m.year))].sort().reverse().map(y => `<option>${y}</option>`).join('')}</select></label><div data-list></div></section>
      <section data-practice hidden></section>`;
    const archive = panel.querySelector('[data-archive]');
    const quiz = panel.querySelector('[data-practice]');
    const year = archive.querySelector('select');
    function list() {
      archive.querySelector('[data-list]').innerHTML = materials.filter(m => !year.value || m.year === year.value).map(m =>
        `<article class="ct-card"><div class="ct-muted">${m.year} 年 · ${m.kind}</div><h3>${m.title}</h3><p>${m.note}</p><p class="ct-muted">来源：${m.source}</p>
          <a class="ct-secondary" href="${m.url}" target="_blank" rel="noopener noreferrer" aria-label="查看${m.year}年${m.title}原文">查看原文</a></article>`
      ).join('');
    }
    year.onchange = list;
    list();
    for (const button of panel.querySelectorAll('[data-mode]')) {
      button.onclick = () => {
        const studying = button.dataset.mode === 'practice';
        archive.hidden = studying;
        quiz.hidden = !studying;
        if (studying && !quiz.firstChild) practice(quiz);
        for (const tab of panel.querySelectorAll('[data-mode]')) {
          tab.className = tab === button ? 'ct-primary' : 'ct-secondary';
          tab.setAttribute('aria-pressed', String(tab === button));
        }
      };
    }
  };
})();
