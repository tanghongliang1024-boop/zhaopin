import type { GrowthRecord, GrowthRepository, Profile } from '../../../contracts/growth';
export interface GrowthAccountBridge {
  user(): {id:string}|null;
  readGrowth(): Promise<unknown>;
  saveGrowth(profile:Profile, expectedRevision:number, privacyConsent?:boolean): Promise<unknown>;
  deleteGrowth(expectedRevision:number): Promise<unknown>;
}
export function createAccountRepository(account: GrowthAccountBridge): GrowthRepository {
  async function request(run:()=>Promise<unknown>):Promise<GrowthRecord> {
    const owner=account.user()?.id;
    if(!owner) throw Object.assign(new Error('请先登录，再保存职业成长资料。'),{code:'session'});
    let timer:ReturnType<typeof setTimeout>|undefined;
    let raw:unknown;
    try {
      raw=await Promise.race([run(),new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Object.assign(new Error('云端操作超时，请重试或重新读取已保存版本。'),{code:'network'})),15000);})]);
    } finally {if(timer!==undefined)clearTimeout(timer);}
    if(account.user()?.id!==owner) throw Object.assign(new Error('账号已切换，请重新读取。'),{code:'session'});
    if(!raw || typeof raw!=='object' || !('revision' in raw) || !Number.isSafeInteger(raw.revision) || !('history' in raw) || !Array.isArray(raw.history) || !('current' in raw) || !('deleted' in raw) || typeof raw.deleted!=='boolean') throw Object.assign(new Error('云端返回格式异常，请重试。'),{code:'network'});
    return raw as GrowthRecord;
  }
  return {read:()=>request(()=>account.readGrowth()),save:(p,r,consent)=>request(()=>account.saveGrowth(p,r,consent)),remove:r=>request(()=>account.deleteGrowth(r))};
}
