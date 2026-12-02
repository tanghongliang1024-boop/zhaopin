import {expect,test,vi} from 'vitest';
import {createAccountRepository} from '../../src/modules/learning/adapters/account-repository';
import {createGrowthService} from '../../src/modules/learning/application/service';
import {CATALOG} from '../../src/modules/careers/domain/catalog';
const empty={revision:0,deleted:true,current:null,history:[]};
test('FR-017 账号变更后丢弃在途云端读取，匿名不发请求',async()=>{
  let owner:string|null='a';let done!:(v:unknown)=>void;
  const read=vi.fn(()=>new Promise(resolve=>{done=resolve;}));
  const repo=createAccountRepository({user:()=>owner?{id:owner}:null,readGrowth:read,saveGrowth:read,deleteGrowth:read});
  const request=repo.read();owner='b';done(empty);await expect(request).rejects.toMatchObject({code:'session'});
  owner=null;await expect(repo.read()).rejects.toMatchObject({code:'session'});expect(read).toHaveBeenCalledTimes(1);
});
test('FR-005 malformed cloud response never looks saved',async()=>{
  const bad=async()=>({revision:'1',history:[]});const repo=createAccountRepository({user:()=>({id:'a'}),readGrowth:bad,saveGrowth:bad,deleteGrowth:bad});
  await expect(repo.read()).rejects.toMatchObject({code:'network'});
});
test('NFR-001 the complete account operation times out even before fetch starts',async()=>{
  vi.useFakeTimers();
  try {
    const never=()=>new Promise(()=>{});const repo=createAccountRepository({user:()=>({id:'a'}),readGrowth:never,saveGrowth:never,deleteGrowth:never});
    const pending=repo.read();const rejected=expect(pending).rejects.toMatchObject({code:'network'});
    await vi.advanceTimersByTimeAsync(15001);await rejected;
  }finally{vi.useRealTimers();}
});
test('FR-004 invalid input is rejected before repository, preview never saves',async()=>{
  const save=vi.fn();const service=createGrowthService({read:async()=>empty,save,remove:async()=>empty},CATALOG,{now:()=>new Date('2026-12-02T00:00:00Z')});
  expect(()=>service.save({} as never,0)).toThrow();expect(save).not.toHaveBeenCalled();
});
