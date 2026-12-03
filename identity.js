(() => {
  'use strict';
  const key = 'gaojiu:portal:1';
  const choices = window.GaojiuChoices;
  const valid = value => value === 'admissions' || value === 'careers';
  let previous;

  function portal() {
    try {
      const value = JSON.parse(choices.getItem(key));
      return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    } catch { return {}; }
  }
  function state() {
    const status = choices.status(key);
    // An unresolved session is not a guest. Never display that browser's guest identity
    // while restoring an account, nor reuse a previous account's choice after sign-out.
    const sessionKnown = Boolean(status.owner) || status.loaded;
    const saved = sessionKnown ? portal() : {};
    const firstPull = Boolean(status.owner) && !status.loaded && ['loading', 'syncing'].includes(status.phase);
    const identity = !firstPull && valid(saved.identity) ? saved.identity : null;
    const canChoose = sessionKnown && !firstPull && (status.loaded || Boolean(identity));
    const settled = !['loading', 'syncing'].includes(status.phase);
    return {
      identity,
      ready:Boolean(canChoose || settled),
      canChoose:Boolean(canChoose),
      owner:status.owner,
      phase:status.phase,
      suggested:valid(saved.lastModule) ? saved.lastModule : null
    };
  }
  function publish() {
    const next = state(), serialized = JSON.stringify(next);
    if (serialized === previous) return;
    previous = serialized;
    document.dispatchEvent(new CustomEvent('gaojiu:identity-changed', {detail:next}));
  }
  function choose(value) {
    if (!valid(value)) throw new Error('请选择高考志愿或招聘就业。');
    if (!state().canChoose) throw new Error('默认身份尚未读取完成，请重新读取后再确认选择。');
    choices.setItem(key, JSON.stringify({...portal(), identity:value}), {confirmIdentity:true});
    publish();
    return state();
  }
  function refresh() {
    return Promise.resolve(choices.refresh(key)).finally(publish);
  }
  function home() {
    return ({admissions:'#admissions', careers:'#positions'})[state().identity] || '#home';
  }
  document.addEventListener('gaojiu:choices-changed', event => {
    if (!event.detail?.keys || event.detail.keys.includes(key)) publish();
  });
  document.addEventListener('gaojiu:choices-status', publish);
  window.GaojiuIdentity = {state, choose, home, refresh, retry:refresh};
  publish();
})();
