(() => {
  'use strict';
  let settings = window.GAOJIU_CLOUD;
  const listeners = new Set();
  let client;
  let session;
  let initializing;
  let recoveryOwner = null;
  let callbackNotice = '';

  function fail(message, code) {
    return Object.assign(new Error(message), {code});
  }
  function user() {
    return session?.user ? {id:session.user.id, email:session.user.email} : null;
  }
  function update(next) {
    if (recoveryOwner && next?.user?.id !== recoveryOwner) recoveryOwner = null;
    session = next;
    if (next?.user) callbackNotice = '';
    for (const listener of listeners) listener(user());
  }
  function ready() {
    if (!initializing) initializing = initialize().catch(error => {
      initializing = null;
      throw error;
    });
    return initializing;
  }
  // Retry only the missing same-site resources on an explicit user action.
  async function reloadMissingComponents() {
    const missing=[];
    if (!window.supabase?.createClient) missing.push('sdk');
    if (!window.GAOJIU_CLOUD?.url || !window.GAOJIU_CLOUD.publishableKey) missing.push('config');
    await Promise.all(missing.map(component=>new Promise((resolve,reject)=>{
      const original=document.querySelector('script[data-account-component="'+component+'"]');
      if (!original || new URL(original.src).origin!==location.origin) { reject(fail('账号组件未加载。','unconfigured')); return; }
      const script=document.createElement('script');
      script.onload=()=>{script.remove();resolve();};
      script.onerror=()=>{script.remove();reject(fail('账号组件暂未加载。','unconfigured'));};
      script.src=original.src;
      original.after(script);
    })));
  }
  async function initialize() {
    settings=window.GAOJIU_CLOUD;
    if (!settings?.url || !settings?.publishableKey || !window.supabase) {
      throw fail('账号服务尚未配置完成。', 'unconfigured');
    }
    if (!client) {
      // Retain only a known error code before the SDK consumes its callback URL.
      // Never display error_description or treat URL content as authentication proof.
      if (typeof location === 'object') {
        const fragment = new URLSearchParams((location.hash || '').replace(/^#/,''));
        const query = new URLSearchParams(location.search || '');
        const code = fragment.get('error_code') || query.get('error_code');
        if (['otp_expired','flow_state_expired','flow_state_not_found','bad_code_verifier'].includes(code)) callbackNotice = '验证链接已失效或不适用于当前浏览器，请重新申请邮件并在本浏览器打开。';
      }
      client = window.supabase.createClient(settings.url, settings.publishableKey, {
        auth:{storageKey:'gaojiu-account-v1', flowType:'pkce'}
      });
      client.auth.onAuthStateChange((event, next) => {
        if (event === 'PASSWORD_RECOVERY') recoveryOwner = next?.user?.id || null;
        if (event === 'SIGNED_OUT') recoveryOwner = null;
        update(next);
      });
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
      signup_disabled:'当前暂时关闭了新账号注册。',
      otp_expired:'验证链接已失效，请重新申请邮件。',
      same_password:'新密码不能与原密码相同。'
    };
    return fail(messages[error.code] || '账号服务暂时未能完成操作，请稍后重试。', error.code || 'network');
  }
  async function signUp(email,password) {
    await ready();
    const {data,error} = await client.auth.signUp({
      email:email.trim(),password,options:{emailRedirectTo:location.origin+location.pathname}
    });
    if (error?.status === 500 && error.message === 'Error sending confirmation email') {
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

  function timed(operation) {
    let active = true, timer;
    const expired = () => fail('操作等待超时，请确认网络后重试。', 'timeout');
    const timeout = new Promise((_resolve, reject) => { timer = setTimeout(() => { active = false; reject(expired()); }, 15000); });
    const work = Promise.resolve().then(() => operation(() => { if (!active) throw expired(); }));
    return Promise.race([work, timeout]).finally(() => { active = false; clearTimeout(timer); });
  }
  function emailAddress(value) {
    if (typeof value !== 'string' || value.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) throw fail('请填写有效的邮箱地址。', 'validation');
    return value.trim();
  }
  const returnUrl = () => location.origin + location.pathname;
  function resendVerification(address) {
    return timed(async () => {
      const email = emailAddress(address); await ready();
      const {error} = await client.auth.resend({type:'signup',email,options:{emailRedirectTo:returnUrl()}});
      if (error) throw authError(error);
    });
  }
  function requestPasswordReset(address) {
    return timed(async () => {
      const email = emailAddress(address); await ready();
      const {error} = await client.auth.resetPasswordForEmail(email,{redirectTo:returnUrl()});
      if (error) throw authError(error);
    });
  }
  function recoveryPending() { return !!recoveryOwner && user()?.id === recoveryOwner; }
  function updatePassword(password) {
    const owner = user()?.id;
    const wasRecovery = recoveryPending();
    return timed(async assertActive => {
      await ready();
      if (!wasRecovery) throw fail('请先打开找回密码邮件中的有效链接。', 'recovery_required');
      if (owner !== user()?.id || !recoveryPending()) throw fail('账号已切换，请重新申请找回密码。', 'session');
      if (typeof password !== 'string' || password.length < 8 || password.length > 128) throw fail('新密码请使用8至128个字符。', 'validation');
      const {data,error:sessionError} = await client.auth.getSession();
      assertActive();
      if (sessionError || owner !== user()?.id || data.session?.user.id !== owner || !recoveryPending()) throw fail('账号已切换或登录已失效，请重新申请找回密码。','session');
      // updateUser reads storage again after its cross-tab SDK lock. Bind the sensitive
      // HTTP write to the already-checked initiating session instead of a later owner.
      const response = await fetch(settings.url+'/auth/v1/user',{
        method:'PUT',body:JSON.stringify({password}),cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(15000),
        headers:{apikey:settings.publishableKey,Authorization:'Bearer '+data.session.access_token,'Content-Type':'application/json','X-Supabase-Api-Version':'2024-01-01'}
      });
      const body = await response.json().catch(()=>null);
      assertActive();
      if (owner !== user()?.id) throw fail('账号已切换，请重新申请找回密码。', 'session');
      if (!response.ok) {
        if (response.status===401 || response.status===403) throw fail('验证链接或登录已失效，请重新申请找回密码。','session');
        throw authError({code:typeof body?.code==='string'?body.code:body?.error_code,status:response.status,message:body?.msg});
      }
      if (body?.id !== owner) throw fail('密码更新结果无法确认，请重新登录检查。','session');
      recoveryOwner = null;
      update({...session,user:body});
    });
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
      if (path.startsWith('rpc/') && growthV2Arguments[path.slice(4)] && error.code === 'P0001') {
        const messages = {consent:'请先确认本次云端保存用途。',upgrade_required:'请先确认升级职业成长档案。',limit:'记录数量已达到当前上限。',not_found:'记录不存在或已被删除。',validation:'资料格式或关联不正确，请检查填写内容。',conflict:'云端已有更新，请重新读取后操作。'};
        if (Object.hasOwn(messages,error.hint)) throw fail(messages[error.hint],error.hint);
      }
      if (path === 'rpc/mutate_job_workspace_v3' && error.code === 'PT503') throw fail('新增记录已暂停，仍可撤回资料。','paused');
      if (path === 'rpc/mutate_job_workspace_v3' && error.code === 'PT404') throw fail('记录已不存在，请重新读取。','conflict');
      if ((path === 'rpc/mutate_job_workspace_v3' && response.status === 409) || error.code === '40001') throw fail('云端已有更新。请先读取最新版本，再合并保存。','conflict');
      if (error.code === '22023' || error.code === '22007' || error.code === '22008') throw fail('资料格式或关联不正确，请检查填写内容后再保存。','validation');
      if (response.status === 403 && path.startsWith('rpc/read_job_metrics_v3')) throw fail('当前账号无权查看运营月报。','forbidden');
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
  const admissionKeys=['gaojiu:admissions-profile:1','gaojiu:admissions-plans:1','gaojiu:admissions-favorites:1'];
  async function readOrdinaryChoices(owner) {
    const rows = [];
    for (;;) {
      const query = new URLSearchParams({select:'choice_key,value,revision',user_id:'eq.'+owner,
        choice_key:'not.in.('+admissionKeys.join(',')+')',order:'choice_key.asc',limit:'500',offset:String(rows.length)});
      const page = await accountRequest('gaojiu_choices?' + query, {signal:AbortSignal.timeout(15000)}, owner);
      rows.push(...page);
      if (page.length < 500) return rows;
    }
  }
  async function readChoices(owner, group) {
    if (group === 'ordinary') return readOrdinaryChoices(owner);
    const drafts = journeyV4({op:'legacy.read'},owner).then(result => result.choices);
    if (group === 'admissions') return drafts;
    const [ordinary, admissions] = await Promise.all([readOrdinaryChoices(owner),drafts]);
    return ordinary.concat(admissions);
  }
  function saveChoice(key, value, revision, owner) {
    if(admissionKeys.includes(key)){
      return journeyV4({op:'legacy.save',key,value,expectedRevision:revision,commandId:crypto.randomUUID()},owner).then(result=>result.revision);
    }
    return accountRequest('rpc/save_gaojiu_choice', {
      method:'POST',body:JSON.stringify({p_key:key,p_value:value,p_expected_revision:revision})
    },owner);
  }
  const growthV2Arguments = Object.freeze({
    read_growth_v2:[],
    mutate_growth_v2:['p_command','p_expected_revision','p_command_id','p_privacy_consent'],
    list_growth_history_v2:['p_anchor_revision','p_before_revision','p_limit'],
    get_growth_snapshot_v2:['p_revision']
  });
  function growthV2Rpc(name,args) {
    const owner = user()?.id;
    if (!owner) return Promise.reject(fail('请先登录，再读取或保存成长资料。','session'));
    return timed(async () => {
      const fields = typeof name === 'string' && Object.hasOwn(growthV2Arguments,name) ? growthV2Arguments[name] : null;
      if (!fields || !args || typeof args !== 'object' || Array.isArray(args) || Object.keys(args).length !== fields.length || fields.some(key=>!Object.hasOwn(args,key))) throw fail('职业成长请求字段不正确。','validation');
      try {
        return await accountRequest('rpc/'+name,{method:'POST',body:JSON.stringify(args),signal:AbortSignal.timeout(15000)},owner);
      } catch(error) {
        if (error?.name === 'AbortError' || error?.name === 'TimeoutError' || error?.code === 'cloud' || !error?.code) throw fail('网络连接未完成，请稍后重试。','network');
        throw error;
      }
    }).catch(error => { if (error?.code === 'timeout') throw fail('网络连接未完成，请稍后重试。','network'); throw error; });
  }
  function graduateRpc(name,args) {
    const fields = {list_job_growth_choices_v3:[],read_job_workspace_v3:[],mutate_job_workspace_v3:['p_command_id','p_expected_revision','p_command'],read_job_metrics_v3:['p_month']};
    if (!Object.hasOwn(fields,name) || !args || Object.keys(args).length!==fields[name].length || fields[name].some(key=>!Object.hasOwn(args,key))) return Promise.reject(fail('选岗请求字段不正确。','validation'));
    return accountRequest('rpc/'+name,{method:'POST',body:JSON.stringify(args),signal:AbortSignal.timeout(15000)},user()?.id);
  }
  async function journeyV4(envelope,owner=user()?.id) {
    if (!owner) throw fail('请先登录。','session');
    await ready();
    const {data,error}=await client.auth.getSession();
    if (error || data.session?.user.id!==owner || user()?.id!==owner) throw fail('登录账号已改变。','session');
    if (!settings.journeyUrl) throw fail('全链路档案服务尚未配置。','unconfigured');
    let response;
    try {
      response=await fetch(settings.journeyUrl,{method:'POST',credentials:'omit',cache:'no-store',redirect:'error',
        signal:AbortSignal.timeout(15000),headers:{Authorization:'Bearer '+data.session.access_token,'Content-Type':'application/json'},body:JSON.stringify(envelope)});
    } catch { throw fail('档案服务暂时无法连接，请稍后重试。','network'); }
    if (user()?.id!==owner) throw fail('登录账号已改变。','session');
    let body;
    try { body=await response.json(); } catch { throw fail('档案服务返回异常，请稍后重试。','network'); }
    if (user()?.id!==owner) throw fail('登录账号已改变。','session');
    if (!response.ok) {
      const statusErrors={400:['资料无法核对，请检查输入。','validation'],401:['登录已失效，请重新登录。','session'],
        403:['当前账号没有相应权限。','forbidden'],404:['记录已不存在，请重新载入。','not_found'],
        409:['记录或授权已有变化，请重新读取。','conflict'],422:['资料无法核对，请检查输入。','validation'],
        503:['服务暂时不可用，请稍后重试。','network']};
      throw fail(...(statusErrors[response.status]||['服务暂时不可用，请稍后重试。','network']));
    }
    return body;
  }
  async function journeyPolicy(){
    const policies={admissions:null,study:null,career:null};
    try{
      const response=await fetch(settings.url+'/rest/v1/rpc/read_journey_policy_v4',{method:'POST',credentials:'omit',cache:'no-store',redirect:'error',
        headers:{apikey:settings.publishableKey,'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(6000)});
      if(!response.ok)return policies;
      const data=await response.json();
      for(const phase of Object.keys(policies)){
        const row=data?.[phase];
        if(!row||row.phase!==phase||!row.id||!row.ruleVersion)continue;
        const weights=['P','C','S','R'].map(k=>row.weights?.[k]);
        if(weights.every(x=>Number.isFinite(x)&&x>=0&&x<=100)&&Math.abs(weights.reduce((a,b)=>a+b,0)-100)<0.000001)policies[phase]=row;
      }
    }catch{/* Offline students can still use the published baseline bundled with this release. */}
    return policies;
  }
  async function journeyFeatures(){
    const disabled={recommendations:false,transfer:false,notifications:false,schoolReports:false};
    try{
      if(!settings.journeyUrl)return disabled;
      const r=await fetch(settings.journeyUrl+'/features',{credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(6000)});
      if(!r.ok)return disabled;
      const flags=await r.json();
      return Object.fromEntries(Object.keys(disabled).map(k=>[k,flags?.[k]===true]));
    }catch{return disabled;}
  }
  window.GaojiuAccount = {
    journeyPolicy,
    reloadMissingComponents,
    journeyFeatures,
    journeyV4,
    graduateRpc,
    async verifiedClaims(jwks) {
      const token = session?.access_token;
      if (!token) return null;
      const {data,error} = await client.auth.getClaims(token, {jwks});
      return !error && session?.access_token === token ? data?.claims || null : null;
    },
    sessionDetails() {
      const u = session?.user;
      return u ? {id:u.id, email:u.email, confirmedAt:u.email_confirmed_at,
        anonymous:u.is_anonymous, expiresAt:session.expires_at} : null;
    },
    ready,user,signUp,signIn,signOut,readResume,saveResume,readChoices,saveChoice,
    resendVerification,requestPasswordReset,updatePassword,recoveryPending,growthV2Rpc,
    authNotice:() => callbackNotice,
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
