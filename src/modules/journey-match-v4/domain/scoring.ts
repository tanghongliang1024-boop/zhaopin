export type Stage = 'admissions'|'study'|'jobs';
export type Mode = 'stage'|'career'|'city'|'balanced';
export const factors = ['P','C','S','R'] as const;
export type Factor = typeof factors[number];
export type Weights = Record<Factor,number>;
export interface EvidenceItem {label:string;points:number|null;weight:number;source:string}
export interface Gate {label:string;state:'met'|'unmet'|'unknown'|'na';source:string}
export interface MatchInput {weights:Weights;evidence:Record<Factor,readonly EvidenceItem[]>;gates:readonly Gate[]}
export const ruleVersion='v4.0-2026-12';
const presets:Record<Stage,Weights>={
  admissions:{P:25,C:20,S:40,R:15}, study:{P:25,C:25,S:25,R:25}, jobs:{P:45,C:25,S:15,R:15}
};
export function stageWeights(stage:Stage,mode:Mode='stage'):Weights {
  const weights={...presets[mode==='balanced'?'study':stage]};
  if(mode==='career'){weights.P+=10;weights.C-=10;}
  if(mode==='city'){weights.P-=10;weights.C+=10;}
  return weights;
}
export function scoreCandidate({weights,evidence,gates}:MatchInput) {
  if(factors.some(k=>!Number.isFinite(weights[k])||weights[k]<0||weights[k]>100) ||
    Math.abs(factors.reduce((n,k)=>n+weights[k],0)-100)>0.000001) throw new Error('四项权重须为非负数且合计 100%。');
  const values:Record<Factor,number|null>={P:null,C:null,S:null,R:null};
  const gaps:string[]=[];
  for(const k of factors){
    const items=evidence[k];
    const valid=items.length>0 && items.every(i=>i.label.trim()&&i.source.trim()&&i.points!==null&&Number.isFinite(i.points)&&i.points>=0&&i.points<=100&&Number.isFinite(i.weight)&&i.weight>0);
    const sum=items.reduce((n,i)=>n+i.weight,0);
    if(valid && Math.abs(sum-100)<0.000001) values[k]=items.reduce((n,i)=>n+(i.points??0)*i.weight,0)/100;
    else if(weights[k]>0) gaps.push(k+' 缺有来源且可核对的完整证据');
  }
  const effective=gates.map(g=>g.source.trim()?g.state:'unknown');
  const qualification=effective.includes('unmet')?'ineligible' as const:effective.includes('unknown')?'unknown' as const:'eligible' as const;
  for(const [index,state] of effective.entries()) if(state==='unknown'||state==='unmet')gaps.push(gates[index]!.label);
  const score=gaps.length||qualification!=='eligible'?null:factors.reduce((n,k)=>n+(values[k]??0)*weights[k],0)/100;
  return {score,qualification,factors:values,gaps,ruleVersion};
}
export interface HistoryLine {year:number;unit:string;kind:'major'|'group'|'school';studentRank:number|null;referenceRank:number|null;scope:string;source:string}
export function historicBand(rows:readonly HistoryLine[]):{label:string;years:number[];hitYears:number[];hits:number|null}{
  const years=[...new Set(rows.map(row=>row.year))].sort((a,b)=>b-a).slice(0,3).reverse();
  const usable=rows.filter(r=>years.includes(r.year));
  const unknown={label:'无法分层',years,hitYears:[],hits:null};
  if(years.length!==3||years.some(y=>!Number.isInteger(y))||!usable.length)return unknown;
  const first=usable[0]!;
  if(!first.unit.trim()||!first.scope.trim()||usable.some(r=>r.kind!==first.kind||r.scope!==first.scope||r.unit!==first.unit||
    !r.source.trim()||!Number.isInteger(r.studentRank)||!Number.isInteger(r.referenceRank)||(r.studentRank??0)<1||(r.referenceRank??0)<1))return unknown;
  const hitYears:number[]=[];
  for(const year of years){
    const lines=usable.filter(r=>r.year===year),record=lines[0]!;
    if(lines.some(r=>r.studentRank!==record.studentRank||r.referenceRank!==record.referenceRank))return unknown;
    if(record.studentRank!<=record.referenceRank!)hitYears.push(year);
  }
  const hits=hitYears.length;
  return {label:hits===3?'历史偏保':hits===2?'历史偏稳':'历史偏冲',years,hitYears,hits};
}
export function rankCandidates<T extends {id:string;score:number|null;qualification:string}>(rows:readonly T[]){
  const ranked=rows.filter(r=>r.qualification==='eligible'&&r.score!==null)
    .sort((a,b)=>b.score!-a.score!||(a.id<b.id?-1:a.id>b.id?1:0));
  return {ranked:ranked.map((r,i)=>({...r,tied:r.score===ranked[i-1]?.score||r.score===ranked[i+1]?.score})),
    unranked:rows.filter(r=>r.qualification!=='eligible'||r.score===null)};
}
