(() => {
  'use strict';

  const account = window.GaojiuAccount ||= {};
  const entry = document.getElementById('accountEntry');
  const dialog = document.createElement('dialog');
  dialog.id = 'accountDialog';
  dialog.setAttribute('aria-labelledby', 'gj-account-title');
  dialog.innerHTML = `
    <div class="gj-account-header">
      <h2 id="gj-account-title" tabindex="-1">我的账号</h2>
      <button type="button" data-close aria-label="关闭账号窗口">×</button>
    </div>
    <div class="gj-account-body">
      <div data-login hidden>
        <div class="gj-account-modes" role="group" aria-label="账号操作">
          <button type="button" data-mode="login">登录</button>
          <button type="button" data-mode="signup">注册</button>
        </div>
        <p data-signup-note class="ct-muted" hidden>注册后，请打开邮箱中来自「高就」的验证链接，再登录同步志愿资料、简历与求职记录。</p>
        <p data-recovery-note class="ct-muted" hidden>邮箱验证已完成。请输入并确认新的登录密码，至少8个字符。</p>
        <form>
          <label for="gj-account-email">邮箱</label>
          <input type="email" id="gj-account-email" name="email" autocomplete="username" autocapitalize="none" spellcheck="false" required>
          <label for="gj-account-password">密码</label>
          <input type="password" id="gj-account-password" name="password" autocomplete="current-password" required>
          <label for="gj-account-confirm" hidden>确认密码</label>
          <input type="password" id="gj-account-confirm" autocomplete="new-password" aria-describedby="gj-account-mismatch" hidden>
          <span id="gj-account-mismatch" role="alert" hidden>两次输入的密码不一致，请重新确认。</span>
          <button type="submit" class="gj-account-primary">登录</button>
        </form>
        <div data-help class="gj-account-actions gj-account-help">
          <button type="button" data-recover class="gj-account-secondary">找回密码</button>
          <button type="button" data-resend class="gj-account-secondary">重发验证邮件</button>
        </div>
      </div>
      <div data-member hidden>
        <p>当前登录邮箱<br><strong data-address></strong></p>
        <p data-choice-status role="status"></p>
        <div class="gj-account-actions">
          <button type="button" data-resume class="gj-account-primary">管理云简历</button>
          <button type="button" data-import class="gj-account-secondary" hidden>合并本机访客记录</button>
          <button type="button" data-logout class="gj-account-secondary">退出登录</button>
        </div>
      </div>
      <p data-status role="status" aria-live="polite" aria-atomic="true"></p>
      <button type="button" data-retry class="gj-account-secondary" hidden>重新连接</button>
    </div>`;
  document.body.append(dialog);

  const find = selector => dialog.querySelector(selector);
  const form = find('form');
  const email = form.elements.email;
  const password = form.elements.password;
  const confirmation = find('#gj-account-confirm');
  const mismatch = find('#gj-account-mismatch');
  const submit = find('[type=submit]');
  const title = find('h2');
  const status = find('[data-status]');
  const choices = window.GaojiuChoices;
  const importButton = find('[data-import]');
  let mode = 'login';
  let service = 'waiting';
  let failureMessage = '';
  let working = false;
  let current = null;
  let fromEditor = false;
  let visit = 0;
  let unsubscribe;

  function showMismatch(show) {
    mismatch.hidden = !show;
    confirmation.setAttribute('aria-invalid', String(show));
  }

  function clearPasswords() {
    password.value = '';
    confirmation.value = '';
    showMismatch(false);
  }

  function setMode(nextMode) {
    mode = nextMode;
    for (const button of dialog.querySelectorAll('[data-mode]')) {
      button.setAttribute('aria-pressed', String(mode === button.dataset.mode));
    }
    clearPasswords();
    confirmation.required = mode === 'signup' || mode === 'recovery';
    confirmation.hidden = !confirmation.required;
    find('label[for="gj-account-confirm"]').hidden = confirmation.hidden;
    password.autocomplete = mode === 'login' ? 'current-password' : 'new-password';
    password.minLength = mode === 'login' ? 1 : 8;
    password.maxLength = 128;
    email.hidden = mode === 'recovery';
    email.required = !email.hidden;
    find('label[for="gj-account-email"]').hidden = email.hidden;
    find('.gj-account-modes').hidden = mode === 'recovery';
    find('[data-help]').hidden = mode === 'recovery';
    find('[data-signup-note]').hidden = mode !== 'signup';
    find('[data-recovery-note]').hidden = mode !== 'recovery';
    submit.textContent = mode === 'login' ? '登录账号' : mode === 'recovery' ? '保存新密码' : '注册账号';
  }

  function render() {
    const ready = service === 'ready';
    const recovering = ready && account.recoveryPending?.();
    if (recovering && mode !== 'recovery') setMode('recovery');
    if (!recovering && !current && mode === 'recovery') setMode('login');
    if (entry) entry.textContent = current ? '我的账号' : '登录 / 注册';
    title.textContent = recovering ? '设置新密码' : current ? '我的账号' : '高就账号';
    find('[data-login]').hidden = !ready || (!!current && !recovering);
    find('[data-member]').hidden = !ready || !current || !!recovering;
    find('[data-address]').textContent = current?.email || '';
    find('[data-choice-status]').textContent = current ? choices?.describe() || '' : '';
    importButton.hidden = !current || !choices?.guestCount();
    importButton.disabled = working;
    find('[data-retry]').hidden = service !== 'failed';
    for (const control of dialog.querySelectorAll('form input, form button, [data-mode], [data-logout], [data-resume], [data-recover], [data-resend]')) {
      control.disabled = working;
    }
    if (service === 'waiting') status.textContent = '正在连接账号服务…';
    if (service === 'failed') status.textContent = failureMessage;
  }

  function readSession() {
    const next = account.user();
    if (next?.id !== current?.id) {
      email.value = '';
      clearPasswords();
      status.textContent = '';
    }
    current = next;
    render();
    if (account.recoveryPending?.() && !dialog.open) open();
  }

  async function connect() {
    service = 'waiting';
    render();
    try {
      await account.ready();
      if (typeof unsubscribe === 'function') unsubscribe();
      service = 'ready';
      status.textContent = '';
      unsubscribe = account.subscribe(readSession);
      readSession();
    } catch (error) {
      service = 'failed';
      failureMessage = error?.code === 'unconfigured'
        ? '账号服务尚未配置完成。你仍可在此浏览器使用志愿和求职工具。'
        : '暂时无法连接账号服务。请稍后重试，仍可继续使用此浏览器中的志愿和求职工具。';
      current = null;
      render();
    }
  }

  function errorMessage(error, action) {
    // The account service translates provider errors into messages for applicants.
    if (typeof error?.message === 'string' && /[\u4e00-\u9fff]/.test(error.message)) return error.message;
    return action + '未完成，请稍后再试。';
  }

  function open() {
    if (dialog.open) return;
    visit++;
    fromEditor = !!document.querySelector('#careerToolsDialog[open] #ct-resume-text');
    setMode(account.recoveryPending?.() ? 'recovery' : 'login');
    email.value = '';
    status.textContent = working ? '正在等待账号服务…' : account.authNotice?.() || '';
    render();
    dialog.showModal();
    const focus = mode === 'recovery' ? password : service === 'ready' && !current && !working ? email : title;
    focus.focus({preventScroll:true});
  }
  account.signInUI = open;
  if (entry) {
    entry.setAttribute('aria-haspopup','dialog');
    entry.addEventListener('click',open);
  }

  find('[data-close]').onclick = () => dialog.close();
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    visit++;
    fromEditor = false;
    email.value = '';
    clearPasswords();
    status.textContent = '';
  });
  for (const button of dialog.querySelectorAll('[data-mode]')) {
    button.onclick = () => {
      if (mode !== button.dataset.mode) {
        setMode(button.dataset.mode);
        status.textContent = '';
        email.focus();
      }
    };
  }
  find('[data-retry]').onclick = connect;
  document.addEventListener('gaojiu:choices-status', () => {
    if (current) find('[data-choice-status]').textContent = choices.describe();
  });
  importButton.onclick = async () => {
    const id = current?.id;
    importButton.disabled = true;
    try {
      const result = await choices.importGuest();
      if (dialog.open && current?.id === id) status.textContent = result;
    } catch (error) {
      if (dialog.open && current?.id === id) status.textContent = errorMessage(error, '合并');
    } finally { render(); }
  };
  find('[data-resume]').onclick = () => {
    if (fromEditor) return dialog.close();
    if (typeof window.openGaojiuResume !== 'function') {
      status.textContent = '简历工具暂未加载，请刷新页面后重试。';
      return;
    }
    dialog.close();
    window.openGaojiuResume();
  };

  async function authenticate(action) {
    if (working || service !== 'ready') return;
    const activeVisit = visit;
    const label = {login:'登录', signup:'注册', logout:'退出登录',recoverMail:'发送找回邮件',resend:'重发验证邮件',recovery:'更新密码'}[action];
    const address = email.value.trim();
    working = true;
    render();
    status.textContent = '正在' + label + '…';
    try {
      let needsConfirmation = false;
      if (action === 'recoverMail' || action === 'resend') {
        await (action === 'recoverMail' ? account.requestPasswordReset(address) : account.resendVerification(address));
        if (activeVisit === visit && dialog.open) status.textContent = action === 'recoverMail'
          ? '如果该邮箱已注册，你将收到找回密码邮件。请在当前浏览器中打开邮件链接。'
          : '如果该邮箱需要验证，你将收到验证邮件。请检查收件箱和垃圾邮件。';
        return;
      } else if (action === 'recovery') {
        await account.updatePassword(password.value);
      } else if (action === 'signup') {
        const result = await account.signUp(address, password.value);
        needsConfirmation = result.needsConfirmation;
      } else if (action === 'login') {
        await account.signIn(address, password.value);
      } else {
        await account.signOut();
      }
      readSession();
      if (activeVisit !== visit || !dialog.open) return;
      if (current && fromEditor && action !== 'logout') {
        dialog.close();
        return;
      }
      setMode('login');
      if (action === 'recovery') {
        status.textContent = '密码已更新。当前账号已登录。';
      } else if (action === 'logout') {
        status.textContent = '已退出登录。';
      } else if (!current) {
        email.value = address;
        status.textContent = needsConfirmation ? '此账号需要验证邮箱。收到验证邮件后，请打开邮件中的链接，再回来登录。' : '请使用邮箱和密码登录。';
      } else {
        status.textContent = '已登录。';
        title.focus();
      }
    } catch (error) {
      if (activeVisit === visit && dialog.open) status.textContent = errorMessage(error,label);
    } finally {
      working = false;
      if (activeVisit !== visit && dialog.open) status.textContent = '';
      render();
      if (activeVisit === visit && dialog.open && action === 'logout' && !current) email.focus();
    }
  }
  form.addEventListener('input', event => {
    if (!mismatch.hidden && (event.target === password || event.target === confirmation)) {
      showMismatch(confirmation.value !== '' && password.value !== confirmation.value);
    }
  });
  form.onsubmit = event => {
    event.preventDefault();
    if ((mode === 'signup' || mode === 'recovery') && password.value !== confirmation.value) {
      status.textContent = '';
      showMismatch(true);
      confirmation.focus();
      return;
    }
    authenticate(mode);
  };
  find('[data-logout]').onclick = () => authenticate('logout');
  find('[data-recover]').onclick = () => { if (email.reportValidity()) authenticate('recoverMail'); };
  find('[data-resend]').onclick = () => { if (email.reportValidity()) authenticate('resend'); };
  connect();
})();
