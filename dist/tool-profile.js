(() => {
  'use strict';
  const tools = window.CareerTools ||= {};

  const directions = {
    technical: {name:'工程技术', keyword:'工程', why:'你较常选择拆解设备、验证方案或处理现场问题。', action:'可以从工程、设备或工艺岗位入手，对照专业要求和工作地点。'},
    analysis: {name:'数据分析', keyword:'数据', why:'你较常选择核对数据、寻找规律或用证据比较方案。', action:'可以查看数据类岗位，留意公告是否要求统计、编程或报表经验。'},
    operations: {name:'项目运营', keyword:'运营', why:'你较常选择组织任务、跟进进度或改进协作流程。', action:'可以查看运营类岗位，比较日常协调、现场执行和文案工作的占比。'},
    service: {name:'客户服务', keyword:'客户', why:'你较常选择了解使用者的需求、解释方案或解决沟通问题。', action:'可以查看客户类岗位，再区分客户支持、商务拓展和客户经理的职责。'}
  };
  // Six pairings give each direction exactly three opportunities to score.
  const questions = [
    ['实训设备频繁停机，你更想先做哪件事？', ['technical','到现场检查设备，记录异常出现的步骤'], ['analysis','整理停机记录，比较不同班次的发生频率']],
    ['小组准备试制一件新产品，你愿意负责什么？', ['operations','拆解任务，协调材料到货和试制排期'], ['technical','搭建样件，动手验证关键部件']],
    ['新设备交付后，同事想尽快上手，你更愿意怎么帮忙？', ['service','听他们描述困难，带着他们操作一次'], ['technical','测试不同设置，整理设备调试方法']],
    ['项目比计划慢了一周，你愿意怎样加入？', ['analysis','比较各阶段耗时，找出影响最大的环节'], ['operations','与各环节负责人协商，排出新的交付顺序']],
    ['一次服务调整后反馈不一，你想怎么了解情况？', ['service','和使用者交谈，听他们讲具体遇到了什么'], ['analysis','归类反馈记录，比较各类问题出现的比例']],
    ['新服务要在几个网点试运行，你更想参与哪部分？', ['operations','协调人员、物料和试运行安排'], ['service','接待试用者，了解他们的疑问并协助解决']]
  ];

  function el(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  }
  function button(text, action, primary = false) {
    const node = el('button', text, primary ? 'ct-primary' : 'ct-secondary');
    node.type = 'button';
    node.addEventListener('click', action);
    return node;
  }
  function announce(heading) {
    heading.tabIndex = -1;
    heading.focus({preventScroll:true});
    heading.scrollIntoView({block:'nearest'});
  }

  tools.assessment = function assessment(panel, api) {
    const storageKey = 'gaojiu:assessment:1';
    let saved;
    try { saved = JSON.parse(window.GaojiuChoices.getItem(storageKey)); } catch {}
    const answers = [];
    for (let index = 0; index < questions.length; index++) {
      const answer = saved?.answers?.[index];
      if (!questions[index].slice(1).some(choice => choice[0] === answer)) break;
      answers.push(answer);
    }
    let step = Number.isInteger(saved?.step) ? Math.max(0, Math.min(answers.length, saved.step)) : 0;
    function save() {
      try { window.GaojiuChoices.setItem(storageKey, JSON.stringify({step, answers})); } catch {}
    }

    function showQuestion(focus) {
      panel.replaceChildren();
      const prompt = el('p','按你更愿意做的事选择。完成 6 道情境题后，可查看相关岗位。','ct-muted');
      const counter = el('p','第 ' + (step + 1) + ' 题，共 6 题');
      const group = el('fieldset', undefined, 'ct-card');
      const [question, ...choices] = questions[step];
      const legend = el('legend',question);
      group.append(legend);
      const actions = el('div',undefined,'ct-actions');
      const next = button(step === questions.length - 1 ? '查看测评结果' : '下一题', () => {
        if (!answers[step]) return;
        step++;
        save();
        if (step === questions.length) showResult();
        else showQuestion(true);
      }, true);
      next.disabled = !answers[step];
      for (const [key,label] of choices) {
        const row = el('label');
        row.style.cssText = 'display:flex;gap:.65em;align-items:baseline;padding:.65em .25em;cursor:pointer';
        const input = el('input');
        input.type = 'radio';
        input.name = 'ct-assessment-choice';
        input.value = key;
        input.checked = answers[step] === key;
        input.addEventListener('change', () => {
          answers[step] = key;
          save();
          next.disabled = false;
        });
        row.append(input, el('span',label));
        group.append(row);
      }
      if (step > 0) actions.append(button('上一题', () => { step--; save(); showQuestion(true); }));
      actions.append(next);
      panel.append(prompt, counter, group, actions);
      if (focus) announce(legend);
    }

    function showResult() {
      const counts = {technical:0, analysis:0, operations:0, service:0};
      for (const key of answers) counts[key]++;
      const high = Math.max(...Object.values(counts));
      panel.replaceChildren();
      const head = el('h3', '你可以先探索的岗位方向');
      panel.append(head, el('p','每次选择为一个方向计 1 次。每个方向出现 3 次，同分方向并列展示。结果反映本次作答的兴趣偏好，报考资格需对照岗位公告。','ct-muted'));
      for (const [key, direction] of Object.entries(directions)) {
        if (counts[key] !== high) continue;
        const card = el('section',undefined,'ct-result');
        card.append(el('h4', direction.name + ' · 选中 ' + high + '/3 次'), el('p',direction.why), el('p',direction.action),
          button('查找“' + direction.keyword + '”岗位', () => api.search(direction.keyword), true));
        panel.append(card);
      }
      const actions = el('div',undefined,'ct-actions');
      actions.append(button('返回修改答案', () => { step = questions.length - 1; save(); showQuestion(true); }),
        button('重新测评', () => { step = 0; answers.length = 0; save(); showQuestion(true); }));
      panel.append(actions);
      announce(head);
    }
    if (step === questions.length) showResult();
    else showQuestion(false);
  };

  function resumeAdvice(text, keywords) {
    const sections = [
      [/教育|学历|学位|大学|学院/, '加上教育背景，写清学校、专业、学历与毕业时间。'],
      [/经历|实习|项目|实践|课题|志愿服务|工作经验/, '补充一个实习、项目或校园实践，写清自己的角色。']
    ];
    const notes = sections.filter(([test]) => !test.test(text)).map(([,note]) => note);
    const lines = text.split(/[\n。；;]/).map(s => s.trim()).filter(Boolean);
    const vague = lines.find(s => /负责|协助|参与|配合|学习了/.test(s) && s.length > 5 && !/交付|实现|产出|完成|上线|通过|形成|撰写|编制|解决|设计|开发|搭建|分析|维护|检查|核对|整理|记录|测试|制作|修复|排查/.test(s));
    if (vague) notes.push('“' + vague.slice(0,65) + (vague.length > 65 ? '…' : '') + '”可以更具体。补上你亲手做的动作，以及同事或老师能核实的交付物。');
    const result = /(?:提升|降低|减少|增加|缩短|节省|覆盖|完成|处理|整理|核对|服务|交付)[^\n。；]{0,12}[\d一二三四五六七八九十]+\s*(?:%|％|个|项|份|条|人|组|次|小时|天|周|秒|分钟|页|家|台|套|万)|上线|验收|被采用|获奖|通过[\u4e00-\u9fa5]{0,5}评审|交付.{0,10}(?:报告|系统|方案)/;
    if (!result.test(text)) notes.push('为一段经历补上成果。可以写实际交付的报告、测试是否通过，或有依据的工作量。');
    const long = lines.find(s => s.length > 95);
    if (long) notes.push('“' + long.slice(0,19) + '…”这段较长。把不同任务分行，让每一行只说明一个动作和结果。');
    const normalized = value => value.normalize('NFKC').toLowerCase().replace(/\s+/g,'');
    const content = normalized(text);
    const matched = keywords.filter(k => content.includes(normalized(k)));
    const missing = keywords.filter(k => !content.includes(normalized(k)));
    if (missing.length) notes.push('正文还未提到“' + missing.join('、') + '”。如有对应经历，写出具体用法；如无相关经历，保留真实表述。');
    if (!notes.length) notes.push('已有教育、经历与成果线索。请对照原公告，把最相关的一段经历排在前面，并核对每项成果的依据。');
    return {notes, matched};
  }

  tools.resume = function resume(panel) {
    const form = el('form',undefined,'ct-form');
    form.noValidate = true;
    form.autocomplete = 'off';
    const info = el('p','简历分析在当前浏览器完成。登录后点击保存，正文和岗位关键词会存入高就位于新加坡的云数据库，可在其他设备登录查看。','ct-muted');
    const keyLabel = el('label','岗位关键词（选填）');
    keyLabel.htmlFor = 'ct-resume-keywords';
    const keywordBox = el('input');
    keywordBox.id = keyLabel.htmlFor;
    keywordBox.type = 'text';
    keywordBox.maxLength = 180;
    keywordBox.placeholder = '例如：设备维护、故障排查、CAD';
    keywordBox.style.cssText = 'width:100%;display:block;margin:5px 0 12px;padding:9px;border:1px solid #b2c3d8;border-radius:8px';
    const label = el('label','简历正文');
    label.htmlFor = 'ct-resume-text';
    const editor = el('textarea');
    editor.id = label.htmlFor;
    editor.rows = 7;
    editor.maxLength = 25000;
    editor.spellcheck = false;
    editor.placeholder = '粘贴教育背景和一段项目或实习经历，可直接在这里修改。';
    const actions = el('div',undefined,'ct-actions');
    const submit = el('button','分析简历','ct-primary');
    submit.type = 'submit';
    const status = el('p','','ct-muted');
    status.setAttribute('role','status');
    const report = el('div');
    const copy = button('复制当前正文', async () => {
      const value = editor.value.trim();
      if (!value) return;
      try {
        await navigator.clipboard.writeText(value);
        status.textContent = '已复制当前正文。';
      } catch {
        editor.focus();
        editor.select();
        status.textContent = '已选中正文，请使用设备的复制功能。';
      }
    });
    copy.disabled = true;
    actions.append(submit, copy);
    form.append(keyLabel,keywordBox,label,editor,actions,status,report);
    const archive = el('section', undefined, 'ct-card');
    panel.replaceChildren(info, form, archive);
    function connectArchive() {
      if (!archive.isConnected) return;
      if (!window.ResumeCloudEditor) {
        archive.textContent = '账号存档暂时无法连接，可继续在此分析并复制正文。';
        return;
      }
      window.ResumeCloudEditor.mount(archive, {editor, keywordBox, onLoaded() {
        report.replaceChildren();
        status.textContent = '';
        submit.textContent = '分析简历';
        copy.disabled = !editor.value.trim();
        editor.removeAttribute('aria-invalid');
      }});
    }
    // Only the archive depends on account initialization. Keep the live draft
    // nodes even when the editor was opened before the account scripts arrived.
    if (window.GaojiuShell?.accountReady) window.GaojiuShell.accountReady.then(connectArchive);
    else connectArchive();
    form.addEventListener('input', () => {
      copy.disabled = !editor.value.trim();
      editor.removeAttribute('aria-invalid');
      if (report.childElementCount) {
        report.replaceChildren();
        status.textContent = '内容已修改，可以重新分析。';
      } else if (status.textContent !== '内容已修改，可以重新分析。') status.textContent = '';
    });
    form.addEventListener('submit', event => {
      event.preventDefault();
      report.replaceChildren();
      const value = editor.value.trim();
      if (value.length < 10) {
        editor.setAttribute('aria-invalid','true');
        status.textContent = '请至少写 10 个字，例如一段具体的项目或实习经历。';
        editor.focus();
        return;
      }
      const keys = [...new Set(keywordBox.value.trim().split(/[，,、\s；;]+/).filter(Boolean))];
      const {notes,matched} = resumeAdvice(value, keys);
      const card = el('section',undefined,'ct-result');
      const heading = el('h3','修改建议');
      const list = el('ul');
      for (const note of notes) list.append(el('li',note));
      card.append(heading);
      if (keys.length) card.append(el('p', matched.length ? '正文已提到的岗位关键词：' + matched.join('、') : '正文中暂未找到所填关键词。'));
      card.append(list);
      card.append(button('返回正文修改', () => editor.focus()));
      report.append(card);
      submit.textContent = '重新分析';
      status.textContent = '分析完成，共 ' + notes.length + ' 条建议。';
      announce(heading);
    });
  };
})();
