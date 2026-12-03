import {describe, expect, it, vi} from 'vitest';
import {listLegacy} from '../../src/modules/graduation-history';
import {readGrowthChoice, confirmGrowthTask} from '../../src/modules/graduation-history/growth';

describe('old applications join only on explicit position and batch aliases', () => {
  const role = {bookmarkKey:'old-A', title:'检修', company:'甲', batch:'2027', isPosition:true};
  const tracker = {missing: () => [role], get: () => ({stage:'面试'})};
  it('keeps ambiguous and orphaned progress, with its original stage', () => {
    const candidates = [{id:'p1',batch:'2027',legacyKeys:['old-A']},{id:'p2',batch:'2027',legacyKeys:['old-A']}];
    expect(listLegacy(tracker,candidates)).toEqual([{key:'old-A',title:'检修',company:'甲',stage:'面试',
      candidates:[{jobId:'p1',batch:'2027'},{jobId:'p2',batch:'2027'}]}]);
    expect(listLegacy(tracker,[{id:'p3',batch:'2028',legacyKeys:['old-A']}])[0]?.candidates).toEqual([]);
  });
});

const career = 'software-development';
const snapshotWorkspace = {profile:{education:'college',major:'软件技术',goals:[{careerId:career}],expectedGraduationDate:'2027-06-01'},
  evidence:[{title:'独立编写的排序作业',links:[{careerId:career}]},{title:'其他目标材料',links:[{careerId:'software-testing'}]}],
  assessment:{suggestions:[]}};
const account = () => ({
  user: () => ({id:'owner'}), graduateRpc:vi.fn(),
  growthV2Rpc:vi.fn(async (name:string,_args:Record<string,unknown>):Promise<unknown>=>{
    if (name==='get_growth_snapshot_v2') return {revision:4,schemaVersion:2,savedAt:'2026-11-10',eventType:'profile.save',snapshot:{workspace:snapshotWorkspace}};
    if (name==='read_growth_v2') return {apiVersion:2,schemaVersion:2,revision:5,deleted:false,needsUpgrade:false,legacyProfile:null,
      ...snapshotWorkspace,catalog:null,activePlanId:'later-plan',plans:[],tasks:[],feedback:[],availableCatalogs:[]};
    throw new Error('unexpected command');
  }),
});

it('uses only the selected target and snapshot, preserves self-report provenance and leaves certificates unknown', async () => {
  const selected=await readGrowthChoice(account(),4,career);
  expect(selected.evidence).toEqual(['独立编写的排序作业']);
  expect(selected.facts.major).toMatchObject({value:'软件技术',source:'self'});
  expect(selected.facts.certificate).toBeUndefined();
  await expect(readGrowthChoice(account(),4,'software-testing')).rejects.toThrow();
  await expect(readGrowthChoice(account(),3,career)).rejects.toThrow();
});

it('will not add a task to a plan changed since the selected revision',async()=>{
  const api=account();
  await expect(confirmGrowthTask(api,4,career,'dev-project','abc')).rejects.toThrow();
  expect(api.growthV2Rpc.mock.calls.map(c=>c[0])).not.toContain('mutate_growth_v2');
});
