(() => {
  'use strict';

  function field(tag, text, className) {
    const item = document.createElement(tag);
    if (text !== undefined) item.textContent = text;
    if (className) item.className = className;
    return item;
  }
  function action(label, handler, primary) {
    const item = field('button', label, primary ? 'ct-primary' : 'ct-secondary');
    item.type = 'button';
    item.addEventListener('click', handler);
    return item;
  }
  const sameText = (a, b) => a.body === b.body && a.keywords === b.keywords;

  function mount(container, {editor, keywordBox, onLoaded}) {
    const account = window.GaojiuAccount;
    const title = field('h3','我的简历存档');
    const identity = field('p', '', 'ct-muted');
    const controls = field('div', undefined, 'ct-actions');
    const status = field('p', '正在连接账号服务…', 'ct-muted');
    status.setAttribute('role', 'status');
    const details = field('details');
    const preview = field('pre');
    preview.style.cssText = 'white-space:pre-wrap;overflow-wrap:anywhere;max-height:16em;overflow:auto;font:inherit';
    details.append(field('summary', '预览云端版本'), preview);
    details.hidden = true;
    container.replaceChildren(title, identity, controls, details, status);
    if (typeof account?.subscribe !== 'function' || typeof account?.ready !== 'function') {
      status.textContent = '账号服务暂时无法连接，可继续编辑和复制正文。';
      return;
    }

    const values = () => ({body:editor.value, keywords:keywordBox.value});
    const hasDraft = () => Boolean(editor.value || keywordBox.value);
    function replace(draft) {
      editor.value = draft?.body || '';
      keywordBox.value = draft?.keywords || '';
      onLoaded();
    }
    let owner = null, initialized = false, ended = false;
    let request = 0, busy = false, fetched = false;
    let remote = null, baseRevision = null, confirmation = null;
    const isCurrent = token => !ended && token === request && owner && owner.id === account.user()?.id;
    // The account dialog opens on top of the editor, preserving the guest draft in place.
    const login = action('登录或注册', () => account.signInUI(), true);
    const refresh = action('刷新存档', () => read());
    const load = action('载入云端版本', () => {
      if (!isCurrent(request) || !remote) return;
      if (hasDraft() && !sameText(values(), remote) && confirmation !== 'load') {
        confirmation = 'load';
        status.textContent = '载入后会替换编辑区中的正文和关键词。可先复制当前正文。';
        render();
        return;
      }
      replace(remote);
      baseRevision = remote.revision;
      confirmation = null;
      status.textContent = '已将云端版本载入编辑区。';
      render();
    });
    const save = action('保存到我的账号', async () => {
      if (!isCurrent(request) || !fetched || busy || !editor.value.trim()) return;
      const draft = values();
      if (remote && baseRevision !== remote.revision && !sameText(draft,remote) && confirmation !== 'save') {
        confirmation = 'save';
        status.textContent = '账号中已有一个版本。请先预览云端内容，再决定是否用当前草稿替换。';
        details.open = true;
        render();
        return;
      }
      const token = ++request;
      busy = true;
      confirmation = null;
      status.textContent = '正在保存…';
      render();
      try {
        const written = await account.saveResume(draft, remote?.revision ?? 0);
        if (!isCurrent(token)) return;
        remote = written;
        baseRevision = written.revision;
        status.textContent = sameText(draft, values()) ? '已保存到当前账号。' : '已保存点击时的版本。编辑区中还有刚刚修改的内容。';
      } catch (error) {
        if (!isCurrent(token)) return;
        if (error?.code === 'conflict') {
          await read('云端版本已更新，当前草稿已保留。请比较后选择要保留的版本。');
          return;
        }
        status.textContent = '保存未确认，当前草稿已保留。请刷新存档后重试。';
        fetched = false;
      } finally {
        if (isCurrent(token)) { busy = false; render(); }
      }
    }, true);
    const cancel = action('取消替换', () => {
      confirmation = null;
      status.textContent = '已保留当前草稿。';
      render();
    });

    function render() {
      if (!initialized) return;
      identity.textContent = owner ? '当前账号 · ' + owner.email : '登录后可在其他设备继续编辑已保存的简历。';
      details.hidden = !owner || !remote;
      // Leave preview scroll and focus intact while the person types.
      const previewText = remote ? [remote.keywords && '岗位关键词 · ' + remote.keywords, remote.body].filter(Boolean).join('\n\n') : '';
      if (preview.textContent !== previewText) preview.textContent = previewText;
      if (!owner) { controls.replaceChildren(login); return; }
      load.textContent = confirmation === 'load' ? '确认载入并替换草稿' : '载入云端版本';
      save.textContent = confirmation === 'save' ? '确认用草稿覆盖存档' : '保存到我的账号';
      save.disabled = busy || !fetched || !editor.value.trim() || Boolean(remote && sameText(values(),remote));
      load.disabled = busy || !fetched;
      refresh.disabled = busy;
      const buttons = [save];
      if (remote) buttons.push(load);
      buttons.push(refresh);
      if (confirmation) buttons.push(cancel);
      if (buttons.length !== controls.children.length || buttons.some((item,i) => controls.children[i] !== item)) {
        controls.replaceChildren(...buttons);
      }
    }

    async function read(message) {
      if (!owner || ended || account.user()?.id !== owner.id) return;
      const token = ++request;
      busy = true;
      fetched = false;
      confirmation = null;
      status.textContent = '正在查询当前账号的存档…';
      render();
      try {
        const snapshot = await account.readResume();
        if (!isCurrent(token)) return;
        remote = snapshot;
        fetched = true;
        const stamp = snapshot?.updated_at ? new Date(snapshot.updated_at) : null;
        const time = stamp && Number.isFinite(stamp.getTime()) ? stamp.toLocaleString('zh-CN',{hour12:false}) : '';
        status.textContent = message || (snapshot ? '账号中已有存档' + (time ? '，上次保存于 ' + time : '') + '。' : '当前账号还没有简历存档。');
      } catch {
        if (isCurrent(token)) status.textContent = '暂时无法读取存档。可继续编辑，稍后刷新。';
      } finally {
        if (isCurrent(token)) { busy = false; render(); }
      }
    }

    function syncOwner() {
      if (ended) return;
      const next = account.user();
      if (initialized && next?.id === owner?.id) return;
      const previous = owner;
      initialized = true;
      owner = next;
      request++;
      busy = false;
      remote = null;
      fetched = false;
      baseRevision = null;
      confirmation = null;
      details.open = false;
      if (previous) replace(null);
      render();
      if (owner) read();
      else status.textContent = '未登录时可在此编辑并分析简历。';
    }
    function input() {
      confirmation = null;
      if (owner && !busy && fetched) status.textContent = remote && sameText(values(),remote) ? '编辑区与云端存档一致。' : '当前修改尚未保存。';
      render();
    }
    editor.addEventListener('input', input);
    keywordBox.addEventListener('input', input);
    const unsubscribe = account.subscribe(syncOwner);
    const observer = new MutationObserver(() => { if (!container.isConnected) dispose(); });
    observer.observe(container.closest('#careerToolPanel') || document.body, {childList:true, subtree:true});
    function dispose() {
      ended = true;
      request++;
      unsubscribe();
      observer.disconnect();
      editor.removeEventListener('input', input);
      keywordBox.removeEventListener('input', input);
    }
    account.ready().then(syncOwner).catch(() => {
      if (!ended) status.textContent = '账号服务暂时无法连接，可继续编辑和复制正文。';
    });
    return dispose;
  }

  window.ResumeCloudEditor = {mount};
})();
