(() => {
  'use strict';
  const tools = window.CareerTools ||= {};
  const key = 'gaojiu:stage-guide:1';
  const stages = [
    {
      id: 'choose', name: '选岗', title: '先判断这个岗位能不能报',
      tasks: [
        ['unit', '从公告找到实际用人单位和岗位工作城市。'],
        ['requirements', '逐项核对毕业届别、学历、专业和任职条件，把拿不准的条件记下来。'],
        ['deadline', '记下报名渠道和截止时间，在符合条件的岗位详情里设置日历提醒。']
      ],
      exercise: '选两份名称相似的岗位，写出各自一项会影响你报名的具体差别。',
      hint: '可以从用人单位、工作地点、专业目录或出差要求入手。回到两份公告，标出支持判断的原句。',
      action: ['smart', '按我的条件选岗']
    },
    {
      id: 'apply', name: '网申', title: '把岗位要求对应到自己的经历',
      tasks: [
        ['evidence', '从岗位职责选一项关键任务，找到一段能说明自己做过类似工作的经历。'],
        ['files', '按公告逐份核对附件的名称、格式、大小和提交方式。'],
        ['receipt', '提交后在企业平台核对回执或申请状态，再到「我的投递」标记已投递。']
      ],
      exercise: '把“参与过一个项目”改写成一句能看出个人贡献的经历描述。',
      hint: '写清你负责的任务、采取的动作和可以核实的结果。有真实数据可以引用，也可以写出交付物以及它被谁使用。',
      action: ['resume', '优化我的简历']
    },
    {
      id: 'written', name: '笔试', title: '依照考试通知安排复习',
      tasks: [
        ['scope', '从通知确认科目、考试形式、时长和进场要求。'],
        ['drill', '选一组相关题目限时练习，记录实际用时和未完成题数。'],
        ['review', '把错题分成知识点、读题和时间分配三类，选一道隔天再做。']
      ],
      exercise: '练习后取一道超时题，先写下当时卡住的步骤，再重新计时作答。',
      hint: '对照两次解法，找出能提前判断的条件。若问题出在时间分配，给下一次模拟设一个跳题时间点。',
      action: ['papers', '查看历年试卷']
    },
    {
      id: 'interview', name: '面试', title: '用具体事例回答，再按追问复盘',
      tasks: [
        ['invite', '核对面试时间、地点或会议链接，并在「我的投递」记录安排。'],
        ['case', '为一项岗位职责准备真实案例，分清自己负责的部分和团队成果。'],
        ['followup', '面试后记下一个追问、当时的回答，以及下一次可以补充的证据。']
      ],
      exercise: '模拟面试：一次团队任务临近截止，你发现交付质量有问题，当时怎样处理？',
      hint: '先交代你负责的环节，再说如何判断问题、和谁协商、怎样验证改进。最后试着回答追问：“如果时间再少一天，你会保留哪一步？”',
      action: ['tracking', '查看我的投递']
    }
  ];
  const taskKey = (stage, task) => stage.id + '.' + task[0];
  const validKeys = new Set(stages.flatMap(stage => stage.tasks.map(task => taskKey(stage, task))));
  function read() {
    const progress = {stage: 'choose', done: []};
    try {
      const saved = JSON.parse(window.GaojiuChoices.getItem(key));
      if (saved && Array.isArray(saved.done)) {
        progress.done = [...new Set(saved.done.filter(id => validKeys.has(id)))];
        progress.stage = stages.some(stage => stage.id === saved.stage) ? saved.stage : 'choose';
      }
    } catch { /* Keep progress for this visit when storage is unavailable. */ }
    return progress;
  }

  tools.guide = (panel, api) => {
    const state = read();
    let stage = stages.find(item => item.id === state.stage);
    panel.innerHTML = `
      <div class="ct-form">
        <label for="ct-guide-stage">当前求职阶段</label>
        <select id="ct-guide-stage"></select>
      </div>
      <section class="ct-card">
        <h3 data-heading></h3>
        <p class="ct-muted" aria-live="polite" data-progress></p>
        <div data-tasks></div>
      </section>
      <section class="ct-result">
        <h3>阶段练习</h3><p data-exercise></p>
        <details><summary>展开练习思路</summary><p data-hint></p></details>
      </section>
      <div class="ct-actions">
        <button type="button" class="ct-primary" data-action></button>
        <button type="button" class="ct-secondary" data-list>查看求职准备总清单</button>
      </div>
      <small class="ct-muted" role="status" data-storage>登录后可在其他设备查看准备进度。</small>`;
    const get = selector => panel.querySelector(selector);
    const select = get('select');
    const list = get('[data-tasks]');
    for (const item of stages) select.add(new Option(item.name, item.id));
    select.value = stage.id;

    function save() {
      try { window.GaojiuChoices.setItem(key, JSON.stringify(state)); }
      catch { get('[data-storage]').textContent = '浏览器暂时无法保存，进度仅在当前页面保留。'; }
    }
    function count() {
      const complete = stage.tasks.filter(task => state.done.includes(taskKey(stage, task))).length;
      get('[data-progress]').textContent = '本阶段已完成 ' + complete + ' / ' + stage.tasks.length + ' 项';
    }
    function renderStage() {
      get('[data-heading]').textContent = stage.title;
      get('[data-exercise]').textContent = stage.exercise;
      get('[data-hint]').textContent = stage.hint;
      get('details').open = false;
      get('[data-action]').textContent = stage.action[1];
      list.replaceChildren();
      for (const task of stage.tasks) {
        const label = document.createElement('label');
        label.style.cssText = 'display:flex;align-items:baseline;gap:.6em;padding:.4em 0;cursor:pointer';
        const box = document.createElement('input');
        box.type = 'checkbox';
        box.value = taskKey(stage, task);
        box.checked = state.done.includes(box.value);
        label.append(box, document.createTextNode(task[1]));
        list.append(label);
      }
      count();
    }
    select.onchange = () => {
      stage = stages.find(item => item.id === select.value);
      state.stage = stage.id;
      save();
      renderStage();
    };
    list.onchange = event => {
      const box = event.target;
      if (!validKeys.has(box.value)) return;
      const done = new Set(read().done);
      if (box.checked) done.add(box.value);
      else done.delete(box.value);
      state.stage = stage.id;
      state.done = [...done];
      save();
      count();
    };
    get('[data-action]').onclick = () => {
      const [target] = stage.action;
      if (target === 'tracking') api.navigate('tracking');
      else api.open(target);
    };
    get('[data-list]').onclick = () => api.navigate('guide');
    renderStage();
  };
})();
