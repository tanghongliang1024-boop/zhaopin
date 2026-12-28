import {mountSyncConflicts} from '../modules/admissions/web/sync-conflict.ts';
import {reconcileChoices,importAdmissions} from '../modules/admissions/domain/reconcile-choices.ts';
(() => {
  'use strict';
  const guardedKeys = ['gaojiu:admissions-profile:1','gaojiu:admissions-plans:1'];
  const admissionsKeys = new Set(['gaojiu:admissions-profile:1','gaojiu:admissions-plans:1','gaojiu:admissions-favorites:1']);
  const fixedKeys = new Set([
    'xiangqi:bookmarks:1', 'xiangqi:checklist:1', 'xiangqi:eligibility:1', 'xiangqi:compare:1',
    'xiangqi:filters:1', 'gaojiu:stage-guide:1', 'gaojiu:assessment:1', 'gaojiu:papers:1',
    ...admissionsKeys, 'gaojiu:portal:1'
  ]);
  const scopedPrefix = 'gaojiu:account-choices:1:';
  const allowed = key => typeof key === 'string' && (fixedKeys.has(key) || key.startsWith('xiangqi:application:1:'));
  const accountPrefix = id => scopedPrefix + id + '/';
  const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const empty = () => ({revision:0, base:null, value:null, pending:false});
  let account, owner = null, generation = 0, sessionPhase = 'loading';
  let sessionReady = false, restoring, unsubscribe;
  const groupFor = key => admissionsKeys.has(key) ? 'admissions' : 'ordinary';
  const newChannel = group => ({group, running:null, pull:true, again:false, loaded:false, phase:'syncing', retryTimer:null, retryDelay:2000});
  let channels = {ordinary:newChannel('ordinary'), admissions:newChannel('admissions')};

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
      revision:row.revision, value:row.value, pending:false, conflict:row.conflict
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
  function setPhase(next, channel) {
    if (channel) channel.phase = next;
    else sessionPhase = next;
    document.dispatchEvent(new Event('gaojiu:choices-status'));
  }
  function conflict(key) {
    if (!owner || !guardedKeys.includes(key)) return null;
    const row = record(owner, key);
    return row.conflict ? {owner, key, revision:row.revision, remote:row.value, local:row.conflict.local} : null;
  }
  function resolveConflict(key, snapshot, choice) {
    const current = conflict(key);
    if (!current || !same(current, snapshot) || !['local','remote'].includes(choice)) {
      throw new Error('资料已更新，请重新核对。');
    }
    const value = choice==='local' ? current.local : current.remote;
    put(owner, key, {revision:current.revision, base:current.remote, value, pending:!same(value,current.remote)});
    announce([key]);
    document.dispatchEvent(new Event('gaojiu:choices-status'));
    if (choice==='local') run(channels.admissions);
  }
  function status(key) {
    if (!owner || !sessionReady) return {owner, phase:sessionPhase, loaded:sessionReady && !owner};
    const selected = key ? [channels[groupFor(key)]] : Object.values(channels);
    if (!key || guardedKeys.includes(key)) {
      try {
        if ((key ? [key] : guardedKeys).some(k=>conflict(k))) return {owner,phase:'conflict',loaded:selected.every(c=>c.loaded)};
      } catch { return {owner,phase:'error',loaded:false}; }
    }
    const phase = ['offline','error','syncing','synced'].find(p => selected.some(channel => channel.phase === p));
    return {owner, phase, loaded:selected.every(channel => channel.loaded)};
  }
  function describe() {
    return ({
      loading:'正在恢复登录状态…', conflict:'高考信息或志愿表有两个版本，请在高考志愿中核对。',
      guest:'访客选择保存在此浏览器，登录后可导入账号。', syncing:'正在同步个人记录…',
      synced:'个人记录已同步到账号。', offline:'当前离线，联网后会同步此设备上的更改。',
      error:'个人记录同步未完成，将自动重试。'
    })[status().phase];
  }
  function receive(id, rows) {
    const changed = [];
    for (const {choice_key:key, value:remote, revision} of rows) {
      if (!allowed(key)) continue;
      const old = record(id, key);
      if (revision <= old.revision) continue;
      let value = old.pending ? merge(key, old.base, old.value, remote) : remote;
      let conflict = old.conflict;
      if (guardedKeys.includes(key) && old.pending) {
        const result = reconcileChoices(key,old.base,old.value,remote,value,same);
        value = result.value;
        if (result.conflict) conflict = {local:old.value};
      }
      if (conflict && same(conflict.local,remote)) conflict = undefined;
      // Re-confirming the cached default is still an explicit choice, even when its
      // value did not change locally. Keep that intent through an offline conflict.
      if (key === 'gaojiu:portal:1' && old.pending && ['admissions','careers'].includes(old.identityIntent)) {
        value = {...(isObject(value) ? value : {}), identity:old.identityIntent};
      }
      put(id, key, {base:remote, revision, value, pending:!same(value, remote), identityIntent:old.identityIntent, conflict});
      if (!same(value, old.value) || old.conflict || conflict) changed.push(key);
    }
    if (changed.length) announce(changed);
  }
  async function synchronize(id, version, channel) {
    const active = () => generation === version && account.user()?.id === id;
    if (!active()) return;
    async function readRemote() {
      const rows = await account.readChoices(id, channel.group);
      if (active()) {
        receive(id, rows.filter(row => groupFor(row.choice_key) === channel.group));
        channel.loaded = true;
        document.dispatchEvent(new Event('gaojiu:choices-status'));
      }
    }
    setPhase('syncing', channel);
    do {
      channel.again = false;
      if (channel.pull || !channel.loaded) { channel.pull = false; await readRemote(); }
      if (!active()) return;
      for (const key of keysFor(id).filter(k => groupFor(k) === channel.group)) {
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
          channel.again = true;
          continue;
        }
        if (!active()) return;
        const latest = record(id, key);
        if (latest.revision < revision) {
          const pending = !same(latest.value, sent.value);
          put(id, key, {base:sent.value, revision, value:latest.value, pending, identityIntent:latest.identityIntent});
          if (pending) channel.again = true;
        }
      }
    } while (active() && (channel.again || channel.pull));
    if (active()) { channel.retryDelay = 2000; setPhase('synced', channel); }
  }
  function run(channel) {
    if (!owner) return Promise.resolve();
    if (channel.running) { channel.again = true; return channel.running; }
    clearTimeout(channel.retryTimer);
    if (!navigator.onLine) { setPhase('offline', channel); return Promise.resolve(); }
    const id = owner, version = generation;
    channel.running = Promise.resolve().then(() => synchronize(id, version, channel)).catch(() => {
      if (generation !== version) return;
      channel.pull = true;
      setPhase(navigator.onLine ? 'error' : 'offline', channel);
      channel.retryTimer = setTimeout(() => run(channel), channel.retryDelay);
      channel.retryDelay = Math.min(channel.retryDelay * 2, 60000);
    }).finally(() => { channel.running = null; });
    return channel.running;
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
  function refresh(key) {
    if (!sessionReady) return restoreSession().then(() => sessionReady ? refresh(key) : undefined);
    const selected = key ? [channels[groupFor(key)]] : Object.values(channels);
    return Promise.all(selected.map(channel => { channel.pull = true; return run(channel); }));
  }
  function changeOwner(user) {
    const next = user?.id || null;
    if (next === owner) return;
    generation++;
    owner = next;
    for (const channel of Object.values(channels)) clearTimeout(channel.retryTimer);
    channels = {ordinary:newChannel('ordinary'), admissions:newChannel('admissions')};
    setPhase(next ? 'syncing' : 'guest');
    announce(null, true);
    if (next) refresh();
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
    if (old.conflict) throw Object.assign(new Error('请先核对两个版本再保存。'),{code:'choice-conflict'});
    const explicitIdentity = key === 'gaojiu:portal:1' && confirmIdentity && ['admissions','careers'].includes(value?.identity);
    if (same(value, old.value) && !explicitIdentity) return;
    put(owner, key, {...old, value, pending:true, ...(explicitIdentity ? {identityIntent:value.identity} : {})});
    run(channels[groupFor(key)]);
  }
  function guestCount() {
    try { return keysFor(null).length; } catch { return 0; }
  }
  async function importGuest() {
    const version = generation;
    if (!owner) throw new Error('请先登录账号。');
    await refresh();
    if (generation !== version || status().phase !== 'synced') throw new Error('请在联网并同步账号后再导入。');
    const changed = [], notices = [];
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
      if (row.revision && row.value === null) {
        if (guardedKeys.includes(key)) notices.push((key===guardedKeys[0]?'高考信息':'志愿表')+'已在账号中清空，未导入。');
        continue;
      }
      let value;
      if (guardedKeys.includes(key)) {
        const imported = importAdmissions(key,row.value,guest,same);
        value=imported.value;
        if (imported.notice) notices.push(imported.notice);
      } else value = row.value === null ? guest : merge(key, null, row.value, guest);
      if (key === 'xiangqi:compare:1' && Array.isArray(row.value) && Array.isArray(guest)) {
        value = mergeList([], guest, row.value, true);
      }
      if (!same(value, row.value)) { write(key, value); changed.push(key); }
    }
    if (changed.length) announce(changed);
    await Promise.all(Object.values(channels).map(run));
    if (generation !== version) return '';
    if (status().phase !== 'synced') return describe();
    if (notices.length) return (changed.length?'已合并部分本机访客记录。':'')+notices.join('')+'访客原记录仍保存在本机。';
    return changed.length?'已合并本机访客记录。':'没有可合并的新记录。';
  }
  window.addEventListener('storage', event => {
    if (event.storageArea !== localStorage) return;
    if (!event.key) { announce(null); if (owner) refresh(); return; }
    if (!owner) { if (allowed(event.key)) announce([event.key]); return; }
    const prefix = accountPrefix(owner);
    if (!event.key.startsWith(prefix)) return;
    const key = event.key.slice(prefix.length);
    const before = JSON.parse(event.oldValue) || empty(), after = JSON.parse(event.newValue) || empty();
    if (!same(before.value, after.value) || !same(before.conflict, after.conflict) ||
        (after.conflict && before.revision !== after.revision)) {
      announce([key]);
      if(before.conflict || after.conflict)document.dispatchEvent(new Event('gaojiu:choices-status'));
    }
    if (after.pending) run(channels[groupFor(key)]);
  });
  window.addEventListener('online', () => refresh());
  window.addEventListener('offline', () => { if (owner) for (const channel of Object.values(channels)) setPhase('offline',channel); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && owner) refresh(); });
  window.GaojiuChoices = {
    getItem, setItem:(key, raw, options) => write(key, JSON.parse(raw), options?.confirmIdentity === true), removeItem:key => write(key, null),
    keys:() => keysFor(owner).filter(key => getItem(key) !== null), describe, guestCount, importGuest, refresh,
    status, conflict, resolveConflict,
    mountAdmissionsConflicts:(root,lookup)=>mountSyncConflicts(root,guardedKeys.map(key=>({
      profile:key==='gaojiu:admissions-profile:1',
      read:()=>conflict(key),resolve:(snapshot,choice)=>resolveConflict(key,snapshot,choice)
    })),lookup),
    connect(service) {
      if (account === service) return;
      if (typeof unsubscribe === 'function') unsubscribe();
      sessionReady = false;
      restoring = null;
      changeOwner(null);
      account = service;
      unsubscribe = account.subscribe(user => {
        if (sessionReady) changeOwner(user);
        else restoreSession();
      });
      restoreSession();
    }
  };
})();
