import { mountGrowthV2 } from '../../../src/modules/learning/web/growth-v2';
import { createGrowthV2Service } from '../../../src/modules/learning/application/v2-service';
import { GROWTH_CATALOG_V2,GROWTH_CATALOG_RELEASES_V2 } from '../../../src/modules/careers/domain/catalog-v2';
import type { GrowthProfileV2,GrowthWorkspaceV2,GrowthRepositoryV2,GrowthMutationV2 } from '../../../src/contracts/growth-v2';
const now='2026-12-02T08:10:00Z',catalog=GROWTH_CATALOG_V2;
const profile:GrowthProfileV2={stage:'university',education:'bachelor',major:'当前专业',goals:[{careerId:'software-development',regionCodes:['430100']}],travel:'unknown',shifts:'unknown',phase:'foundation',admissionDate:'2026-09-01',expectedGraduationDate:'2030-06-30',claims:{}};
const source=catalog.catalog.careers[0]!.requirements[0]!.source;
const workspace:GrowthWorkspaceV2={apiVersion:2,schemaVersion:2,revision:7,deleted:false,needsUpgrade:false,profile,assessment:{catalogVersion:catalog.version,engineVersion:catalog.engineVersion,evaluatedAt:now,items:[],suggestions:[]},activePlanId:'plan-a',plans:[{id:'plan-a',termKey:'2026-autumn',title:'当前学期',status:'active',startsOn:'',endsOn:'',createdAt:now,updatedAt:now}],tasks:Array.from({length:6},(_,i)=>({id:'task-'+i,planId:'plan-a',templateKey:'review-'+i,careerId:'software-development' as const,requirementId:'dev-code',title:i===5?'真正进行中的任务':'已完成任务 '+i,description:'合成审查任务',phase:'foundation' as const,priority:i===5?5:1,status:i===5?'doing' as const:'done' as const,note:'',dueDate:'',origin:'confirmed',catalogVersion:catalog.version,source,carriedFromTaskId:null,createdAt:now,updatedAt:now})),evidence:[],feedback:[],catalog,availableCatalogs:[],legacyProfile:null};
const historical={...workspace,profile:{...profile,major:'真实封装内的历史专业'},evidence:[{id:'old-material',kind:'project',title:'当时的学习材料',description:'历史成果说明',contribution:'当时个人承担部分',verification:'当时验证方法',url:'',occurredOn:'',links:[{careerId:'software-development',requirementId:'dev-code'}],origin:'student',verified:false,createdAt:now,updatedAt:now}]};
// This is the actual get_growth_snapshot_v2 wire envelope, not a flattened mock.
const detail={revision:7,schemaVersion:2 as const,savedAt:now,eventType:'profile.save',snapshot:{revision:7,schemaVersion:2,savedAt:now,eventType:'profile.save',workspace:historical}};
let retryRace=false,firstFeedback=true;const commands:GrowthMutationV2[]=[];
let historyGate:Promise<void>|null=null,releaseHistory:(()=>void)|null=null,historyCalls=0;
// A legal API race: a command commits but loses its response; another session
// then edits the profile; replay returns its appliedRevision AND latest workspace.
const repository:GrowthRepositoryV2={read:async()=>structuredClone(workspace),mutate:async input=>{
  commands.push(structuredClone(input));if(!retryRace)throw new Error('This review fixture only enables the selected mutation scenario');
  if(input.command.type==='feedback.submit'){
    if(firstFeedback){firstFeedback=false;workspace.revision=9;workspace.profile={...profile,major:'其他会话更新的专业'};throw Object.assign(new Error('Synthetic lost response'),{code:'network'});}
    return {workspace:structuredClone(workspace),commandId:input.commandId,appliedRevision:8,replayed:true};
  }
  if(input.expectedRevision!==workspace.revision)throw Object.assign(new Error('Synthetic revision conflict'),{code:'conflict'});
  if(input.command.type==='profile.save'){workspace.profile=structuredClone(input.command.profile);workspace.revision++;}
  return {workspace:structuredClone(workspace),commandId:input.commandId,appliedRevision:workspace.revision,replayed:false};
},listHistory:async()=>{historyCalls++;if(historyGate)await historyGate;return {anchorRevision:7,items:[{revision:7,schemaVersion:2,savedAt:now,eventType:'profile.save',catalogVersion:catalog.version}],nextBeforeRevision:null};},getSnapshot:async()=>structuredClone(detail)};
(window as unknown as {reviewFixture:unknown}).reviewFixture={enableRetryRace:()=>retryRace=true,commands:()=>commands,serverMajor:()=>workspace.profile?.major,holdHistory:()=>{historyGate=new Promise<void>(resolve=>releaseHistory=resolve);},releaseHistory:()=>{releaseHistory?.();historyGate=null;},historyCalls:()=>historyCalls};
mountGrowthV2(document.getElementById('growthApp')!,{catalog,releases:GROWTH_CATALOG_RELEASES_V2,service:createGrowthV2Service(repository,GROWTH_CATALOG_RELEASES_V2,{now:()=>new Date(now)}),now:()=>new Date(now),id:()=>crypto.randomUUID(),jobs:()=>[],compare:()=>[],account:{ready:async()=>{},user:()=>({id:'review-a'}),subscribe:()=>()=>{},signInUI:()=>{}}});
