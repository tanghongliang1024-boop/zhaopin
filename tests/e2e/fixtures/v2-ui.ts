import {mountGrowthV2} from '../../../src/modules/learning/web/growth-v2';
import {createGrowthV2Service} from '../../../src/modules/learning/application/v2-service';
import {GROWTH_CATALOG_V2,GROWTH_CATALOG_RELEASES_V2} from '../../../src/modules/careers/domain/catalog-v2';
import type {GrowthWorkspaceV2,GrowthProfileV2,GrowthMutationV2,GrowthRepositoryV2,GrowthSnapshotV2,HistoryItemV2} from '../../../src/contracts/growth-v2';

const when='2026-12-02T08:10:00Z';
const profile=():GrowthProfileV2=>({stage:'university',education:'bachelor',major:'',goals:[{careerId:'software-development',regionCodes:['430100']}],travel:'unknown',shifts:'unknown',phase:'foundation',admissionDate:'',expectedGraduationDate:'',claims:{}});
function workspace():GrowthWorkspaceV2{
  const release=GROWTH_CATALOG_RELEASES_V2[0]!;
  return {apiVersion:2,schemaVersion:2,revision:0,deleted:false,needsUpgrade:false,profile:profile(),activePlanId:null,plans:[],tasks:[],evidence:[],feedback:[],catalog:release,availableCatalogs:GROWTH_CATALOG_RELEASES_V2.map(({version,engineVersion,publishedAt})=>({version,engineVersion,publishedAt})),legacyProfile:null,
    assessment:{catalogVersion:release.version,engineVersion:release.engineVersion,evaluatedAt:when,items:release.catalog.careers[0]!.requirements.map(r=>({careerId:'software-development',requirementId:r.id,title:r.title,state:'unknown',explanation:'测试服务端诊断：资料待确认。',source:r.source,evidenceIds:[],conflict:false,verified:false})),suggestions:release.taskTemplates.filter(t=>t.careerId==='software-development'&&t.phase==='foundation').map(t=>({templateKey:t.id,careerId:t.careerId,requirementId:t.requirementId,title:t.title,reason:t.description,priority:t.priority,phase:t.phase,source:t.source}))}};
}
let owner:{id:string;email:string}|null=null,reads=0,nextError='',hold=false,held:((value:GrowthWorkspaceV2)=>void)|null=null,sequence=0;
let holdHistory=false,resolveHistory:(()=>void)|null=null,holdMutation=false,resolveMutation:(()=>void)|null=null;
const listeners=new Set<(user:typeof owner)=>void>(),records=new Map<string,GrowthWorkspaceV2>(),commands:GrowthMutationV2[]=[],snapshots=new Map<number,GrowthSnapshotV2>(),historyRequests:unknown[]=[];
const get=()=>records.get(owner?.id||'')||workspace();
function write(value:GrowthWorkspaceV2){records.set(owner?.id||'',value);}
const service:GrowthRepositoryV2={
  read:async()=>{reads++;if(hold){hold=false;return new Promise(resolve=>held=resolve);}return structuredClone(get());},
  mutate:async input=>{
    commands.push(structuredClone(input));if(nextError){const code=nextError;nextError='';throw Object.assign(new Error('合成错误'),{code});}
    if(input.expectedRevision!==get().revision)throw Object.assign(new Error('合成并发冲突'),{code:'conflict'});
    const next=structuredClone(get()),command=input.command;
    if(command.type==='upgrade'){next.needsUpgrade=false;next.schemaVersion=2;next.profile=command.profile;next.legacyProfile=null;next.deleted=false;}
    if(command.type==='profile.save')next.profile=command.profile;
    if(command.type==='plan.save'){
      const id=command.id||'plan-'+(++sequence),found=next.plans.findIndex(p=>p.id===id);
      const plan={id,termKey:command.termKey,title:command.title,status:command.status,startsOn:command.startsOn,endsOn:command.endsOn,createdAt:when,updatedAt:when};
      if(found>=0)next.plans[found]=plan;else next.plans.push(plan);next.activePlanId=id;
    }
    if(command.type==='plan.select')next.activePlanId=command.id;
    if(command.type==='task.confirm'){
      const t=GROWTH_CATALOG_V2.taskTemplates.find(t=>t.id===command.templateKey)!;
      next.tasks.push({id:'task-'+(++sequence),planId:command.planId,templateKey:t.id,careerId:t.careerId,requirementId:t.requirementId,title:t.title,description:t.description,phase:t.phase,priority:t.priority,status:'todo',note:'',dueDate:'',origin:'confirmed',catalogVersion:next.catalog!.version,source:t.source,createdAt:when,updatedAt:when,carriedFromTaskId:null});
    }
    if(command.type==='task.update'){const t=next.tasks.find(t=>t.id===command.id)!;Object.assign(t,{status:command.status,note:command.note,dueDate:command.dueDate});}
    if(command.type==='task.carry'){const t=next.tasks.find(t=>t.id===command.id)!;next.tasks.push({...t,id:'task-'+(++sequence),planId:command.targetPlanId,status:'todo',carriedFromTaskId:t.id});t.status='deferred';}
    if(command.type==='evidence.save'){
      const id=command.id||'evidence-'+(++sequence),found=next.evidence.findIndex(e=>e.id===id),item={...command.evidence,id,createdAt:when,updatedAt:when,origin:'student' as const,verified:false as const};
      if(found>=0)next.evidence[found]=item;else next.evidence.push(item);
    }
    if(command.type==='evidence.delete')next.evidence=next.evidence.filter(e=>e.id!==command.id);
    if(command.type==='reassess'){next.catalog=structuredClone(GROWTH_CATALOG_RELEASES_V2.find(c=>c.version===command.catalogVersion)!);next.assessment={...next.assessment!,catalogVersion:command.catalogVersion};}
    if(command.type==='feedback.submit'){
      if(command.feedback.publicRoute!=='#growth'||[...command.feedback.message].length>2000)throw Object.assign(new Error('反馈页面或描述不符合接口契约'),{code:'validation'});
      next.feedback.push({...command.feedback,id:'feedback-'+(++sequence),status:'received',createdAt:when,updatedAt:when});
    }
    if(command.type==='delete'){Object.assign(next,{profile:null,legacyProfile:null,assessment:null,plans:[],tasks:[],evidence:[],feedback:[],activePlanId:null,deleted:true});snapshots.clear();}
    next.revision++;write(next);
    if(command.type!=='delete')snapshots.set(next.revision,{revision:next.revision,schemaVersion:2,savedAt:when,eventType:command.type,snapshot:{revision:next.revision,schemaVersion:2,savedAt:when,eventType:command.type,workspace:structuredClone(next)}});
    const result={workspace:structuredClone(next),commandId:input.commandId,appliedRevision:next.revision,replayed:false};
    if(holdMutation){holdMutation=false;return new Promise(resolve=>resolveMutation=()=>resolve(result));}return result;
  },
  listHistory:async input=>{
    historyRequests.push(input);const anchor=input.anchorRevision??get().revision;
    const all=(owner?.id==='a'?[...snapshots.values()]:[]).filter(s=>s.revision<=anchor&&(!input.beforeRevision||s.revision<input.beforeRevision)).sort((a,b)=>b.revision-a.revision);
    const items:HistoryItemV2[]=all.slice(0,input.limit).map(s=>({revision:s.revision,schemaVersion:s.schemaVersion,savedAt:s.savedAt,eventType:s.eventType,catalogVersion:GROWTH_CATALOG_RELEASES_V2[0]!.version}));
    const result={anchorRevision:anchor,items,nextBeforeRevision:all.length>input.limit?items.at(-1)!.revision:null};
    if(holdHistory){holdHistory=false;return new Promise(resolve=>resolveHistory=()=>resolve(result));}return result;
  },getSnapshot:async revision=>structuredClone(snapshots.get(revision)!),
};
(window as any).v2Fixture={commands:()=>commands,reads:()=>reads,historyRequests:()=>historyRequests,record:()=>get(),failNext:(code:string)=>nextError=code,
  remoteProfileChange:(major:string)=>{const next=structuredClone(get());next.revision++;next.profile!.major=major;write(next);},
  priorityTasks:()=>{const next=get();next.plans=[{id:'priority-plan',termKey:'2026-fall',title:'优先任务测试',status:'active',startsOn:'',endsOn:'',createdAt:when,updatedAt:when}];next.activePlanId='priority-plan';next.tasks=GROWTH_CATALOG_V2.taskTemplates.slice(0,6).map((t,i)=>({id:'priority-'+i,planId:'priority-plan',templateKey:t.id,careerId:t.careerId,requirementId:t.requirementId,title:i===5?'正在执行的合成任务':t.title,description:t.description,phase:t.phase,priority:i===5?5:1,status:i===5?'doing':'done',note:'',dueDate:'',origin:'confirmed',catalogVersion:next.catalog!.version,source:t.source,createdAt:when,updatedAt:when,carriedFromTaskId:null}));write(next);},
  holdNextHistory:()=>holdHistory=true,resolveHeldHistory:()=>{resolveHistory?.();resolveHistory=null;},holdNextMutation:()=>holdMutation=true,resolveHeldMutation:()=>{resolveMutation?.();resolveMutation=null;},
  holdNextRead:()=>hold=true,resolveHeldRead:(major:string)=>{const old=workspace();old.profile!.major=major;held?.(old);held=null;},
  legacy:()=>{const old=workspace();old.schemaVersion=1;old.needsUpgrade=true;old.profile=null;old.legacyProfile={stage:'university',education:'bachelor',major:'V1 合成成长专业',term:'2026 秋季',goals:[{careerId:'software-development',regionCodes:['430100']}],travel:'unknown',shifts:'unknown',evidence:[],taskStates:{},taskNotes:{}};records.set('a',old);},
  seedHistory:()=>{const next=get();next.revision=21;write(next);for(let revision=1;revision<=21;revision++){const body={profile:{...profile(),major:'历史专业 '+revision},assessment:next.assessment,evidence:[]};snapshots.set(revision,{revision,schemaVersion:next.schemaVersion,savedAt:when,eventType:'profile.save',snapshot:next.schemaVersion===1?body:{revision,schemaVersion:2,savedAt:when,eventType:'profile.save',workspace:body}});}},
  signIn:(id:string|null)=>{owner=id?{id,email:id+'@example.test'}:null;for(const listener of listeners)listener(owner);}};
mountGrowthV2(document.getElementById('growthApp')!,{catalog:GROWTH_CATALOG_V2,releases:GROWTH_CATALOG_RELEASES_V2,service:createGrowthV2Service(service,GROWTH_CATALOG_RELEASES_V2,{now:()=>new Date(when)}),now:()=>new Date(when),id:()=> 'command-'+(++sequence),jobs:()=>[],compare:()=>[],account:{ready:async()=>{},user:()=>owner,subscribe:fn=>{listeners.add(fn);return()=>listeners.delete(fn);},signInUI:()=>{}}});
