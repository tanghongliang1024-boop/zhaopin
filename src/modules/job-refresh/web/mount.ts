import { checkFeed, manifestUrl, readCached } from '../application/shared-job-snapshot';
import { fetchJson, fingerprint } from '../adapters/public-job-feed';
import { parseSnapshot, prepareSnapshot, type Catalogue, type Snapshot } from '../domain/snapshot-contract';

export interface BoardHost extends Window {
  POSITIONS: Catalogue['roles'];
  RECRUITMENT: Catalogue['notices'];
  JOB_UPDATES_VERSION?: string;
  JOB_VERSION_URL?: string;
  JOB_UPDATES_READY?: Promise<void>;
  checkJobUpdates?: ()=>Promise<void>;
}

export function mount(host:BoardHost, document:Document, embedded:unknown) {
  const seed = parseSnapshot(embedded);
  const base = {roles:host.POSITIONS,notices:host.RECRUITMENT};
  const digest = fingerprint(base,host.crypto?.subtle).catch(()=>null);
  const cacheKey = 'xiangqi:verified-job-updates:' + seed.version;
  const target = new URL(host.location.href).searchParams.get('dataVersion');
  const dirtyForms = new WeakSet<HTMLFormElement>();
  let checking=false, disposed=false, navigating=false;
  let pending: {baseFingerprint:string;snapshot:Snapshot} | null = null;

  function display(snapshot:Snapshot) {
    const {roles,notices} = prepareSnapshot(snapshot,base);
    host.POSITIONS=roles;
    host.RECRUITMENT=notices;
    host.JOB_UPDATES_VERSION=snapshot.version;
  }
  display(seed);
  host.JOB_VERSION_URL=manifestUrl;
  host.JOB_UPDATES_READY = digest.then(hash=>{
    if (!hash || disposed) return;
    const carried = host.history.state?.jobUpdate;
    const readStored = ()=>JSON.parse(host.localStorage.getItem(cacheKey) || 'null') as unknown;
    const readCarried = ()=>{
      if (carried?.seed !== seed.version || carried.snapshot?.version !== target) return null;
      return carried.baseFingerprint ? carried : carried.snapshot;
    };
    for (const read of [readCarried,readStored]) {
      try {
        const candidate = readCached(read(),hash,seed.version);
        if (candidate) {display(candidate);break;}
      } catch { /* A damaged or unavailable browser cache can be rebuilt from the feed. */ }
    }
  });

  function switchVersion() {
    if (!pending || disposed || navigating || document.hidden || document.querySelector('#detail[open] .tracker-form') ||
        Array.from(document.forms).some(form=>dirtyForms.has(form))) return;
    const url = new URL(host.location.href);
    url.searchParams.set('dataVersion',pending.snapshot.version);
    navigating=true;
    try {
      host.localStorage.setItem(cacheKey,JSON.stringify(pending));
      host.location.replace(url.href);
    } catch {
      try {
        host.history.replaceState({...host.history.state,jobUpdate:{seed:seed.version,...pending}},'',url);
        host.location.reload();
      } catch { navigating=false; }
    }
  }
  const check = async ()=>{
    if (disposed || checking || document.hidden || !/^https?:$/.test(host.location.protocol)) return;
    checking=true;
    try {
      await host.JOB_UPDATES_READY;
      const hash = await digest;
      if (!hash || disposed) return;
      if (!pending) {
        const snapshot = await checkFeed(url=>fetchJson(url,host.fetch.bind(host)),hash,host.JOB_UPDATES_VERSION!,base);
        if (!snapshot || disposed) return;
        pending = {baseFingerprint:hash,snapshot};
      }
      switchVersion();
    } catch { /* Keep the displayed snapshot. A later visibility or interval check can retry. */ }
    finally { checking=false; }
  };
  host.checkJobUpdates=check;
  const onInput = (e:Event)=>{
    const form = (e.target as HTMLInputElement | null)?.form;
    if (form) dirtyForms.add(form);
  };
  const onEnd = (e:Event)=>{
    if (e.target) dirtyForms.delete(e.target as HTMLFormElement);
    if (pending) setTimeout(switchVersion,0);
  };
  document.addEventListener('input',onInput);
  for (const event of ['submit','reset','close']) document.addEventListener(event,onEnd,true);
  return ()=>{
    disposed=true;
    document.removeEventListener('input',onInput);
    for (const event of ['submit','reset','close']) document.removeEventListener(event,onEnd,true);
    if (host.checkJobUpdates===check) delete host.checkJobUpdates;
  };
}
