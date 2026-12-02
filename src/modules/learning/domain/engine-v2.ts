import type {AssessmentV2,CatalogReleaseV2,EvidenceInputV2,EvidenceItemV2,GrowthProfileV2} from '../../../contracts/growth-v2';
import {validateProfile} from './engine';
const fail=(message:string):never=>{throw Object.assign(new Error(message),{code:'validation'});};
function object(input:unknown,fields:string[],label:string):asserts input is Record<string,unknown>{
  if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!fields.includes(k))||fields.some(k=>!Object.hasOwn(input,k)))fail(label+'字段缺失或包含不支持的字段');
}
function text(input:unknown,max:number,label:string,min=0):asserts input is string{
  if(typeof input!=='string'||[...input].length>max||[...input.trim()].length<min||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(input))fail(label+'长度或格式错误');
}
function date(input:unknown,label:string):asserts input is string{
  text(input,10,label);if(!input)return;
  const instant=Date.parse(input+'T00:00:00Z');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(input)||input.startsWith('0000-')||!Number.isFinite(instant)||new Date(instant).toISOString().slice(0,10)!==input)fail(label+'日期无效');
}
function knownRequirement(catalog:CatalogReleaseV2,career:unknown,requirement:unknown):boolean{return catalog.catalog.careers.some(c=>c.id===career&&c.requirements.some(r=>r.id===requirement));}
export function validateProfileV2(input:unknown,catalog:CatalogReleaseV2,today:string):GrowthProfileV2{
  object(input,['stage','education','major','goals','travel','shifts','phase','admissionDate','expectedGraduationDate','claims'],'档案');
  validateProfile({stage:input.stage,education:input.education,major:input.major,goals:input.goals,travel:input.travel,shifts:input.shifts,term:'v2',evidence:[],taskStates:{},taskNotes:{}},catalog.catalog,today);
  if(typeof input.phase!=='string'||!['foundation','project','internship','job-search'].includes(input.phase))fail('请选择成长阶段');
  date(input.admissionDate,'入学');date(input.expectedGraduationDate,'预计毕业');
  if(input.admissionDate&&input.expectedGraduationDate&&input.expectedGraduationDate<=input.admissionDate)fail('预计毕业日期应晚于入学日期');
  const claims=input.claims;
  if(!claims||typeof claims!=='object'||Array.isArray(claims))fail('能力自报格式错误');
  const requirements=catalog.catalog.careers.flatMap(c=>c.requirements.map(r=>r.id));
  for(const [key,value] of Object.entries(claims as Record<string,unknown>))if(!requirements.includes(key)||typeof value!=='string'||!['has','lacks','unknown','not_applicable'].includes(value))fail('能力自报条目或状态无效');
  return structuredClone(input) as unknown as GrowthProfileV2;
}
export function validateEvidenceV2(input:unknown,catalog:CatalogReleaseV2,today:string):EvidenceInputV2{
  object(input,['kind','title','description','contribution','verification','url','occurredOn','links'],'成果');
  if(typeof input.kind!=='string'||!['project','course','internship','certificate','other'].includes(input.kind))fail('成果类别无效');
  text(input.title,100,'成果标题',1);text(input.description,2000,'成果说明');text(input.contribution,2000,'个人贡献');text(input.verification,2000,'验证方法');text(input.url,2000,'链接');
  if(input.url){try{if(!/^https?:\/\//.test(input.url)||/[\s\\]/.test(input.url))fail('链接须以http://或https://开头且不能含空白或反斜杠');const url=new URL(input.url);if(!['http:','https:'].includes(url.protocol)||url.username||url.password)fail('只接受不含口令的HTTP(S)链接');}catch{fail('成果链接无效');}}
  date(input.occurredOn,'成果');if(input.occurredOn&&input.occurredOn>today.slice(0,10))fail('成果日期不能晚于今天');
  if(!Array.isArray(input.links)||input.links.length<1||input.links.length>9)fail('请关联1—9项能力');
  const seen=new Set<string>();
  for(const link of input.links as unknown[]){object(link,['careerId','requirementId'],'成果关联');if(!knownRequirement(catalog,link.careerId,link.requirementId))fail('成果关联与职业不匹配');const key=link.careerId+':'+link.requirementId;if(seen.has(key))fail('成果关联重复');seen.add(key);}
  return structuredClone(input) as unknown as EvidenceInputV2;
}
export function assessV2(profile:GrowthProfileV2,evidence:readonly EvidenceItemV2[],catalog:CatalogReleaseV2,now:string):AssessmentV2{
  const items:AssessmentV2['items']=[];
  for(const goal of profile.goals){
    const career=catalog.catalog.careers.find(c=>c.id===goal.careerId);if(!career)fail('职业目录不可用');
    for(const requirement of career!.requirements){
      const linked=evidence.filter(e=>e.links.some(link=>link.careerId===goal.careerId&&link.requirementId===requirement.id));
      const claim=profile.claims[requirement.id]??'unknown';
      const conflict=claim==='lacks'&&linked.length>0;
      let state:AssessmentV2['items'][number]['state']='unknown',explanation='尚未提供明确自报及完整材料，请补充个人贡献与验证方法。';
      if(requirement.appliesTo&&!requirement.appliesTo.includes(profile.stage)){state='not_applicable';explanation='当前阶段只了解此项路径，暂不评价工程实践。';}
      else if(claim==='lacks'){state='gap';explanation=conflict?'你自报缺少经验，但已有相关材料；请核对自报与成果是否一致。':'你自报尚缺少相关经验，可按建议逐步实践。';}
      else if(claim==='has'&&linked.some(e=>[e.title,e.description,e.contribution,e.verification].every(value=>value.trim().length>0))){state='met';explanation='已提供结构化自报材料；仅表示材料齐备，不代表能力或资格通过认证。';}
      items.push({careerId:goal.careerId,requirementId:requirement.id,title:requirement.title,state,explanation,source:requirement.source,evidenceIds:linked.map(e=>e.id).sort(),conflict,verified:false});
    }
  }
  const suggestions:AssessmentV2['suggestions']=catalog.taskTemplates.filter(template=>template.phase===profile.phase&&(!template.appliesTo||template.appliesTo.includes(profile.stage))&&items.some(item=>item.careerId===template.careerId&&item.requirementId===template.requirementId&&(item.state==='gap'||item.state==='unknown')))
    .sort((a,b)=>a.priority-b.priority||(a.id<b.id?-1:a.id>b.id?1:0)).slice(0,5)
    .map(template=>({templateKey:template.id,careerId:template.careerId,requirementId:template.requirementId,title:template.title,reason:template.description,priority:template.priority,phase:template.phase,source:template.source}));
  return {catalogVersion:catalog.version,engineVersion:catalog.engineVersion,evaluatedAt:now,items,suggestions};
}
function stable(value:unknown):string{
  if(Array.isArray(value))return '['+value.map(stable).join(',')+']';
  if(value&&typeof value==='object')return '{'+Object.entries(value).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>JSON.stringify(k)+':'+stable(v)).join(',')+'}';
  return JSON.stringify(value)??'null';
}
export function catalogChangesV2(before:CatalogReleaseV2,after:CatalogReleaseV2):{added:string[];removed:string[];changed:string[]}{
  const entries=(release:CatalogReleaseV2)=>new Map([...release.catalog.careers.flatMap(c=>c.requirements.map(r=>['requirement:'+c.id+':'+r.id,stable(r)] as const)),...release.taskTemplates.map(t=>['task:'+t.id,stable(t)] as const)]);
  const previous=entries(before),next=entries(after);
  return {added:[...next.keys()].filter(k=>!previous.has(k)).sort(),removed:[...previous.keys()].filter(k=>!next.has(k)).sort(),changed:[...next.keys()].filter(k=>previous.has(k)&&previous.get(k)!==next.get(k)).sort()};
}
