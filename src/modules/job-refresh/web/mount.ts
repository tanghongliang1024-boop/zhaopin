import { checkFeed, manifestUrl, readCached, type CachedRevision } from '../application/shared-job-snapshot';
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
  let active:CachedRevision = {snapshot:seed,generatedAt:null};
  let pending:CachedRevision|null = null;
  let baseHash:string|null=null;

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
    baseHash=hash;
    const carried = host.history.state?.jobUpdate;
    const readStored = ()=>JSON.parse(host.localStorage.getItem(cacheKey) || 'null') as unknown;
    const readCarried = ()=>{
      if (carried?.seed !== seed.version || (!carried.generatedAt && carried.snapshot?.version !== target)) return null;
      return carried.baseFingerprint ? carried : carried.snapshot;
    };
    const candidates:CachedRevision[]=[];
    for (const read of [readCarried,readStored]) {
      try {
        const candidate = readCached(read(),hash,seed.version);
        if (candidate) candidates.push(candidate);
      } catch { /* A damaged or unavailable browser cache can be rebuilt from the feed. */ }
    }
    candidates.sort((a,b)=>{
      if (!a.generatedAt) return b.generatedAt ? 1 : 0;
      if (!b.generatedAt) return -1;
      return Date.parse(b.generatedAt)-Date.parse(a.generatedAt);
    });
    for (const candidate of candidates) {
      try {display(candidate.snapshot);active=candidate;break;} catch { /* Try the remaining cache or keep the seed. */ }
    }
  });

  function newerStored(revision:CachedRevision):CachedRevision {
    try {
      const stored=readCached(JSON.parse(host.localStorage.getItem(cacheKey) || 'null'),baseHash!,seed.version);
      if (stored?.generatedAt && (!revision.generatedAt || Date.parse(stored.generatedAt)>Date.parse(revision.generatedAt) ||
          (Date.parse(stored.generatedAt)===Date.parse(revision.generatedAt) && stored.snapshot.version!==revision.snapshot.version))) {
        prepareSnapshot(stored.snapshot,base);
        return stored;
      }
    } catch { /* An unreadable cache cannot supersede this session's validated pointer. */ }
    return revision;
  }
  function retain(revision:CachedRevision, url?:URL) {
    const entry={baseFingerprint:baseHash,...revision};
    try {host.localStorage.setItem(cacheKey,JSON.stringify(entry));return true;} catch {
      try {
        host.history.replaceState({...host.history.state,jobUpdate:{seed:seed.version,...entry}},'',url?.href ?? host.location.href);
        return true;
      } catch {return false;}
    }
  }
  function switchVersion() {
    if (!pending || disposed || navigating || document.hidden || document.querySelector('#detail[open] .tracker-form') ||
        Array.from(document.forms).some(form=>dirtyForms.has(form))) return;
    pending=newerStored(pending);
    if (pending.snapshot.version === active.snapshot.version) {active=pending;pending=null;return;}
    const url = new URL(host.location.href);
    url.searchParams.set('dataVersion',pending.snapshot.version);
    if (!retain(pending,url)) return;
    navigating=true;
    try {
      if (host.location.href===url.href) host.location.reload(); else host.location.replace(url.href);
    } catch {navigating=false;}
  }
  const check = async ()=>{
    if (disposed || checking || document.hidden || !/^https?:$/.test(host.location.protocol)) return;
    checking=true;
    try {
      await host.JOB_UPDATES_READY;
      const hash = await digest;
      if (!hash || disposed) return;
      const current=pending ?? active;
      const accepted=await checkFeed(url=>fetchJson(url,host.fetch.bind(host)),hash,current,seed.version,base);
      if (disposed) return;
      if (accepted) {
        const candidate=newerStored({snapshot:accepted.snapshot ?? current.snapshot,generatedAt:accepted.generatedAt});
        if (candidate.snapshot.version === active.snapshot.version) {
          active=candidate;pending=null;retain(candidate);
        } else pending=candidate;
      }
    } catch { /* Keep the displayed snapshot. A later visibility or interval check can retry. */ }
    finally { checking=false;switchVersion(); }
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
