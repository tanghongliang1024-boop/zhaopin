import type {Facts} from '../../graduation';
import type {Entry} from '../contracts';
import type {JobOption} from './controller';
import {esc,field,item,note,save,select} from './html';
export const labels:Record<string,string>={education:'本人学历',major:'本人专业',cohort:'本人届别',fullTime:'全日制学习经历',experienceMonths:'累计相关工作月数',shift:'接受轮班'};
export function requirementPreview(job:JobOption,answers:Facts){
  const review=job.reviewNote?note('核对提示 · '+job.reviewNote):'';
  if(!job.checks||!job.inputs)return review+note('核对该公告的专业目录、资格证明及取得时间。资料不足的条件留待向发布方核实。');
  const byKey=[...new Map([...academicInputs,...job.inputs].map(i=>[i.key,i])).values()];
  const controls=byKey.map(i=>{
    const label=labels[i.key]??i.label,selected=answers[i.key]?.value;
    if(i.key==='education')return select('fact-'+i.key,label,[['','待核实'],['college','高职专科'],['vocational-bachelor','职业本科'],['bachelor','普通本科'],['master','硕士'],['doctor','博士']],String(answers.programLevel?.value??selected??''));
    if(typeof i.value==='boolean')return select('fact-'+i.key,label,[['','待核实'],['true','是'],['false','否']],String(selected??''));
    return field('fact-'+i.key,label,selected??'',typeof i.value==='number'?'number':'text');
  }).join('');
  return review+'<form data-form="requirements"><h3>逐项核对本人条件</h3><div class="grid">'+controls+'</div>'+save('重新核对这些条件')+'</form>'+job.checks(answers).map(r=>item(r.label,'<p>'+esc(r.status)+'</p>'+note(r.detail))).join('');
}
export function factsFromProfile(profile:Entry|undefined):Facts{
  const facts:Record<string,{value:string|number;source:'self'}>={};
  for(const key of ['education','major','cohort']){const v=profile?.data[key];if(typeof v==='string'&&v||typeof v==='number')facts[key]={value:key==='education'&&v==='vocational-bachelor'?'bachelor':v,source:'self'};}
  if(profile?.data.education==='vocational-bachelor')facts.programLevel={value:'vocational-bachelor',source:'self'};
  return facts;
}
export function readFacts(job:JobOption,f:FormData):Facts{
  const facts:Record<string,{value:string|number|boolean;source:'self'}>={};
  for(const i of [...academicInputs,...job.inputs??[]]){const text=String(f.get('fact-'+i.key)??'').trim();if(!text)continue;
    const value=typeof i.value==='boolean'?text==='true':typeof i.value==='number'?Number(text):text;
    if(typeof value==='number'&&(!Number.isFinite(value)||value<0))throw Error('本人填报的数值应为非负数。');
    if(i.key==='education'&&value==='vocational-bachelor'){
      facts.programLevel={value,source:'self'};facts.education={value:'bachelor',source:'self'};
    }else facts[i.key]={value,source:'self'};
  }
  return facts;
}
const academicInputs=[
  {key:'school',label:'本人院校（供匹配，可跳过）',value:''},
  {key:'education',label:'本人学历',value:''},
  {key:'major',label:'本人专业',value:''}
];
