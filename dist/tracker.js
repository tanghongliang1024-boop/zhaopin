(() => {
  'use strict';

  const stages = Object.freeze(['待投递', '已投递', '笔试', '面试', '已获录用', '已结束']);
  const prefix = 'xiangqi:application:1:';
  const records = new Map();
  const editable = ['stage', 'writtenAt', 'interviewAt', 'note'];
  const prepTasks = ['read-notice', 'practice', 'review'];
  let loaded = false;
  let notify = () => {};
  let activePanel = null;

  function keyOf(role) {
    return role?.isPosition && typeof role.bookmarkKey === 'string' ? role.bookmarkKey : '';
  }

  function validTime(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return '';
    const date = new Date(value + ':00Z');
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 16) === value ? value : '';
  }

  function safeSource(value) {
    try {
      const url = new URL(value);
      return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : '';
    } catch { return ''; }
  }

  function snapshot(role) {
    const result = {};
    for (const field of ['title', 'company', 'name', 'unit', 'location', 'kind', 'batch', 'province',
      'industry', 'ownership', 'sourceLabel', 'education', 'major', 'deadline', 'listedBy', 'parent',
      'requirements', 'assessmentsSource']) {
      if (typeof role[field] === 'string') result[field] = role[field];
    }
    result.source = safeSource(role.source || role.url);
    if (Array.isArray(role.assessments)) result.assessments = role.assessments.filter(value => typeof value === 'string');
    return Object.freeze(result);
  }

  function decode(raw) {
    try {
      const data = JSON.parse(raw);
      if (!data || !stages.includes(data.stage)) return null;
      return Object.freeze({
        stage: data.stage,
        writtenAt: validTime(data.writtenAt),
        interviewAt: validTime(data.interviewAt),
        note: typeof data.note === 'string' ? data.note.slice(0, 1200) : '',
        updatedAt: Number.isFinite(data.updatedAt) ? data.updatedAt : 0,
        prepDone: Object.freeze(Object.fromEntries(prepTasks.map(id => [id, data.prepDone?.[id] === true]))),
        job: snapshot(data.job || {})
      });
    } catch { return null; }
  }

  function load() {
    records.clear();
    try {
      for (const storageKey of window.GaojiuChoices.keys()) {
        if (!storageKey?.startsWith(prefix)) continue;
        const record = decode(window.GaojiuChoices.getItem(storageKey));
        if (record) records.set(storageKey.slice(prefix.length), record);
      }
    } catch { /* The editor reports unavailable storage when the user tries to save. */ }
    loaded = true;
  }

  function get(role) {
    if (!loaded) load();
    return records.get(keyOf(role)) || null;
  }

  // Read the latest record before applying changed fields, including edits from another tab.
  function write(role, changes, editingRecord) {
    const key = keyOf(role);
    if (!key) return;
    const storageKey = prefix + key;
    if (changes === null) {
      window.GaojiuChoices.removeItem(storageKey);
      records.delete(key);
      return;
    }
    const previous = decode(window.GaojiuChoices.getItem(storageKey));
    if (editingRecord && !previous) return false;
    const record = {...previous, ...changes, updatedAt: Date.now(), job: snapshot(role)};
    const raw = JSON.stringify(record);
    window.GaojiuChoices.setItem(storageKey, raw);
    records.set(key, decode(raw));
    return true;
  }

  function button(text, action, primary = false) {
    const el = document.createElement('button');
    el.type = 'button';
    el.textContent = text;
    el.className = primary ? 'tracker-primary' : 'modalbtn';
    el.addEventListener('click', action);
    return el;
  }

  function mount(host, role) {
    if (!host) return;
    host.replaceChildren();
    activePanel = null;
    if (!keyOf(role)) return;
    host.classList.add('tracker-panel');
    host.setAttribute('aria-label', '投递进度');
    let editing = false;

    const header = document.createElement('h3');
    header.textContent = '投递进度';
    const body = document.createElement('div');
    const status = document.createElement('p');
    status.className = 'tracker-status';
    status.setAttribute('role', 'status');
    host.append(header, body, status);

    function save(changes, message, after) {
      try {
        const result = write(role, changes, editing && changes !== null);
        if (result === false) {
          status.textContent = '这条记录已在另一标签页移除。请取消编辑后重新添加。';
          return;
        }
      } catch {
        status.textContent = '当前浏览器无法保存进度。请检查站点存储权限或剩余空间后重试。';
        return;
      }
      show();
      status.textContent = message;
      if (after) after();
      notify();
    }

    function show() {
      editing = false;
      body.replaceChildren();
      status.replaceChildren();
      const record = get(role);
      const actions = document.createElement('div');
      actions.className = 'tracker-actions';
      if (!record) {
        actions.append(
          button('加入待投递', () => save({stage: stages[0]}, '已加入投递清单。'), true),
          button('标记已投递', () => save({stage: stages[1]}, '已记录投递。'))
        );
      } else {
        const details = document.createElement('dl');
        details.className = 'facts tracker-summary';
        for (const [label, value] of [
          ['当前阶段', record.stage],
          ['笔试时间（北京时间）', record.writtenAt.replace('T', ' ')],
          ['面试时间（北京时间）', record.interviewAt.replace('T', ' ')],
          ['备注', record.note]
        ]) {
          if (!value) continue;
          const term = document.createElement('dt');
          const text = document.createElement('dd');
          term.textContent = label;
          text.textContent = value;
          details.append(term, text);
        }
        body.append(details);
        if (record.stage === stages[0]) actions.append(button('标记已投递', () => save({stage: stages[1]}, '已记录投递。'), true));
        actions.append(button('编辑进度', () => edit(record), record.stage !== stages[0]));
      }
      body.append(actions);
      actions.append(button('准备笔试', () => window.ExamPrep?.open(role)));
    }

    function edit(original) {
      editing = true;
      const form = document.createElement('form');
      form.className = 'tracker-form';
      form.innerHTML = '<div class="tracker-fields"><label>投递阶段<select name="stage"></select></label>' +
        '<label>笔试时间（北京时间）<input type="datetime-local" name="writtenAt"></label>' +
        '<label>面试时间（北京时间）<input type="datetime-local" name="interviewAt"></label>' +
        '<label class="tracker-note">备注<textarea rows="2" maxlength="1200" name="note"></textarea></label></div>';
      const fields = form.elements;
      for (const stage of stages) fields.stage.add(new Option(stage, stage));
      for (const field of editable) fields[field].value = original[field];
      const actions = document.createElement('div');
      actions.className = 'tracker-actions';
      const submit = document.createElement('button');
      submit.type = 'submit';
      submit.className = 'tracker-primary';
      submit.textContent = '保存进度';
      actions.append(submit, button('取消', () => { show(); focusEditor(); }), button('移除记录', () => {
        const removed = get(role);
        save(null, '已移除这条记录。', () => {
          if (!removed) return;
          const undo = button('撤销移除', () => {
            const restore = Object.fromEntries([...editable, 'prepDone'].map(field => [field, removed[field]]));
            save(restore, '已恢复投递记录。');
          });
          status.append(' ', undo);
          undo.focus({preventScroll: true});
        });
      }));
      form.append(actions);
      form.addEventListener('submit', event => {
        event.preventDefault();
        const changes = {};
        for (const field of editable) {
          const value = fields[field].value;
          if (value !== original[field]) changes[field] = value;
        }
        // An unchanged edit only dismisses the form. The stage can always be set backwards.
        if (Object.keys(changes).length) save(changes, '已保存投递进度。', focusEditor);
        else { show(); focusEditor(); }
      });
      status.replaceChildren();
      body.replaceChildren(form);
      fields.stage.focus({preventScroll: true});
    }

    function focusEditor() {
      body.querySelector('button')?.focus({preventScroll: true});
    }

    activePanel = {key: keyOf(role), host, refresh(ownerChanged) {
      if (editing && !ownerChanged) status.textContent = '这条记录已有更新。保存时会提交你修改的字段。';
      else show();
    }};
    show();
  }

  document.addEventListener('gaojiu:choices-changed', ({detail}) => {
    const keys = detail?.keys;
    if (keys && !detail.ownerChanged && !keys.some(key => key.startsWith(prefix))) return;
    load();
    if (activePanel?.host.isConnected && (!keys || detail.ownerChanged || keys.includes(prefix + activePanel.key))) {
      activePanel.refresh(detail?.ownerChanged);
    }
    notify();
  });

  window.Tracker = Object.freeze({
    stages, get, mount,
    setPrep(role, task, checked) {
      if (!keyOf(role) || !prepTasks.includes(task) || typeof checked !== 'boolean') return false;
      try {
        const previous = decode(window.GaojiuChoices.getItem(prefix + keyOf(role)));
        const changes = {prepDone: {...previous?.prepDone, [task]: checked}};
        if (!previous) changes.stage = stages[0];
        write(role, changes);
        if (activePanel?.key === keyOf(role) && activePanel.host.isConnected) activePanel.refresh(false);
        notify();
        return true;
      } catch { return false; }
    },
    init({onChange} = {}) { notify = typeof onChange === 'function' ? onChange : () => {}; load(); },
    has(role) { return Boolean(get(role)); },
    count() { if (!loaded) load(); return records.size; },
    missing(roles) {
      if (!loaded) load();
      const known = new Set(roles.map(keyOf));
      const missing = [];
      for (const [key, record] of records) {
        if (!known.has(key) && record.job.title && record.job.company) {
          missing.push({...record.job, url: record.job.source, bookmarkKey: key, isPosition: true, archived: true});
        }
      }
      return missing;
    }
  });
})();
