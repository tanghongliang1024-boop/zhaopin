import {test,expect} from '@playwright/test';
import {createGrowthV2Repository} from '../../src/modules/learning/adapters/v2-repository';
import type {GrowthWorkspaceV2} from '../../src/contracts/growth-v2';

const empty=():GrowthWorkspaceV2=>({apiVersion:2,schemaVersion:2,revision:0,deleted:false,needsUpgrade:false,profile:null,assessment:null,activePlanId:null,plans:[],tasks:[],evidence:[],feedback:[],catalog:null,availableCatalogs:[],legacyProfile:null});
test('V2 repository maps the four public RPCs and preserves explicit consent and command identity',async()=>{
  const calls:{name:string;args:Record<string,unknown>}[]=[];
  const repo=createGrowthV2Repository({user:()=>({id:'a'}),growthV2Rpc:async(name,args)=>{calls.push({name,args});if(name==='mutate_growth_v2')return {workspace:empty(),commandId:'command-1',appliedRevision:1,replayed:false};if(name==='list_growth_history_v2')return {anchorRevision:1,items:[],nextBeforeRevision:null};if(name==='get_growth_snapshot_v2')return {revision:1,schemaVersion:2,savedAt:'2026-12-02T00:00:00Z',eventType:'upgrade',snapshot:{}};return empty();}});
  await repo.read();await repo.mutate({command:{type:'delete'},expectedRevision:1,commandId:'command-1',privacyConsent:false});await repo.listHistory({anchorRevision:null,beforeRevision:null,limit:20});await repo.getSnapshot(1);
  expect(calls).toEqual([{name:'read_growth_v2',args:{}},{name:'mutate_growth_v2',args:{p_command:{type:'delete'},p_expected_revision:1,p_command_id:'command-1',p_privacy_consent:false}},{name:'list_growth_history_v2',args:{p_anchor_revision:null,p_before_revision:null,p_limit:20}},{name:'get_growth_snapshot_v2',args:{p_revision:1}}]);
});
test('V2 repository rejects anonymous and late switched-owner responses instead of returning data',async()=>{
  let owner:string|null=null,resolve!: (value:unknown)=>void;
  const repo=createGrowthV2Repository({user:()=>owner?{id:owner}:null,growthV2Rpc:()=>new Promise(done=>resolve=done)});
  await expect(repo.read()).rejects.toMatchObject({code:'session'});
  owner='a';const reading=repo.read();owner='b';resolve(empty());await expect(reading).rejects.toMatchObject({code:'session'});
});
test('V2 repository rejects malformed successful responses rather than treating them as an empty profile',async()=>{
  const repo=createGrowthV2Repository({user:()=>({id:'a'}),growthV2Rpc:async()=>({})});
  await expect(repo.read()).rejects.toMatchObject({code:'network'});
});
