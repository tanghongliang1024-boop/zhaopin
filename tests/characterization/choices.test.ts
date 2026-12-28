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

describe('admissions: conflicting edits on separate clients using simulated revisions',()=>{
  const profile='gaojiu:admissions-profile:1',plans='gaojiu:admissions-plans:1';
  const base={province:'湖南',year:'2026',score:'600',rank:'18876',subjects:['物理','化学','生物'],batch:'本科批',examType:'普通类'};
  const local={...base,score:'601',rank:'18383'};
  const remote={...base,year:'2027',rank:''};
  const entry={id:'e1',schoolId:'whu',groupCode:'107',majorId:'',planId:'law',planMajor:'法学',order:0,note:'原始备注',sheetPosition:1};
  const drug={...entry,id:'e2',groupCode:'213',planId:'drug',planMajor:'药学(中外合作办学)',order:1,sheetPosition:2};
  const sheet=(entries:Record<string,unknown>,updatedAt='day1')=>({
    activeId:'a',plans:{a:{id:'a',year:'2026',province:'湖南',name:'核验表',createdAt:'day1',updatedAt,entries}}
  });
  const start=sheet({e1:entry});
  const a=sheet({e1:entry,e2:drug},'day2');
  const b=sheet({e1:entry,e3:{...drug,id:'e3'}},'day3');
  const current=(c:ReturnType<typeof setup>,key:string)=>JSON.parse(c.choices.getItem(key));
  async function reconnect(key:string,before:unknown,mine:unknown,theirs:unknown){
    const storage=new MemoryStorage();
    storage.setItem(storageKey('A',key),JSON.stringify({revision:1,base:before,value:mine,pending:true}));
    const c=setup(storage,[{choice_key:key,revision:2,value:theirs}]);
    c.choices.connect(c.service);
    await c.choices.refresh();
    return c;
  }
  for(const [key,edit] of [[profile,local],[plans,a]] as const){
    it.each([0,1])('requires review after clearing an empty '+key+' at revision %i',async revision=>{
      const storage=new MemoryStorage();
      storage.setItem(storageKey('A',key),JSON.stringify({revision,base:null,value:edit,pending:true}));
      const tombstone={choice_key:key,value:null,revision:revision+1};
      const c=setup(storage,[tombstone]);
      c.choices.connect(c.service);await c.choices.refresh();
      expect(c.rows.get(key)).toEqual(tombstone);
      expect(c.service.saveChoice).not.toHaveBeenCalled();
      expect(c.choices.conflict(key)).toMatchObject({local:edit,remote:null,revision:revision+1});
      expect(c.choices.getItem(key)).toBeNull();
      c.choices.resolveConflict(key,c.choices.conflict(key),'remote');
      await c.choices.refresh();
      expect(c.choices.conflict(key)).toBeNull();
      expect(c.service.saveChoice).not.toHaveBeenCalled();
    });
    it('accepts a new '+key+' made after seeing a cleared revision',async()=>{
      const c=setup(new MemoryStorage(),[{choice_key:key,value:null,revision:2}]);
      c.choices.connect(c.service);await c.choices.refresh();
      c.choices.setItem(key,JSON.stringify(edit));await c.choices.refresh();
      expect(c.choices.conflict(key)).toBeNull();
      expect(c.service.saveChoice).toHaveBeenCalledWith(key,edit,2,'A');
      expect(c.rows.get(key)?.value).toEqual(edit);
    });
  }
  it('never splices rank and year; persists the local alternative without writing it back until a decision',async()=>{
    const c=await reconnect(profile,base,local,remote);
    expect(current(c,profile)).toEqual(remote);
    expect(c.rows.get(profile)?.value).toEqual(remote);
    expect(c.service.saveChoice).not.toHaveBeenCalled();
    expect(c.choices.status(profile).phase).toBe('conflict');
    expect(c.choices.describe()).toContain('核对');
    expect(c.choices.status('gaojiu:portal:1').phase).toBe('synced');
    const restarted=setup(c.storage,[{choice_key:profile,revision:2,value:remote}]);
    restarted.choices.connect(restarted.service);await restarted.choices.refresh();
    const saved=restarted.choices.conflict(profile);
    expect(saved).toMatchObject({local,remote,revision:2});
    expect(()=>restarted.choices.setItem(profile,JSON.stringify(local))).toThrow(/核对/);
    expect(()=>restarted.choices.removeItem(profile)).toThrow(/核对/);
    restarted.choices.resolveConflict(profile,saved,'local');
    await restarted.choices.refresh();
    expect(restarted.service.saveChoice).toHaveBeenCalledWith(profile,local,2,'A');
    expect(restarted.rows.get(profile)?.value).toEqual(local);
    expect(restarted.choices.conflict(profile)).toBeNull();
    expect(restarted.choices.status(profile).phase).toBe('synced');
  });
  it('remote choice never rewrites a newer revision; switching owner never exposes or resolves a previous conflict',async()=>{
    const c=await reconnect(profile,base,local,remote);
    const v=c.choices.conflict(profile);
    const newer={...remote,year:'2029'};
    c.rows.set(profile,{choice_key:profile,revision:3,value:newer});await c.choices.refresh();
    expect(()=>c.choices.resolveConflict(profile,v,'local')).toThrow(/更新/);
    const latest=c.choices.conflict(profile);
    expect(latest).toMatchObject({revision:3,local,remote:newer});
    c.service.readChoices.mockImplementation(async owner=>owner==='A'?[...c.rows.values()]:[]);
    c.switchOwner('B');await c.choices.refresh();
    expect(c.choices.conflict(profile)).toBeNull();
    expect(()=>c.choices.resolveConflict(profile,latest,'local')).toThrow(/更新/);
    expect(c.choices.getItem(profile)).toBeNull();
    c.switchOwner('A');await c.choices.refresh();
    expect(()=>c.choices.resolveConflict(profile,latest,'invalid')).toThrow();
    expect(()=>c.choices.resolveConflict(profile,{...latest,local:base},'remote')).toThrow(/更新/);
    c.choices.resolveConflict(profile,c.choices.conflict(profile),'remote');
    expect(current(c,profile)).toEqual(newer);
    expect(c.choices.conflict(profile)).toBeNull();
    expect(c.service.saveChoice).not.toHaveBeenCalled();
  });
  it('uses the revision-conflict retry path and never sends a hybrid grade',async()=>{
    const c=setup(new MemoryStorage(),[{choice_key:profile,revision:1,value:base}]);
    c.choices.connect(c.service);await c.choices.refresh();
    const attempted=deferred<void>();
    c.service.saveChoice.mockImplementationOnce(async()=>{
      c.rows.set(profile,{choice_key:profile,revision:2,value:remote});
      attempted.resolve();throw Object.assign(new Error('conflict'),{code:'conflict'});
    });
    c.choices.setItem(profile,JSON.stringify(local));await attempted.promise;
    await c.choices.refresh(profile);
    expect(c.service.saveChoice.mock.calls).toEqual([[profile,local,1,'A']]);
    expect(c.choices.conflict(profile)).toMatchObject({local,remote});
    expect(current(c,profile)).toEqual(remote);
  });
  it('collapses equivalent concurrent additions by school/group/plan, even if the generated row IDs differ',async()=>{
    const c=await reconnect(plans,start,a,b);
    const now=current(c,plans);
    expect(Object.values(now.plans.a.entries).filter(Boolean)).toEqual([entry,{...drug,id:'e3'}]);
    expect(c.rows.get(plans)?.value).toEqual(now);
    expect(c.choices.status(plans).phase).toBe('synced');
    expect(c.choices.conflict(plans)).toBeNull();
  });
  it.each([['day2','day3'],['day4','day3']])('keeps server time and revision for equivalent additions at %s vs %s',async (early,late)=>{
    const saved=sheet(b.plans.a.entries,late);
    const c=await reconnect(plans,start,sheet(a.plans.a.entries,early),saved);
    expect(current(c,plans)).toEqual(saved);
    expect(c.service.saveChoice).not.toHaveBeenCalled();
    expect(c.rows.get(plans)).toEqual({choice_key:plans,revision:2,value:saved});
  });
  it('does not discard a genuine local change made alongside a duplicate',async()=>{
    const mine=sheet({...a.plans.a.entries,e1:{...entry,note:'本机真实修改'}},'2026-12-28T08:00:00.000Z');
    const saved=sheet(b.plans.a.entries,'2026-12-28T08:56:00.000Z');
    const c=await reconnect(plans,start,mine,saved);
    const expected=sheet({...saved.plans.a.entries,e1:{...entry,note:'本机真实修改'}},'2026-12-28T08:56:00.000Z');
    expect(current(c,plans)).toEqual(expected);
    expect(c.service.saveChoice).toHaveBeenCalledWith(plans,expected,2,'A');
  });
  it('keeps disjoint notes and additions, including a same-name direction in a separate group',async()=>{
    const note={...entry,note:'另一台已核对'};
    const direction={...drug,id:'e4',planId:'different',groupCode:'214',order:2,sheetPosition:3};
    const c=await reconnect(plans,start,a,sheet({e1:note,e4:direction},'day3'));
    const now=current(c,plans);
    expect(now.plans.a.entries).toEqual({e1:note,e2:drug,e4:direction});
    expect(c.rows.get(plans)?.value).toEqual(now);
    expect(c.service.saveChoice).toHaveBeenCalledWith(plans,now,2,'A');
    expect(c.choices.status(plans).phase).toBe('synced');
  });
  it.each([
    ['divergent notes',sheet({e1:{...entry,note:'a'}}),sheet({e1:{...entry,note:'b'}})],
    ['delete vs edit',sheet({e1:null}),sheet({e1:{...entry,note:'changed'}})],
    ['same addition, different note',a,sheet({e1:entry,e3:{...drug,id:'e3',note:'new'}})],
    ['different groups claiming same slot',a,sheet({e1:entry,e3:{...drug,id:'e3',groupCode:'214',planId:'alt'}})],
    ['other batch',a,{...b,plans:{a:{...b.plans.a,batch:'专科批'}}}],
    ['same ID, other year',a,{...b,plans:{a:{...b.plans.a,year:'2029'}}}],
    ['different creation',a,{...b,plans:{a:{...b.plans.a,createdAt:'replaced'}}}],
  ] as const)('does not silently resolve %s',async(_,mine,theirs)=>{
    const c=await reconnect(plans,start,mine,theirs);
    expect(c.service.saveChoice).not.toHaveBeenCalled();
    expect(c.choices.conflict(plans)).toMatchObject({local:mine,remote:theirs});
    expect(current(c,plans)).toEqual(theirs);
  });
  it.each([
    ['moving a manual row to two different groups',sheet({e1:{...entry,groupCode:'108'}}),sheet({e1:{...entry,groupCode:'109'}})],
    ['deleting a row moved in the other copy',sheet({e1:null}),sheet({e1:{...entry,groupCode:'109'}})],
  ] as const)('does not silently merge %s',async(_,mine,theirs)=>{
    const asManual=(book:ReturnType<typeof sheet>)=>{
      const data=book.plans.a.entries.e1 as typeof entry|null;
      return sheet({e1:data&&{...data,planId:'',planMajor:'',majorId:'law'}});
    };
    const left=asManual(mine),right=asManual(theirs);
    const c=await reconnect(plans,asManual(start),left,right);
    expect(c.service.saveChoice).not.toHaveBeenCalled();
    expect(c.choices.conflict(plans)).toMatchObject({local:left,remote:right});
    expect(current(c,plans)).toEqual(right);
  });
  it.each([false,true])('guards the first implicit slot even when the other assignment is explicit (%s)',async(explicit)=>{
    const {sheetPosition:_one,...first}=entry;
    const {sheetPosition:_two,...next}=drug;
    const before=sheet({});
    const mine=sheet({e1:first}),theirs=sheet({e2:{...next,order:0,...(explicit?{sheetPosition:1}:{})}});
    const c=await reconnect(plans,before,mine,theirs);
    expect(c.service.saveChoice).not.toHaveBeenCalled();
    expect(c.choices.conflict(plans)).toMatchObject({local:mine,remote:theirs});
  });
  it('retains main and reserve entries even at the same displayed slot number',async()=>{
    const {sheetPosition:_,...first}=entry;
    const c=await reconnect(plans,sheet({}),sheet({e1:first}),sheet({e2:{...drug,order:0,sheetPosition:1,reserve:true}}));
    expect(c.choices.conflict(plans)).toBeNull();
    expect(current(c,plans).plans.a.entries).toEqual({e1:first,e2:{...drug,order:0,sheetPosition:1,reserve:true}});
  });
  it('never overwrites a simultaneous switch to a different active plan',async()=>{
    const version=(activeId:string)=>({activeId,plans:{...start.plans,b:{...start.plans.a,id:'b'},c:{...start.plans.a,id:'c'}}});
    const c=await reconnect(plans,version('a'),version('b'),version('c'));
    expect(c.service.saveChoice).not.toHaveBeenCalled();
    expect(c.choices.conflict(plans)).toMatchObject({local:version('b'),remote:version('c')});
  });
  it('does not create an oversized sheet from two valid legacy copies',async()=>{
    const row=(n:number)=>({id:'e'+n,schoolId:'s'+n,majorId:'law',groupCode:'',order:n,note:''});
    const before=Object.fromEntries(Array.from({length:199},(_,i)=>['e'+i,row(i)]));
    const paper=(rows:Record<string,unknown>)=>({activeId:'a',plans:{a:{...start.plans.a,province:'江西',entries:rows}}});
    const mine=paper({...before,e199:row(199)}),theirs=paper({...before,e200:row(200)});
    const c=await reconnect(plans,paper(before),mine,theirs);
    expect(c.service.saveChoice).not.toHaveBeenCalled();
    expect(c.choices.conflict(plans)).toMatchObject({local:mine,remote:theirs});
  });
  it.each([0,29,30])('reports the actual import into an account with %i sheets',async n=>{
    const storage=new MemoryStorage();
    const guest={activeId:'b',plans:{b:{...start.plans.a,id:'b'}}};
    const sheets=Object.fromEntries(Array.from({length:n},(_,i)=>['a'+i,{...start.plans.a,id:'a'+i}]));
    const account={activeId:'a0',plans:sheets};
    storage.setItem(plans,JSON.stringify(guest));
    const c=setup(storage,n?[{choice_key:plans,revision:3,value:account}]:[]);
    c.choices.connect(c.service);await c.choices.refresh();
    const result=await c.choices.importGuest();
    if(n===30){
      expect(result).toMatch(/未导入.*志愿表.*30/);
      expect(result).not.toContain('已合并');
      expect(c.service.saveChoice).not.toHaveBeenCalled();
      expect(current(c,plans)).toEqual(account);
    }else{
      expect(result).toBe('已合并本机访客记录。');
      expect(c.service.saveChoice).toHaveBeenCalledTimes(1);
      expect(current(c,plans)).toEqual(n?{...account,plans:{...sheets,...guest.plans}}:guest);
      expect(await c.choices.importGuest()).toMatch(/没有可合并的新记录/);
      expect(c.service.saveChoice).toHaveBeenCalledTimes(1);
    }
    expect(JSON.parse(storage.getItem(plans)!)).toEqual(guest);
  });
  it('does not import a guest collection beyond the limit into a new account',async()=>{
    const storage=new MemoryStorage();
    const oversized=Object.fromEntries(Array.from({length:31},(_,i)=>['a'+i,{...start.plans.a,id:'a'+i}]));
    storage.setItem(plans,JSON.stringify({plans:oversized,activeId:'a0'}));
    const c=setup(storage,[]);
    c.choices.connect(c.service);await c.choices.refresh();
    expect(await c.choices.importGuest()).toMatch(/未导入.*志愿表.*30/);
    expect(c.service.saveChoice).not.toHaveBeenCalled();
    expect(current(c,plans)).toBeNull();
  });
  it('accepts non-overlapping guest sheets without reactivating a deleted plan or replacing the active plan',async()=>{
    const storage=new MemoryStorage();
    const guest={activeId:'b',plans:{a:{...start.plans.a,name:'同ID'},b:{...start.plans.a,id:'b'},d:{...start.plans.a,id:'d'}}};
    const account={activeId:'a',plans:{...start.plans,d:null}};
    storage.setItem(plans,JSON.stringify(guest));
    const c=setup(storage,[{choice_key:plans,revision:3,value:account}]);
    c.choices.connect(c.service);await c.choices.refresh();
    const notice=await c.choices.importGuest();await c.choices.refresh();
    expect(notice).toMatch(/已合并部分.*2 张志愿表.*未导入/);
    expect(JSON.parse(storage.getItem(plans)!)).toEqual(guest);
    const expected={activeId:'a',plans:{...account.plans,b:guest.plans.b}};
    expect(current(c,plans)).toEqual(expected);
    expect(c.rows.get(plans)?.value).toEqual(expected);
  });
  it('preserves the whole account profile on guest import and does not revive deleted data',async()=>{
    const storage=new MemoryStorage();
    storage.setItem(profile,JSON.stringify({...local,rank:'18383',onlyGuest:true}));
    storage.setItem(plans,JSON.stringify(a));
    const c=setup(storage,[{choice_key:profile,revision:3,value:remote},{choice_key:plans,revision:2,value:b}]);
    c.choices.connect(c.service);await c.choices.refresh();
    const notice=await c.choices.importGuest();
    expect(notice).not.toContain('已合并');
    expect(notice).toMatch(/高考信息.*1 张志愿表.*未导入/);
    expect(current(c,profile)).toEqual(remote);
    expect(current(c,plans)).toEqual(b);
    expect(JSON.parse(storage.getItem(profile)!)).toMatchObject({onlyGuest:true});
    expect(c.service.saveChoice).not.toHaveBeenCalled();
  });
});
