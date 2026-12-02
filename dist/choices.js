(() => {
  'use strict';
  const fixedKeys = new Set([
    'xiangqi:bookmarks:1', 'xiangqi:checklist:1', 'xiangqi:eligibility:1', 'xiangqi:compare:1',
    'xiangqi:filters:1', 'gaojiu:stage-guide:1', 'gaojiu:assessment:1', 'gaojiu:papers:1',
    'gaojiu:admissions-profile:1', 'gaojiu:admissions-plans:1', 'gaojiu:admissions-favorites:1', 'gaojiu:portal:1'
  ]);
  const scopedPrefix = 'gaojiu:account-choices:1:';
  const allowed = key => typeof key === 'string' && (fixedKeys.has(key) || key.startsWith('xiangqi:application:1:'));
  const accountPrefix = id => scopedPrefix + id + '/';
  const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const empty = () => ({revision:0, base:null, value:null, pending:false});
  let account, owner = null, generation = 0, running, pull = false, again = false;
  let retryTimer, retryDelay = 2000, phase = 'loading';
  let sessionReady = false, restoring, unsubscribe;
  const loadedOwners = new Set();

  function keysFor(id) {
    const prefix = id ? accountPrefix(id) : '';
    const result = [];
    for (let i = 0; i < localStorage.length; i++) {
      const physical = localStorage.key(i);
      if (physical?.startsWith(prefix)) {
        const key = physical.slice(prefix.length);
        if (allowed(key)) result.push(key);
      }
    }
    return result;
  }
  function record(id, key) {
    const row = JSON.parse(localStorage.getItem(accountPrefix(id) + key));
    if (!row) return empty();
    if (!row.pending) row.base = row.value;
    return row;
  }
  function put(id, key, row) {
    localStorage.setItem(accountPrefix(id) + key, JSON.stringify(row.pending ? row : {
      revision:row.revision, value:row.value, pending:false
    }));
  }
  function same(a, b) {
    if (a === b) return true;
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every(k => Object.hasOwn(b, k) && same(a[k], b[k]));
  }
  // Replay local additions and removals on the remote list. Comparisons identify a job by its stable ID.
  function mergeList(before, local, remote, compare) {
    const id = item => compare ? item?.id : item;
    const baseIds = new Set(before.map(id)), localIds = new Set(local.map(id));
    const kept = remote.filter(item => !baseIds.has(id(item)) || localIds.has(id(item)));
    const seen = new Set(kept.map(id));
    for (const item of local) {
      if (!baseIds.has(id(item)) && !seen.has(id(item))) { kept.push(item); seen.add(id(item)); }
    }
    return compare ? kept.slice(0, 3) : kept;
  }
  function merge(key, base, local, remote, field = '') {
    if (same(local, base)) return remote;
    if (same(remote, base) || same(local, remote)) return local;
    if (local == null || (remote == null && base != null)) return null;
    if (Array.isArray(local) && Array.isArray(remote) &&
        (['xiangqi:bookmarks:1','xiangqi:checklist:1','xiangqi:compare:1'].includes(key) || (key === 'gaojiu:stage-guide:1' && field === 'done'))) {
      return mergeList(Array.isArray(base) ? base : [], local, remote, key === 'xiangqi:compare:1');
    }
    if (isObject(local) && isObject(remote)) {
      const keys = new Set([...Object.keys(remote), ...Object.keys(local), ...Object.keys(base || {})]);
      return Object.fromEntries([...keys].map(k => [k, merge(key, base?.[k], local[k], remote[k], k)])
        .filter(([,value]) => value !== undefined));
    }
    return local;
  }
  function announce(keys, ownerChanged = false) {
    document.dispatchEvent(new CustomEvent('gaojiu:choices-changed', {detail:{keys, ownerChanged}}));
  }
  function setPhase(next) {
    phase = next;
    document.dispatchEvent(new Event('gaojiu:choices-status'));
  }
  function describe() {
    return ({
      loading:'正在恢复登录状态…',
      guest:'访客选择保存在此浏览器，登录后可导入账号。', syncing:'正在同步个人记录…',
      synced:'个人记录已同步到账号。', offline:'当前离线，联网后会同步此设备上的更改。',
      error:'个人记录同步未完成，将自动重试。'
    })[phase];
  }
  function receive(id, rows) {
    const changed = [];
    for (const {choice_key:key, value:remote, revision} of rows) {
      if (!allowed(key)) continue;
      const old = record(id, key);
      if (revision <= old.revision) continue;
      let value = old.pending ? merge(key, old.base, old.value, remote) : remote;
      // Re-confirming the cached default is still an explicit choice, even when its
      // value did not change locally. Keep that intent through an offline conflict.
      if (key === 'gaojiu:portal:1' && old.pending && ['admissions','careers'].includes(old.identityIntent)) {
        value = {...(isObject(value) ? value : {}), identity:old.identityIntent};
      }
      put(id, key, {base:remote, revision, value, pending:!same(value, remote), identityIntent:old.identityIntent});
      if (!same(value, old.value)) changed.push(key);
    }
    if (changed.length) announce(changed);
  }
  async function synchronize(id, version) {
    const active = () => generation === version && account.user()?.id === id;
    if (!active()) return;
    async function readRemote() {
      const rows = await account.readChoices(id);
      if (active()) {
        loadedOwners.add(id);
        receive(id, rows);
        document.dispatchEvent(new Event('gaojiu:choices-status'));
      }
    }
    setPhase('syncing');
    do {
      again = false;
      if (pull || !loadedOwners.has(id)) { pull = false; await readRemote(); }
      if (!active()) return;
      for (const key of keysFor(id)) {
        if (!active()) return;
        const sent = record(id, key);
        if (!sent.pending) continue;
        let revision;
        try {
          revision = await account.saveChoice(key, sent.value, sent.revision, id);
        } catch (error) {
          if (!active()) return;
          if (error.code !== 'conflict') throw error;
          await readRemote();
          again = true;
          continue;
        }
        if (!active()) return;
        const latest = record(id, key);
        if (latest.revision < revision) {
          const pending = !same(latest.value, sent.value);
          put(id, key, {base:sent.value, revision, value:latest.value, pending, identityIntent:latest.identityIntent});
          if (pending) again = true;
        }
      }
    } while (active() && (again || pull));
    if (active()) { retryDelay = 2000; setPhase('synced'); }
  }
  function run() {
    if (!owner) return Promise.resolve();
    if (running) { again = true; return running; }
    clearTimeout(retryTimer);
    if (!navigator.onLine) { setPhase('offline'); return Promise.resolve(); }
    const id = owner, version = generation;
    running = Promise.resolve().then(() => synchronize(id, version)).catch(() => {
      if (generation !== version) return;
      pull = true;
      setPhase(navigator.onLine ? 'error' : 'offline');
      retryTimer = setTimeout(refresh, retryDelay);
      retryDelay = Math.min(retryDelay * 2, 60000);
    }).finally(() => { if (generation === version) running = null; });
    return running;
  }
  function restoreSession() {
    if (sessionReady) return Promise.resolve();
    if (restoring) return restoring;
    if (!account) return Promise.resolve();
    const service = account;
    setPhase('loading');
    // Never await account APIs from an auth-state callback. Its work starts after it returns.
    restoring = Promise.resolve().then(() => service.ready()).then(() => {
      if (account !== service) return;
      sessionReady = true;
      changeOwner(service.user());
      if (!owner) setPhase('guest');
    }).catch(() => {
      if (account === service) setPhase(navigator.onLine ? 'error' : 'offline');
    }).finally(() => { if (account === service) restoring = null; });
    return restoring;
  }
  function refresh() {
    if (!sessionReady) return restoreSession().then(() => sessionReady ? refresh() : undefined);
    pull = true;
    return run();
  }
  function changeOwner(user) {
    const next = user?.id || null;
    if (next === owner) return;
    generation++;
    owner = next;
    loadedOwners.delete(next);
    clearTimeout(retryTimer);
    running = null; again = false; pull = true; retryDelay = 2000;
    setPhase(next ? 'syncing' : 'guest');
    announce(null, true);
    if (next) run();
  }
  function getItem(key) {
    if (!allowed(key)) return null;
    if (!owner) return localStorage.getItem(key);
    const value = record(owner, key).value;
    return value === null ? null : JSON.stringify(value);
  }
  function write(key, value, confirmIdentity = false) {
    if (!allowed(key)) throw new Error('无法保存此类记录。');
    if (!owner) {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(value));
      return;
    }
    const old = record(owner, key);
    const explicitIdentity = key === 'gaojiu:portal:1' && confirmIdentity && ['admissions','careers'].includes(value?.identity);
    if (same(value, old.value) && !explicitIdentity) return;
    put(owner, key, {...old, value, pending:true, ...(explicitIdentity ? {identityIntent:value.identity} : {})});
    run();
  }
  function guestCount() {
    try { return keysFor(null).length; } catch { return 0; }
  }
  async function importGuest() {
    const version = generation;
    if (!owner) throw new Error('请先登录账号。');
    await refresh();
    if (generation !== version || phase !== 'synced') throw new Error('请在联网并同步账号后再导入。');
    const changed = [];
    for (const key of keysFor(null)) {
      let guest;
      try { guest = JSON.parse(localStorage.getItem(key)); } catch { continue; }
      if (guest == null) continue;
      // A default identity is an explicit account choice, never a guest-record import.
      if (key === 'gaojiu:portal:1') {
        if (!isObject(guest)) continue;
        guest = {...guest};
        delete guest.identity;
        if (!Object.keys(guest).length) continue;
      }
      const row = record(owner, key);
      // A saved deletion belongs to the account as much as a saved selection.
      if (row.revision && row.value === null) continue;
      let value = row.value === null ? guest : merge(key, null, row.value, guest);
      if (key === 'xiangqi:compare:1' && Array.isArray(row.value) && Array.isArray(guest)) {
        value = mergeList([], guest, row.value, true);
      }
      if (!same(value, row.value)) { write(key, value); changed.push(key); }
    }
    if (changed.length) announce(changed);
    await run();
    if (generation !== version) return '';
    return phase === 'synced' ? '已合并本机访客记录。' : describe();
  }
  window.addEventListener('storage', event => {
    if (event.storageArea !== localStorage) return;
    if (!event.key) { announce(null); if (owner) refresh(); return; }
    if (!owner) { if (allowed(event.key)) announce([event.key]); return; }
    const prefix = accountPrefix(owner);
    if (!event.key.startsWith(prefix)) return;
    const key = event.key.slice(prefix.length);
    const before = JSON.parse(event.oldValue) || empty(), after = JSON.parse(event.newValue) || empty();
    if (!same(before.value, after.value)) announce([key]);
    if (after.pending) run();
  });
  window.addEventListener('online', refresh);
  window.addEventListener('offline', () => { if (owner) setPhase('offline'); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && owner) refresh(); });
  window.GaojiuChoices = {
    getItem, setItem:(key, raw, options) => write(key, JSON.parse(raw), options?.confirmIdentity === true), removeItem:key => write(key, null),
    keys:() => keysFor(owner).filter(key => getItem(key) !== null), describe, guestCount, importGuest, refresh,
    status:() => ({owner, phase, loaded:sessionReady && (!owner || loadedOwners.has(owner))}),
    connect(service) {
      if (account === service) return;
      if (typeof unsubscribe === 'function') unsubscribe();
      sessionReady = false;
      restoring = null;
      loadedOwners.clear();
      account = service;
      unsubscribe = account.subscribe(user => {
        if (sessionReady) changeOwner(user);
        else restoreSession();
      });
      restoreSession();
    }
  };
})();
