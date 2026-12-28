import {duplicate,majorHistory,type Fact,type Candidate} from './simulation.ts';

export type Adjustment=''|'服从'|'不服从';
export type SelectionEntry={
  id?:string; schoolId:string; majorId:string; groupCode:string; note:string;
  planId?:string; planMajor?:string; adjustment?:Adjustment;
};
type Profile=Pick<Candidate,'year'|'province'>;
type Slots=readonly (string|null)[];
export const hunanGroup=(profile:Profile,code:string)=>profile.province==='湖南'&&profile.year==='2026'&&!!code.trim();

export function toggleSlot(current:Slots,key:string,limit:number){
  const slots=[...current];
  const index=slots.indexOf(key);
  if(index>=0){
    slots[index]=null;
    while(slots.at(-1)===null)slots.pop();
  }else if(slots.filter(Boolean).length<limit){
    const gap=slots.indexOf(null);
    slots[gap<0?slots.length:gap]=key;
  }
  return slots;
}

export function sameGroup(a:SelectionEntry,b:SelectionEntry){
  return a.schoolId===b.schoolId && (a.groupCode||'').trim()===(b.groupCode||'').trim();
}

export function planLimit(profile:Profile,entries:readonly SelectionEntry[],target:SelectionEntry){
  if(entries.length>200)return '单个意向方案最多整理 200 项，请建立另一个方案。';
  if(hunanGroup(profile,target.groupCode)){
    const numbered=entries.filter(e=>e.groupCode?.trim());
    const groupIds=new Set(numbered.map(e=>JSON.stringify([e.schoolId,e.groupCode.trim()])));
    if(groupIds.size>45)return '湖南本科批普通志愿最多 45 个院校专业组。';
    if(numbered.filter(e=>sameGroup(e,target)&&!!(e.majorId||e.planId)).length>6)
      return '同一院校专业组最多选择 6 个专业，请先取消一项。';
  }
  return '';
}

// Only replace the visible plan IDs of one school and group. Preserve other
// directions, hand-entered choices and the original IDs/notes of retained rows.
export function editGroup(profile:Profile,stored:readonly SelectionEntry[],offered:readonly SelectionEntry[],slots:Slots,adjustment:Adjustment){
  const fail=(error:string)=>({error,next:[...stored]});
  const target=offered[0];
  const byId=new Map(offered.map(e=>[e.planId,e]));
  if(!target||byId.size!==offered.length||offered.some(e=>!e.schoolId||!e.planId?.trim()||!e.planMajor?.trim()||!sameGroup(e,target)))
    return fail('招生计划未唯一对应，请核对院校、专业和组号。');
  const ids=slots.filter((s):s is string=>s!==null);
  if(new Set(ids).size!==ids.length||ids.some(id=>!byId.has(id)))return fail('选择与当前专业组不符，请重新选择。');
  const visible=(e:SelectionEntry)=>sameGroup(e,target)&&!!e.planId&&byId.has(e.planId);
  const previous=stored.filter(visible);
  const original=new Map(previous.map(e=>[e.planId,e]));
  if(original.size!==previous.length)return fail('已有重复计划，请先整理志愿表。');
  const kept=stored.filter(e=>!visible(e));
  const selected=ids.map(id=>original.get(id)??byId.get(id)!);
  if(selected.some(e=>duplicate(kept,e)))return fail('已有相同的手填意向，请在志愿表中核对。');
  const next:SelectionEntry[]=[];
  // Reuse retained positions so an adjustment-only edit never gathers
  // interleaved choices together. New IDs go beside their selected neighbour.
  const retained=new Set(ids.filter(id=>original.has(id)));
  let cursor=0,remaining=retained.size;
  for(const entry of stored){
    if(!visible(entry)){next.push(entry);continue}
    if(!retained.has(entry.planId!)){
      if(!retained.size&&cursor===0){next.push(...selected);cursor=selected.length}
      continue;
    }
    while(cursor<selected.length&&!original.has(ids[cursor]!))next.push(selected[cursor++]!);
    next.push(selected[cursor++]!);
    if(--remaining===0){next.push(...selected.slice(cursor));cursor=selected.length}
  }
  next.push(...selected.slice(cursor));
  const error=planLimit(profile,next,target);
  if(error&&selected.length>=previous.length)return fail(error);
  return {error:'',next:next.map(e=>{
    if(!hunanGroup(profile,target.groupCode)||!e.planId||!sameGroup(e,target))return e;
    const copy={...e};
    if(adjustment)copy.adjustment=adjustment;
    else delete copy.adjustment;
    return copy;
  })};
}

export {majorFacts} from './major-facts.ts';
const positive=(v:number|undefined)=>Number.isSafeInteger(v)&&v!>0?v!:null;

export function majorYear(plan:Fact,year:number,history:Fact[],current:Fact[],myRank:number|null,myScore:number|null){
  // Previous admissions and seats may come from different publications.
  // A changed group number alone is not a match. Never substitute group lines.
  const rows=history.filter(r=>!r.batch||!plan.batch||r.batch===plan.batch);
  const scores=majorHistory(rows,plan,year);
  const match=scores.length===1?scores[0]:undefined;
  const plans=rows.filter(r=>r.type==='plan'&&r.level==='major'&&year<plan.year&&r.year===year&&r.province===plan.province&&
    r.category===plan.category&&r.schoolName===plan.schoolName&&r.majorName===plan.majorName&&r.admissionType===plan.admissionType&&
    (!r.schoolCode||!plan.schoolCode||r.schoolCode===plan.schoolCode));
  const rank=positive(match?.minRank);
  const points=rank===null?[]:current.filter(r=>r.type==='rank'&&r.province===plan.province&&r.year===plan.year&&
    r.category===plan.category&&r.batch==='普通高考'&&!r.scoreLabel&&!r.isRange&&Number.isSafeInteger(r.score)&&
    r.score!>=0&&r.score!<=750&&positive(r.count)&&positive(r.cumulative)&&r.cumulative!>=r.count!&&
    rank<=r.cumulative!&&rank>r.cumulative!-r.count!);
  const equivalent=points.length===1?points[0]!.score!:null;
  return {year,seats:plans.length===1?positive(plans[0]!.planCount):null,score:match?.minScore??null,rank,
    gap:rank!==null&&myRank!==null?rank-myRank:null,equivalent,
    delta:equivalent!==null&&myScore!==null?Number((equivalent-myScore).toFixed(1)):null};
}
