import { describe, expect, it, vi } from 'vitest';
import { deferred, loadLegacy, MemoryStorage } from './legacy-harness';

type Row = {choice_key: string; value: unknown; revision: number};
const storageKey = (owner: string, key: string) => `gaojiu:account-choices:1:${owner}/${key}`;

function setup(storage = new MemoryStorage(), initialRows: Row[] = []) {
  const listeners = new Set<(user: {id: string}) => void>();
  let user = {id: 'A'};
  const rows = new Map(initialRows.map(row => [row.choice_key, {...row}]));
  const service = {
    ready: async () => {}, user: () => user,
    subscribe: (fn: (user: {id: string}) => void) => { listeners.add(fn); return () => listeners.delete(fn); },
    readChoices: vi.fn(async (_owner: string, _group: string): Promise<Row[]> => [...rows.values()]),
    saveChoice: vi.fn(async (key: string, value: unknown, revision: number, _owner: string) => {
      if ((rows.get(key)?.revision ?? 0) !== revision) throw Object.assign(new Error('conflict'), {code: 'conflict'});
      rows.set(key, {choice_key: key, value, revision: revision + 1});
      return revision + 1;
    }),
  };
  const choices = loadLegacy('choices.js', {localStorage: storage, navigator: {onLine: true}}).GaojiuChoices;
  return {choices, service, storage, rows, switchOwner(id: string) { user = {id}; for (const listener of listeners) listener(user); }};
}

describe('legacy choices: observable synchronization behavior with fake transport', () => {
  it('saves the account preference while an admissions read is still waiting, and drops its late response after switching accounts',async()=>{
    const portal='gaojiu:portal:1',draft='gaojiu:admissions-plans:1';
    const archive=deferred<Row[]>(),requested=deferred<void>();
    const {choices,service,storage,switchOwner}=setup();
    service.readChoices.mockImplementation(async(id,group)=>{
      if(id==='A'&&group==='admissions'){requested.resolve();return archive.promise;}
      return id==='A'?[]:[{choice_key:portal,value:{identity:'admissions'},revision:3}];
    });
    choices.connect(service);
    const initial=choices.refresh();
    await requested.promise;
    await choices.refresh(portal);
    expect(choices.status(portal)).toMatchObject({owner:'A',phase:'synced',loaded:true});
    expect(choices.status(draft).loaded).toBe(false);
    choices.setItem(portal,JSON.stringify({identity:'careers'}),{confirmIdentity:true});
    await choices.refresh(portal);
    expect(service.saveChoice).toHaveBeenCalledWith(portal,{identity:'careers'},0,'A');
    switchOwner('B');
    await choices.refresh();
    archive.resolve([{choice_key:draft,value:['A private'],revision:1}]);
    await initial;
    expect(JSON.parse(choices.getItem(portal))).toEqual({identity:'admissions'});
    expect(choices.getItem(draft)).toBeNull();
    expect(storage.getItem(storageKey('A',draft))).toBeNull();
  });
  it('merges offline additions/removals without reviving a removed bookmark', async () => {
    const key = 'xiangqi:bookmarks:1', storage = new MemoryStorage();
    storage.setItem(storageKey('A', key), JSON.stringify({revision: 1, base: ['remove', 'keep'], value: ['keep', 'local'], pending: true}));
    const {choices, service, rows} = setup(storage, [{choice_key: key, value: ['remove', 'keep', 'remote'], revision: 2}]);
    choices.connect(service);
    await choices.refresh();
    expect(JSON.parse(choices.getItem(key))).toEqual(['keep', 'remote', 'local']);
    expect(rows.get(key)?.value).toEqual(['keep', 'remote', 'local']);
    expect(service.saveChoice).toHaveBeenCalledWith(key, ['keep', 'remote', 'local'], 2, 'A');
  });

  it('keeps a local deletion when a remote version has changed', async () => {
    const key = 'xiangqi:application:1:synthetic-job', storage = new MemoryStorage();
    storage.setItem(storageKey('A', key), JSON.stringify({revision: 1, base: {stage: '准备中'}, value: null, pending: true}));
    const {choices, service, rows} = setup(storage, [{choice_key: key, value: {stage: '已投递'}, revision: 2}]);
    choices.connect(service);
    await choices.refresh();
    expect(choices.getItem(key)).toBeNull();
    expect(rows.get(key)).toEqual({choice_key: key, value: null, revision: 3});
  });

  it('does not let guest import overwrite the explicit account default entrance or a saved deletion', async () => {
    const storage = new MemoryStorage();
    storage.setItem('gaojiu:portal:1', JSON.stringify({identity: 'admissions'}));
    storage.setItem('xiangqi:bookmarks:1', JSON.stringify(['guest-job']));
    const {choices, service} = setup(storage, [
      {choice_key: 'gaojiu:portal:1', value: {identity: 'careers'}, revision: 1},
      {choice_key: 'xiangqi:bookmarks:1', value: null, revision: 1},
    ]);
    choices.connect(service);
    await choices.refresh();
    await choices.importGuest();
    expect(JSON.parse(choices.getItem('gaojiu:portal:1'))).toEqual({identity: 'careers'});
    expect(choices.getItem('xiangqi:bookmarks:1')).toBeNull();
    expect(service.saveChoice).not.toHaveBeenCalled();
  });

  it('discards an A response that arrives after switching to B', async () => {
    const key = 'xiangqi:bookmarks:1', responseA = deferred<Row[]>(), startedA = deferred<void>();
    const {choices, service, switchOwner, storage} = setup();
    service.readChoices.mockImplementation(async owner => {
      if (owner === 'A') { startedA.resolve(); return responseA.promise; }
      return [{choice_key: key, value: ['B-job'], revision: 1}];
    });
    choices.connect(service);
    const initial = choices.refresh();
    await startedA.promise;
    switchOwner('B');
    await choices.refresh();
    expect(JSON.parse(choices.getItem(key))).toEqual(['B-job']);
    responseA.resolve([{choice_key: key, value: ['A-private-job'], revision: 1}]);
    await initial;
    expect(choices.status().owner).toBe('B');
    expect(JSON.parse(choices.getItem(key))).toEqual(['B-job']);
    expect(storage.getItem(storageKey('B', key))).not.toContain('A-private-job');
    expect(service.saveChoice).not.toHaveBeenCalled();
  });
});
