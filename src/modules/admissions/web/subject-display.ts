import type {Fact} from '../domain/simulation.ts';

// Display only. Eligibility and filtering use the original plan.
type Subjects=Pick<Fact,'category'|'subjectRequirements'>;

function remainingSubjects(p:Subjects){
  const first=p.category.slice(0,2),raw=p.subjectRequirements?.trim()||'待核';
  if(!['物理','历史'].includes(first))return raw;
  if(/^[+,]|[+,]$|[+,]{2}/.test(raw))return '待核';
  if([first,first+'+不限','不限选考','不提科目要求','不需要选考科目'].includes(raw))return '不限';
  if(raw==='思想政治必选')return '思想政治';
  if(first==='物理'&&['首选物理，再选化学','物化必选','物理,化学必选'].includes(raw))return '化学';
  const value=raw.replace(/[(](?:[23]门科目(?:考生)?均须选考方可报考|1门科目考生必须选考方可报考)[)]$/,'');
  const parts=value.split(/[+,]/);
  if(parts.every(name=>['物理','历史','化学','生物','思想政治','政治','地理'].includes(name)))
    return parts.filter(subject=>subject!==first).join('且')||'不限';
  return raw.startsWith(first+'+')?raw.slice(3).replaceAll('+','且'):raw;
}
export function shortSubject(p:Subjects){
  const remaining=remainingSubjects(p);
  if(!['物理','历史'].includes(p.category.slice(0,2)))return remaining;
  return remaining.replace('化学','化').replace('生物','生')
    .replace('思想政治','政').replace('政治','政').replace('地理','地');
}
export function subjectDescription(p:Subjects){
  const first=p.category.slice(0,2);
  return (['物理','历史'].includes(first)?'首选'+first+'，再选':'')+remainingSubjects(p);
}

// The compact label refers to the additional subjects in a first-subject track.
// Compare complete wording so two tracks with the same abbreviation never collapse.
export function subjectSummary(plans:readonly Subjects[]){
  const first=plans[0];
  if(!first)return {subject:'待核',requirement:''};
  const requirement=subjectDescription(first);
  if(plans.some(plan=>subjectDescription(plan)!==requirement))return {subject:'详见各专业',requirement:''};
  return {subject:shortSubject(first),requirement};
}
