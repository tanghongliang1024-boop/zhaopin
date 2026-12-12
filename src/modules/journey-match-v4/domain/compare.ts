import {scoreCandidate,stageWeights,type Stage,type Mode,type Weights,type Gate} from './scoring';
export interface ProfileMatch {
  stage:Stage;mode?:Mode;weights?:Weights;careerSelected:boolean;careerAlignment:'direct'|'related'|'unknown';citySelected:boolean;
  cityEvidence:string;programAlignment:'certified'|'direct'|'related'|'unknown';programEvidence:string;programSource:string;
  risk:'clear'|'advisory'|'conflict'|'unknown';riskEvidence:string;careerSource:string;gates:readonly Gate[];
}
export function profileEvidence(i:Omit<ProfileMatch,'gates'|'weights'|'mode'|'stage'>){
  const evidence=(label:string,points:number|null,source:string)=>[{label,points,weight:100,source}];
  const details={P:evidence('意向职业与专业或职责',i.careerSelected?{direct:100,related:60,unknown:null}[i.careerAlignment]:null,i.careerSource),
    C:evidence('意向城市的有据产业或同职业供给',i.citySelected&&i.cityEvidence?100:null,i.cityEvidence),
    S:evidence('专业培养或有效专业认证',i.programEvidence?{certified:100,direct:85,related:60,unknown:null}[i.programAlignment]:null,i.programSource),
    R:evidence('已逐项核查的风险与偏好',i.riskEvidence?{clear:100,advisory:65,conflict:25,unknown:null}[i.risk]:null,i.riskEvidence)};
  return details;
}
export function deriveMatch(i:ProfileMatch){
  const details=profileEvidence(i);
  return {...scoreCandidate({evidence:details,weights:i.weights??stageWeights(i.stage,i.mode),gates:i.gates}),details};
}
const terms=['电气识图','设备点检','设备巡检','独立作业','教学设计','教师资格','普通话','试讲','实习','数据标注','模型评测','数据分析','质量控制','焊接','数控','Python','Java','PLC','SQL','C++','React','交接','项目实践'];
export function extractJobKeywords(requirements:readonly {id:string;quote:string;source:string}[],evidenceTerms:readonly string[]){
  const result=new Map<string,{term:string;quote:string;source:string;backed:boolean}>();
  for(const r of requirements){
    if(!r.quote.trim()||!r.source.trim())continue;
    const inQuote=[...new Set([...terms,...evidenceTerms.filter(t=>t.trim().length>=2)])].filter(t=>r.quote.includes(t));
    // A rare requirement remains available as an exact quotation even with no dictionary hit.
    for(const term of inQuote.length?inQuote:[r.quote]){
      if(!result.has(term))result.set(term,{term,quote:r.quote,source:r.source,backed:evidenceTerms.includes(term)});
    }
  }
  return [...result.values()];
}
export function changedFields(a:Readonly<Record<string,unknown>>,b:Readonly<Record<string,unknown>>){
  return [...new Set([...Object.keys(a),...Object.keys(b)])].sort().filter(k=>JSON.stringify(a[k])!==JSON.stringify(b[k])).map(key=>({key,before:a[key]??null,after:b[key]??null}));
}
const offerFields=['city','salary','benefits','shift','expires','conditions'] as const;
export function compareOffers(offers:readonly ({id:string}&Partial<Record<typeof offerFields[number],string>>)[]){
  return offerFields.map(key=>({key,values:offers.map(o=>o[key]?.trim()||'未明确')}));
}
