import {teachingSource} from './study-source';
import type {Facts} from '../../graduation';
import {scoreCandidate,stageWeights,ruleVersion,type EvidenceItem,type Gate,type Factor,type Weights} from '../../journey-match-v4';
import {latest,value,type Atlas,type Entry,type JobOption,type Policy,type Workspace} from '../contracts';

type Phase='study'|'career';
type Evidence=Record<Factor,EvidenceItem[]>;
export type StagePreference={mode:'stage'|'career'|'city'|'balanced'|'custom';custom?:Weights};

function weigh(phase:Phase,policy:Policy,preference:StagePreference) {
  const published=policy[phase];
  const preset=published?.weights??stageWeights(phase==='career'?'jobs':'study');
  const weights={...preset};
  if(preference.mode==='balanced')Object.assign(weights,stageWeights('study'));
  if(preference.mode==='custom')Object.assign(weights,preference.custom);
  if(preference.mode==='career'||preference.mode==='city'){
    const from=preference.mode==='career'?'C':'P',to=from==='P'?'C':'P';
    const shift=Math.min(10,weights[from]);weights[from]-=shift;weights[to]+=shift;
  }
  return {weights,version:published?.ruleVersion??ruleVersion};
}
const item=(label:string,points:number|null,source=''):EvidenceItem=>({label,points,source,weight:100});
function program(atlas:Atlas,career:string,level:unknown,major:unknown,school:unknown) {
  const matches=atlas.majors.filter(m=>m.level===level&&(m.name===major||m.code===major));
  const source=matches.length===1&&school?atlas.sources.find(s=>s.kind==='school'&&s.school===school&&s.majorCode===matches[0]!.code&&s.careerId===career):undefined;
  return source?item('本人院校和专业有该职业的培养依据',85,source.sourceUrl):item('补充可与该职业培养方案核对的院校、学历和专业',null);
}
function validDay(text:string) {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(text))return false;
  const time=Date.parse(text+'T00:00:00Z');
  return Number.isFinite(time)&&new Date(time).toISOString().slice(0,10)===text;
}
function calculate(phase:Phase,policy:Policy,pref:StagePreference,evidence:Evidence,gates:Gate[]) {
  const {weights,version}=weigh(phase,policy,pref);
  return {...scoreCandidate({weights,evidence,gates}),weights,version,evidence};
}
export type StageMatch=ReturnType<typeof calculate>;

export function studyMatch(atlas:Atlas,workspace:Workspace|undefined,profile:Entry,day:string,policy:Policy,pref:StagePreference):StageMatch {
  const target=value(profile,'careerId'),career=atlas.careers.find(c=>c.id===target);
  const sameTerm=(r:Entry)=>['careerId','directionId','term'].every(key=>value(r,key)===value(profile,key));
  const tasks=latest(workspace,'plan').filter(r=>sameTerm(r)&&value(r,'status')!=='archived'&&career?.tasks.some(t=>t.id===r.data.taskId&&t.phase===profile.data.phase));
  const materials=latest(workspace,'evidence').filter(r=>sameTerm(r)&&value(r,'title')&&value(r,'contribution'));
  const hasMaterials=tasks.length>0&&tasks.every(t=>materials.some(e=>e.data.taskId===t.data.taskId));
  const comparable=tasks.length>0&&tasks.every(t=>value(t,'status')==='done'||validDay(value(t,'dueDate')));
  const overdue=tasks.some(t=>value(t,'status')!=='done'&&value(t,'dueDate')<day);
  const city=atlas.sources.find(s=>s.kind==='city'&&s.careerId===target&&s.regionCode===value(profile,'region'));
  const teaching=career?.id==='school-teacher';
  const source=teaching?teachingSource(career,value(profile,'directionId'))?.url:career?.sourceUrl;
  const taskEvidence=(label:string,points:number|null)=>item(teaching&&!source?label+'（学段依据待核实）':label,points,source);
  return calculate('study',policy,pref,{
    P:[taskEvidence(hasMaterials?'本学期各项目标任务均附有本人成果和分工':'补充与本学期目标任务对应的成果和本人分工',hasMaterials?100:null)],
    C:[item(city?'目标职业在意向城市有产业或岗位资料':'补充意向城市的同职业来源',city?100:null,city?.sourceUrl)],
    S:[program(atlas,target,profile.data.education,profile.data.major,profile.data.school)],
    R:[taskEvidence(!comparable?'补齐本学期任务和截止日期':overdue?'已确认任务中有逾期未完成项':'本学期已确认任务无已知逾期',comparable?(overdue?65:100):null)]
  },[]);
}

export function careerMatch(atlas:Atlas,job:JobOption,region:string,answers:Facts,policy:Policy,pref:StagePreference):StageMatch {
  const checks=job.checks?.(answers)??[],hard=checks.filter(r=>r.priority==='hard'&&r.when==='application');
  const gates:Gate[]=hard.map(r=>({label:r.label,source:job.sourceUrl,state:r.status==='有材料支持'?'met':r.status==='明确缺口'?'unmet':'unknown'}));
  if(job.reviewNote)gates.push({label:'其余报名条件尚待核实',state:'unknown',source:job.sourceUrl});
  else if(!hard.length)gates.push({label:'缺少可核对的报名硬条件',state:'unknown',source:job.sourceUrl});
  const open=job.status==='报名期内',closed=['已截止','已撤岗','尚未开始'].includes(job.status);
  gates.push({label:'本批次报名期',state:open?'met':closed?'unmet':'unknown',source:job.sourceUrl});
  const skills=checks.filter(r=>r.when==='application'&&r.keys?.some(k=>!['cohort','major','education','fullTime','shift','travel'].includes(k)));
  const skillEvidence=skills.map(r=>({...item(r.label,r.status==='有材料支持'?100:r.status==='明确缺口'?0:null,job.sourceUrl),weight:100/skills.length}));
  const inCity=!!region&&!!job.regionCodes?.includes(region);
  const conflict=gates.some(g=>g.state==='unmet'),unknown=gates.some(g=>g.state==='unknown');
  const onboarding=checks.some(r=>r.priority==='hard'&&r.when==='onboarding'&&r.status!=='有材料支持');
  return calculate('career',policy,pref,{
    P:skillEvidence.length?skillEvidence:[item('补充公告中的岗位能力条件及本人的对应材料',null)],
    C:[item(inCity?'本批岗位明确列出所选工作城市':'补充意向城市及公告明确的工作地',inCity?100:null,inCity?job.sourceUrl:'')],
    S:[program(atlas,job.careerId,answers.programLevel?.value??answers.education?.value,answers.major?.value,answers.school?.value)],
    R:[item(conflict?'本批报名存在明确冲突':unknown?'补充本批报名期或硬条件资料':onboarding?'报名条件有材料支持，入职前另有待办':'本批报名期和硬条件均有材料支持',conflict?25:unknown?null:onboarding?65:100,job.sourceUrl)]
  },gates);
}
