import {timestamp,hasSource} from '../graduation';
import {atlasJobs,pilotSources,recruitmentRule,careers,nationalRegions,majors} from '../career-atlas-v4';
import {deletable,entryFields,purposes,transferable,type Command,type Data,type Domain,type Entry,type EntryGroup,type Purpose,type Role} from './index';
import type {Records} from './admissions';
import {RequestError} from './error';
import {attachGrowth,createGrowthGrant,revokeGrowth} from './growth';
export {RequestError} from './error';
const reject=(message:string):never=>{throw new RequestError(400,message);};
export const isObject=(v:unknown):v is Data=>!!v&&typeof v==='object'&&!Array.isArray(v);
export const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
export function checkedFields(d:Data,keys:readonly string[]){for(const k of Object.keys(d))if(!keys.includes(k))reject('Unrecognized field '+k);}
const identity=(value:unknown)=>typeof value==='string'&&value.length>0&&value.length<=200&&!/[\u0000-\u001f]/u.test(value);
const career=(v:unknown)=>typeof v==='string'&&/^[a-z0-9][a-z0-9-]{0,79}$/.test(v);
const regionCodes=new Set(nationalRegions.map(r=>r.code));
export const isOpenOpportunity=(d:Data,now:number)=>['active','published','rescheduled'].includes(String(d.status??'published'))&&timestamp(String(d.endAt??d.startAt))>=now;
const workCities=new Set(nationalRegions.filter(r=>r.kind!=='province_level').map(r=>r.code));
function statisticalMajor(data:Data):string|null {
  if(!data.major||!data.education)return null;
  const matches=majors.filter(m=>m.level===data.education&&(m.code===data.major||m.name===data.major));
  return matches.length===1?matches[0]!.level+'|'+matches[0]!.code:null;
}
const submittedStages=new Set(['已投递','笔试','面试','已获录用','已结束']);
const plannedStage=(value:unknown)=>value==='待投递'||value==='planned';
const month=(v:unknown)=>typeof v==='string'&&/^20\d\d-(0[1-9]|1[0-2])$/.test(v);
export type Grants=Record<Purpose,boolean>;
export interface PrivateState {records:Records;consents:Grants;roles:{role:Role;scope:string}[];opportunities:Entry[];}
export interface EventFact extends Data {kind:string}
export interface Result {records:Records;consents:Grants;events:EventFact[];entry?:Entry;purpose?:Purpose;enabled?:boolean;}
const latest=(records:Records,group:string,id:string)=>(records[group]??[]).find(r=>r.id===id);
function validateValue(value:unknown,depth=0):boolean {
  if(depth>8)return false;
  if(typeof value==='string')return value.length<=3500;
  if(typeof value==='number')return Number.isFinite(value);
  if(value===null||typeof value==='boolean')return true;
  if(Array.isArray(value))return value.length<=120&&value.every(x=>validateValue(x,depth+1));
  if(!isObject(value)||Object.keys(value).length>55)return false;
  return Object.entries(value).every(([k,v])=>k.length<=80&&!['__proto__','constructor','prototype','user_id','owner','verified','eligible','admin','role','owner_domain'].includes(k)&&validateValue(v,depth+1));
}
function required(d:Data,keys:string[]){for(const k of keys)if(!identity(d[k]))reject('Missing or invalid '+k);}
function validate(group:EntryGroup,d:Data){
  checkedFields(d,entryFields[group]);if(!validateValue(d))reject('Invalid record values');
  if('careerId'in d&&(!career(d.careerId)||!careers.some(c=>c.id===d.careerId)))reject('Invalid career');
  if('careerIds'in d&&(!Array.isArray(d.careerIds)||d.careerIds.length>3||d.careerIds.some(v=>!career(v)||!careers.some(c=>c.id===v))||new Set(d.careerIds).size!==d.careerIds.length))reject('Invalid goals');
  if(d.primaryCareer&&(!Array.isArray(d.careerIds)||!d.careerIds.includes(d.primaryCareer)))reject('Primary career must be a selected goal');
  if(d.region&&!(typeof d.region==='string'&&regionCodes.has(d.region)))reject('Invalid region code');
  for(const key of ['entryMonth','graduationMonth','month'])if(d[key]&&!month(d[key]))reject('Invalid month');
  if(d.cohort!==undefined&&(!Number.isInteger(d.cohort)||Number(d.cohort)<2000||Number(d.cohort)>2150))reject('Invalid cohort');
  if(d.sourceUrl&&!(typeof d.sourceUrl==='string'&&hasSource(d.sourceUrl)))reject('Invalid source URL');
  switch(group){
    case 'admission':required(d,['school','major','education','entryMonth']);break;
    case 'decision':if(!Array.isArray(d.careerIds)||d.careerIds.length===0)reject('Select at least one goal');break;
    case 'plan':required(d,['careerId','taskId','term']);break;
    case 'evidence':required(d,['careerId','title','contribution']);if(d.verification&&!['self','self-reported','unverified','本人填写','本人自述'].includes(String(d.verification)))reject('Evidence cannot be verified by its author');break;
    case 'assessment':required(d,['planId','evidenceId']);break;
    case 'subscription':required(d,['eventId']);if(!Number.isFinite(d.leadHours)||Number(d.leadHours)<0||Number(d.leadHours)>720)reject('Invalid reminder time');break;
    case 'offer':required(d,['title']);break;
    case 'application':required(d,['careerId','title','stage']);if(!plannedStage(d.stage)&&!submittedStages.has(String(d.stage)))reject('Unrecognized application stage');break;
    case 'primary':required(d,['applicationId']);break;
    case 'outcome':if(d.region&&!workCities.has(String(d.region)))reject('Provide an actual work city');if(!['seeking','employed','other'].includes(String(d.status)))reject('Invalid outcome');if(d.status!=='employed'&&(d.region||d.careerId||d.employer))reject('Only confirmed employment can specify a destination');break;
    case 'opportunity':{
      required(d,['sourceUrl','title','startAt']);
      const start=timestamp(String(d.startAt)),end=timestamp(String(d.endAt??d.startAt));
      if(!Number.isFinite(start)||!Number.isFinite(end)||end<start)reject('Invalid opportunity dates');
      if(d.status!==undefined&&!['active','published','rescheduled','cancelled','withdrawn'].includes(String(d.status)))reject('Invalid opportunity status');
      break;
    }
    case 'correction':required(d,['objectId','reason']);break;
    case 'warning':required(d,['objectId','context','category','ruleVersion']);break;
    case 'choice':required(d,['objectId','context']);break;
  }
}
export function applyCommand(domain:Domain,c:Command,state:PrivateState,id:string,admissionEntries:Records|undefined,now:string):Result {
  const out:Result={records:structuredClone(state.records),consents:{...state.consents},events:[]};
  const d=c.data??{};
  if(!isObject(d)||!validateValue(d))reject('Invalid command data');
  const recordId=c.id??id;
  if(!identity(recordId))reject('Invalid logical identity');
  const [groupStr,action='']=c.type.split('.');
  if(!groupStr||!action||c.type!==groupStr+'.'+action)reject('Invalid command');
  const group=groupStr as EntryGroup;
  if(c.type==='domain.clear'||c.type==='account.erase'){
    checkedFields(d,['confirm']);if(d.confirm!==true||c.type==='account.erase'&&domain!=='career')reject('Explicit deletion confirmation required');return out;
  }
  if(c.type==='consent.set'){
    checkedFields(d,['purpose','enabled']);const p=d.purpose as Purpose;
    if(domain!=='career'||!purposes.includes(p)||typeof d.enabled!=='boolean')reject('Invalid consent');
    out.purpose=p;out.enabled=d.enabled as boolean;out.consents[p]=out.enabled;
    if(p==='transfer'&&!out.enabled)delete out.records.transfer;
    return out;
  }
  if(c.type==='growth.use'||c.type==='growth.revoke'){
    if(domain!=='career')reject('Invalid growth grant domain');
    checkedFields(d,c.type==='growth.use'?['profileId','profileVersion','careerId','directionId','evidenceRefs']:[]);
    const grant=c.type==='growth.use'?createGrowthGrant(out.records,d,recordId,now):null;
    revokeGrowth(out.records);
    if(grant)out.records.jobGrowth=[grant];
    return out;
  }
  if(c.type==='transfer.apply'){
    checkedFields(d,['decisionId','version','careerId','fields']);
    if(domain!=='career'||!out.consents.transfer)throw new RequestError(403,'Grant transfer permission first');
    const original=admissionEntries?.decision?.find(e=>e.id===d.decisionId&&e.version===d.version);
    if(!original||!Array.isArray(original.data.careerIds)||!original.data.careerIds.includes(d.careerId)||!Array.isArray(d.fields)||!d.fields.length||d.fields.some(f=>!transferable.includes(f as typeof transferable[number])))reject('Wrong goal, version or transfer fields');
    const fields=Object.fromEntries((d.fields as string[]).filter(k=>Object.hasOwn(original!.data,k)).filter(k=>k!=='primaryCareer'||original!.data.primaryCareer===d.careerId).map(k=>[k,k==='careerIds'?[d.careerId]:original!.data[k]]));
    // Independent devices issue different command IDs. Preserve the original
    // relation only when the source, target, version and field set all agree.
    const existing=out.records.transfer?.[0]?.data;
    if(existing&&existing.decisionId===d.decisionId&&existing.sourceVersion===d.version&&
       existing.careerId===d.careerId&&isObject(existing.fields)&&
       Object.keys(fields).length===Object.keys(existing.fields).length&&
       Object.keys(fields).every(key=>Object.hasOwn(existing.fields as Data,key)))return out;
    out.records.transfer=[{id:recordId,version:1,data:{decisionId:d.decisionId,sourceVersion:d.version,careerId:d.careerId,fields}}];return out;
  }
  if(c.type==='study.enter'){if(domain!=='career')reject('Invalid domain');checkedFields(d,[]);out.events.push({kind:'study'});return out;}
  const observation=group==='warning'||group==='choice';
  if(!Object.hasOwn(entryFields,group)||(!observation&&(domain==='admissions')!==['decision','admission'].includes(group)))reject('Invalid domain or record type');
  if(observation&&((domain==='admissions')!==(d.context==='admissions')))reject('Observation must belong to its own domain');
  const previous=group==='opportunity'?state.opportunities.find(e=>e.id===recordId):latest(out.records,group,recordId);
  if(group==='decision'&&['hide','show'].includes(action)){
    checkedFields(d,['version']);const target=out.records.decision?.find(e=>e.id===recordId&&(!d.version||e.version===d.version));
    if(!target)reject('Snapshot not found');target!.hidden=action==='hide';return out;
  }
  if(action==='remove'||c.type==='outcome.withdraw'){
    if(!deletable.includes(group)&&group!=='outcome')reject('Removal not supported');
    if(group==='primary'&&!previous)reject('Primary selection does not exist');
    checkedFields(d,[]);out.records[group]=group==='outcome'?[]:(out.records[group]??[]).filter(r=>r.id!==recordId);
    const jobGrant=out.records.jobGrowth?.[0]?.data;
    if(jobGrant&&(group==='profile'&&jobGrant.profileId===recordId||group==='evidence'&&Array.isArray(jobGrant.evidenceRefs)&&jobGrant.evidenceRefs.some(r=>isObject(r)&&r.id===recordId)))revokeGrowth(out.records);
    if(group==='evidence'||group==='plan'){
      out.records.assessment=(out.records.assessment??[]).filter(e=>(group==='evidence'?e.data.evidenceId:e.data.planId)!==recordId);
      const field=group==='evidence'?'evidenceRefs':'taskRefs';
      for(const profile of out.records.profile??[]){const refs=profile.data[field];if(Array.isArray(refs))profile.data[field]=refs.filter(r=>isObject(r)&&r.id!==recordId);}
    }
    return out;
  }
  const special:Record<string,string[]>={admission:['confirm'],warning:['seen'],choice:['change'],calibration:['propose','review','publish','rollback']};
  if(!(special[group]??['save']).includes(action))reject('Unsupported command');
  validate(group,d);
  if(group==='opportunity'&&(previous||d.version!==undefined)&&d.version!==(previous?.version??0))throw new RequestError(409,'Opportunity changed');
  if(group==='subscription'&&!state.opportunities.some(e=>e.id===d.eventId&&e.version===d.version&&isOpenOpportunity(e.data,Date.parse(now))))reject('Opportunity unavailable');
  if(group==='outcome'&&d.applicationId&&(!(out.records.application??[]).some(e=>e.id===d.applicationId)||d.origin==='external'))reject('Unknown or inconsistent application');
  if(group==='calibration'){
    if(action==='propose'){
      required(d,['sourceUrl','ruleVersion','baseline','holdout']);
      if(d.weights!==undefined&&(!isObject(d.weights)||Object.keys(d.weights).sort().join(',')!=='C,P,R,S'||Object.values(d.weights).some(v=>typeof v!=='number'||!Number.isFinite(v)||v<0||v>100)||Object.values(d.weights).reduce<number>((a,v)=>a+Number(v),0)!==100||!['admissions','study','career'].includes(String(d.phase))))reject('Invalid published scoring weights');
      if(d.baseline===d.holdout)reject('Independent evaluation is required');
    }
  }
  const entry:Entry={id:recordId,createdAt:now,version:(previous?.version??0)+1,data:{...d}};
  if(group==='subscription'){
    const existing=(out.records.subscription??[]).find(r=>r.data.eventId===d.eventId);
    if(existing){entry.id=existing.id;entry.version=existing.version+1;}
    entry.data.subscribedAt=now;
  }
  if(group==='profile'){
    const refs=(group:'plan'|'evidence')=>{
      const seen=new Set<string>();return (out.records[group]??[]).filter(e=>{
        if(seen.has(e.id))return false;seen.add(e.id);
        return e.data.careerId===d.careerId&&e.data.directionId===d.directionId;
      }).map(e=>({id:e.id,version:e.version}));
    };
    entry.data.evidenceRefs=refs('evidence');entry.data.taskRefs=refs('plan');
  }
  if(group==='assessment'){
    const plan=latest(out.records,'plan',String(d.planId)),proof=latest(out.records,'evidence',String(d.evidenceId));
    if(!plan||!proof||plan.data.status!=='done')reject('A completed task and a saved evidence item are required');
    const target=plan!.data,item=proof!.data;
    const same=(r:Data)=>r.careerId===target.careerId&&(r.directionId??'')===(target.directionId??'')&&r.term===target.term;
    const profile=d.profileId?latest(out.records,'profile',String(d.profileId)):(out.records.profile??[]).find(p=>same(p.data));
    if(!same(item)||!profile||!same(profile.data)||item.taskId&&item.taskId!==target.taskId||item.requirementId&&target.requirementId&&item.requirementId!==target.requirementId)reject('The plan, profile and evidence must refer to the same target and term');
    entry.data={planId:d.planId,evidenceId:d.evidenceId,profileId:profile!.id,planVersion:plan!.version,evidenceVersion:proof!.version,profileVersion:profile!.version,
      careerId:target.careerId,directionId:target.directionId??null,term:target.term,taskId:target.taskId,state:'submitted',qualification:'unknown'};
  }
  if(group==='decision')entry.data.provenance='student-confirmed-preview';
  if(group==='primary'){
    const application=latest(out.records,'application',String(d.applicationId));
    if(!application||!submittedStages.has(String(application.data.stage)))throw new RequestError(400,'Confirm the latest submitted application first');
    const source=application.data;
    Object.assign(entry.data,{applicationVersion:application.version,careerId:source.careerId??null,directionId:source.directionId??null,
      jobId:source.jobId??null,batch:source.batch??null,jobVersion:source.version??null,title:source.title??null});
    out.events.push({kind:'primaryJob',career:source.careerId??null,cohort:d.cohort??null});
  }
  if(group==='application'){
    const identityFields=['careerId','directionId','origin','jobId','batch','version'];
    if(!d.jobId)identityFields.push('title');
    if(previous&&identityFields.some(field=>(previous.data[field]||null)!==(d[field]||null)))reject('Use a separate application for a different target or published job revision');
    if(plannedStage(d.stage)){
      entry.data.stage='待投递';
      if(out.records.primary?.[0]?.data.applicationId===recordId)out.records.primary=[];
    }
    attachGrowth(out.records,entry,previous);
    const trusted=atlasJobs.find(j=>j.id===d.jobId&&j.batch===d.batch&&j.version===d.version&&j.careerIds.includes(String(d.careerId)));
    const basis=trusted?recruitmentRule(trusted,pilotSources).basis:undefined;
    const frozen=previous?.data.applicationSnapshot;
    entry.data.applicationSnapshot=frozen??(plannedStage(d.stage)?null:{jobId:d.jobId??null,batch:d.batch??null,version:d.version??null,reason:d.reason??'',origin:d.origin??'unknown',sourceUrl:trusted?.sourceUrl??d.sourceUrl??null,terms:trusted??d.terms??null,...(basis?{recruitmentBasis:basis}:{}),provenance:trusted?'published-job-revision':'student-confirmed-preview'});
  }
  const versions=out.records[group]??[];
  if(!observation){
    if(group==='outcome'||group==='primary')out.records[group]=[entry];
    else if(['subscription','offer','opportunity'].includes(group))out.records[group]=[entry,...versions.filter(x=>x.id!==entry.id)];
    else out.records[group]=[entry,...versions];
  }
  out.entry=entry;
  if(group==='admission')out.events.push({kind:'admitted',cohort:d.cohort??null,major:statisticalMajor(d)});
  if(group==='decision'&&d.primaryCareer)out.events.push({kind:'schoolTarget',career:d.primaryCareer});
  if(group==='profile'){
    out.events.push({kind:'enrolled',term:d.term??null,cohort:d.cohort??null,major:statisticalMajor(d)});
    if(d.careerIds||d.careerId||d.region){
      const p=previous?.data;
      const signature=(v:Data)=>JSON.stringify([v.primaryCareer??v.careerId??null,Array.isArray(v.careerIds)?[...v.careerIds].sort():[],v.region??null]);
      out.events.push({kind:'preference',changed:!!p&&signature(p)!==signature(d),term:d.term??null});
    }
  }
  if(group==='warning')out.events.push({kind:'warning',objectId:d.objectId,context:d.context,category:d.category,ruleVersion:d.ruleVersion});
  if(group==='choice')out.events.push({kind:'change',objectId:d.objectId,context:d.context});
  if(group==='outcome')out.events.push({kind:'outcome',employed:d.status==='employed',career:d.careerId??null,region:d.region??null,cohort:d.cohort??null});
  return out;
}
