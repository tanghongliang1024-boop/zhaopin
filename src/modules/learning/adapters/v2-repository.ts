import type {GrowthRepositoryV2,GrowthWorkspaceV2,GrowthMutationResultV2,HistoryPageV2,GrowthSnapshotV2} from '../../../contracts/growth-v2';

export interface GrowthAccountBridgeV2{
  user():{id:string}|null;
  growthV2Rpc(name:string,args:Record<string,unknown>):Promise<unknown>;
}
const object=(v:unknown):v is Record<string,unknown>=>typeof v==='object'&&v!==null&&!Array.isArray(v);
const revision=(v:unknown)=>Number.isSafeInteger(v)&&Number(v)>=0;
const validWorkspace=(v:unknown):v is GrowthWorkspaceV2=>object(v)&&v.apiVersion===2&&[1,2].includes(Number(v.schemaVersion))&&revision(v.revision)&&typeof v.deleted==='boolean'&&typeof v.needsUpgrade==='boolean'&&['plans','tasks','evidence','feedback','availableCatalogs'].every(key=>Array.isArray(v[key]))&&('profile' in v)&&('assessment' in v)&&('catalog' in v)&&('activePlanId' in v)&&('legacyProfile' in v);
const failure=(message:string,code:string)=>Object.assign(new Error(message),{code});

/** Only the public account bridge knows sessions. No private storage is read here. */
export function createGrowthV2Repository(account:GrowthAccountBridgeV2):GrowthRepositoryV2{
  async function request<T>(name:string,args:Record<string,unknown>,validate:(value:unknown)=>value is T):Promise<T>{
    const owner=account.user()?.id;if(!owner)throw failure('请先登录，再读取或保存成长资料。','session');
    let timer:ReturnType<typeof setTimeout>|undefined;
    let result:unknown;
    try{result=await Promise.race([account.growthV2Rpc(name,args),new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(failure('云端操作超时。请重试，或重新读取已保存版本。','network')),15000);})]);}
    finally{if(timer!==undefined)clearTimeout(timer);}
    if(account.user()?.id!==owner)throw failure('账号已切换，请重新读取。','session');
    if(!validate(result))throw failure('云端返回格式异常，请重试。','network');
    return result;
  }
  return {
    read:()=>request('read_growth_v2',{},validWorkspace),
    mutate:input=>request('mutate_growth_v2',{p_command:input.command,p_expected_revision:input.expectedRevision,p_command_id:input.commandId,p_privacy_consent:input.privacyConsent},(v):v is GrowthMutationResultV2=>object(v)&&validWorkspace(v.workspace)&&typeof v.commandId==='string'&&revision(v.appliedRevision)&&typeof v.replayed==='boolean'),
    listHistory:input=>request('list_growth_history_v2',{p_anchor_revision:input.anchorRevision,p_before_revision:input.beforeRevision,p_limit:input.limit},(v):v is HistoryPageV2=>object(v)&&revision(v.anchorRevision)&&Array.isArray(v.items)&&(v.nextBeforeRevision===null||revision(v.nextBeforeRevision))),
    getSnapshot:id=>request('get_growth_snapshot_v2',{p_revision:id},(v):v is GrowthSnapshotV2=>object(v)&&revision(v.revision)&&[1,2].includes(Number(v.schemaVersion))&&typeof v.savedAt==='string'&&typeof v.eventType==='string'&&'snapshot' in v),
  };
}
