import {factors,type Weights} from '../../journey-match-v4';
import type {StagePreference,StageMatch} from '../application/stage-matching';
import {esc,facts,field,link,note,save,select,str} from './html';
const names={P:'岗位',C:'城市',S:'院校专业',R:'风险'};
export function readStagePreference(form:FormData):StagePreference {
  const mode=str(form,'mode');
  if(mode==='stage'||mode==='career'||mode==='city'||mode==='balanced')return {mode};
  const weights=Object.fromEntries(factors.map(f=>[f,Number(str(form,f)||NaN)])) as Weights;
  if(mode!=='custom'||factors.some(f=>!Number.isFinite(weights[f])||weights[f]<0)||factors.reduce((sum,f)=>sum+weights[f],0)!==100)throw Error('四项权重须非负且合计 100%。');
  return {mode,custom:weights};
}
export function stageResult(phase:'study'|'career',match:StageMatch,preference:StagePreference,context='') {
  const qualification=match.qualification==='ineligible'?'不满足本批报名条件':match.qualification==='unknown'?'本批报名条件待核实':'所列报名条件有材料支持';
  const details=factors.map(f=>'<h4>'+names[f]+' · '+match.weights[f]+'%</h4>'+facts([['分项',match.factors[f]??'待补资料']])+match.evidence[f].map(e=>'<p>'+esc(e.label)+' '+link(e.source,'查阅依据')+'</p>').join('')).join('');
  const total=match.score??(match.qualification==='ineligible'?'报名条件不符，不参与评分':'资料不足，暂无总分');
  return '<section class="item"><h3>'+(phase==='study'?'在校准备度':'毕业岗位适配')+'</h3>'+(context?note(context):'')+facts([['匹配总分',total],['权重版本',match.version],['证据规则版本',match.ruleVersion]])+
    note(phase==='study'?'按本学期目标、本人材料和任务进度诊断。执业资格须另行核验。':qualification)+
    '<details><summary>查看四项依据、缺口与权重</summary>'+details+match.gaps.map(note).join('')+'<form data-form="stage-weights">'+select('mode','阶段匹配权重',[['stage','阶段预设'],['career','岗位优先'],['city','城市优先'],['balanced','均衡'],['custom','自定义']],preference.mode)+factors.map(f=>field(f,names[f]+'自定义权重',match.weights[f],'number')).join('')+save('应用匹配权重')+'</form></details></section>';
}
