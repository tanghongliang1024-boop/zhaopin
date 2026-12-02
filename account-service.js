(() => {
  'use strict';
  const settings = window.GAOJIU_CLOUD;
  const listeners = new Set();
  let client;
  let session;
  let initializing;

  function fail(message, code) {
    return Object.assign(new Error(message), {code});
  }
  function user() {
    return session?.user ? {id:session.user.id, email:session.user.email} : null;
  }
  function update(next) {
    session = next;
    for (const listener of listeners) listener(user());
  }
  function ready() {
    if (!initializing) initializing = initialize().catch(error => {
      initializing = null;
      throw error;
    });
    return initializing;
  }
  async function initialize() {
    if (!settings?.url || !settings?.publishableKey || !window.supabase) {
      throw fail('账号服务尚未配置完成。', 'unconfigured');
    }
    if (!client) {
      client = window.supabase.createClient(settings.url, settings.publishableKey, {
        auth:{storageKey:'gaojiu-account-v1', flowType:'pkce'}
      });
      client.auth.onAuthStateChange((_event, next) => update(next));
    }
    const {data,error} = await client.auth.getSession();
    if (error) throw fail('暂时无法恢复登录，请重新登录。', 'session');
    update(data.session);
  }
  function authError(error) {
    const messages = {
      invalid_credentials:'邮箱或密码有误。',
      email_not_confirmed:'请先打开注册邮箱中的验证链接，再登录。',
      weak_password:'密码强度不足，请使用较长的密码并混合字母和数字。',
      user_already_exists:'请尝试用这个邮箱登录。',
      validation_failed:'请检查邮箱和密码格式。',
      over_email_send_rate_limit:'验证邮件发送频繁，请稍后再试。',
      over_request_rate_limit:'尝试次数较多，请稍后再试。',
      email_address_not_authorized:'当前邮件服务尚未开放给该邮箱，注册未完成。',
      email_address_invalid:'请填写有效的邮箱地址。',
      signup_disabled:'当前暂时关闭了新账号注册。'
    };
    return fail(messages[error.code] || '账号服务暂时未能完成操作，请稍后重试。', error.code || 'network');
  }
  async function signUp(email,password) {
    await ready();
    const {data,error} = await client.auth.signUp({
      email:email.trim(),password,options:{emailRedirectTo:location.origin+location.pathname}
    });
    if (error?.status === 500 && error.code === 'unexpected_failure' && error.message === 'Error sending confirmation email') {
      throw fail('验证邮件发送失败，注册未完成。若重试后仍有问题，请联系高就管理员。', 'confirmation_email_failed');
    }
    if (error) throw authError(error);
    if (data.session) update(data.session);
    return {needsConfirmation:!data.session};
  }
  async function signIn(email,password) {
    await ready();
    const {data,error} = await client.auth.signInWithPassword({email:email.trim(),password});
    if (error) throw authError(error);
    update(data.session);
  }
  async function signOut() {
    await ready();
    const {error} = await client.auth.signOut({scope:'local'});
    if (error) throw authError(error);
    update(null);
  }

  async function accountRequest(path, options, expectedOwner) {
    const owner = expectedOwner || user()?.id;
    await ready();
    const {data,error:sessionError} = await client.auth.getSession();
    if (!owner || sessionError || data.session?.user.id !== owner || user()?.id !== owner) {
      throw fail('登录状态已改变，请重新打开自己的账号。','session');
    }
    // Bind each request to the user who initiated it, even if another tab switches accounts.
    const response = await fetch(settings.url + '/rest/v1/' + path, {
      ...options, cache:'no-store', credentials:'omit',
      headers:{apikey:settings.publishableKey, Authorization:'Bearer '+data.session.access_token,'Content-Type':'application/json'}
    });
    if (user()?.id !== owner) throw fail('账号已切换，请重新打开自己的账号。','session');
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      if (error.code === '40001') throw fail('云端已有更新。请先读取最新版本，再合并保存。','conflict');
      if (error.code === '22023' || error.code === '22007' || error.code === '22008') throw fail('资料格式或关联不正确，请检查填写内容后再保存。','validation');
      if (response.status === 401 || response.status === 403) throw fail('登录已失效，请重新登录。','session');
      throw fail('云档操作未完成，请检查网络后重试。','cloud');
    }
    const result = await response.json();
    if (user()?.id !== owner) throw fail('账号已切换，请重新打开自己的账号。','session');
    return result;
  }
  async function readResume() {
    const owner = user()?.id;
    const rows = await accountRequest('gaojiu_resumes?select=body,keywords,revision,updated_at&user_id=eq.'+encodeURIComponent(owner), {}, owner);
    return rows[0] || null;
  }
  async function saveResume({body,keywords}, revision) {
    const result = await accountRequest('rpc/save_gaojiu_resume', {
      method:'POST',body:JSON.stringify({p_body:body,p_keywords:keywords,p_expected_revision:revision})
    },user()?.id);
    return Array.isArray(result) ? result[0] : result;
  }
  async function readChoices(owner) {
    const rows = [];
    for (;;) {
      const query = new URLSearchParams({select:'choice_key,value,revision',user_id:'eq.'+owner,
        order:'choice_key.asc',limit:'500',offset:String(rows.length)});
      const page = await accountRequest('gaojiu_choices?' + query, {}, owner);
      rows.push(...page);
      if (page.length < 500) return rows;
    }
  }
  function saveChoice(key, value, revision, owner) {
    return accountRequest('rpc/save_gaojiu_choice', {
      method:'POST',body:JSON.stringify({p_key:key,p_value:value,p_expected_revision:revision})
    },owner);
  }
  window.GaojiuAccount = {
    ready,user,signUp,signIn,signOut,readResume,saveResume,readChoices,saveChoice,
    readGrowth() { return accountRequest('rpc/read_growth_profile',{method:'POST',body:'{}',signal:AbortSignal.timeout(15000)},user()?.id); },
    saveGrowth(profile, revision, privacyConsent = false) { return accountRequest('rpc/save_growth_profile',{method:'POST',body:JSON.stringify({p_profile:profile,p_expected_revision:revision,p_privacy_consent:privacyConsent === true}),signal:AbortSignal.timeout(15000)},user()?.id); },
    deleteGrowth(revision) { return accountRequest('rpc/delete_growth_profile',{method:'POST',body:JSON.stringify({p_expected_revision:revision}),signal:AbortSignal.timeout(15000)},user()?.id); },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }
  };
  window.GaojiuChoices?.connect(window.GaojiuAccount);
})();
