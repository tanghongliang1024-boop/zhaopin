import {duplicate,majorHistory,type Fact,type Candidate} from './simulation.ts';

import {keepPositions,sheetGroups,sheetRules,unitKey} from './voluntary.ts';

export type Adjustment=''|'服从'|'不服从';
export type SelectionEntry={
  id?:string; schoolId:string; majorId:string; groupCode:string; note:string;
  planId?:string; planMajor?:string; adjustment?:Adjustment; reserve?:boolean; sheetPosition?:number;
};
type Profile=Pick<Candidate,'year'|'province'>;
type Slots=readonly (string|null)[];
export const hunanGroup=(profile:Profile,code:string)=>profile.province==='湖南'&&profile.year==='2026'&&!!code.trim();

// Both the recommendation card and the opened group use the same filtered
// offerings. A manual duplicate remains visible, but is never a new choice.
export function majorAccess(profile:Profile,stored:readonly SelectionEntry[],scope:readonly SelectionEntry[],conflicts:ReadonlySet<string>,reason:string){
  const ids=new Set(scope.map(e=>e.planId));
  if(!reason&&scope.some(e=>conflicts.has(unitKey(e))))
    reason='招生计划已变更，原专业已保留，请先到志愿表核对。';
  if(!reason&&(ids.size!==scope.length||scope.some(e=>!e.schoolId||!e.planId)))
    reason='院校或计划未唯一对应，仅可查看，请核对原表。';
  const manual=new Set<string>();
  if(!reason){
    const notes=stored.filter(e=>!e.planId);
    for(const row of scope)if(duplicate(notes,row))manual.add(row.planId!);
    if(scope.length===manual.size)reason='本列表中的专业已手填，请到志愿表核对。';
    else if(scope[0]&&hunanGroup(profile,scope[0].groupCode)){
      const {initial,others}=groupDraft(stored,scope);
      if(!initial.length&&others>=6)reason='本组已达 6 个专业上限，请先在志愿表调整。';
    }
  }
  return {reason,manual,available:reason?0:scope.length-manual.size};
}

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

// The source may reuse a row-based plan ID after an upstream re-sort.
export function changedPlan(saved:SelectionEntry,offered:SelectionEntry){
  return !!saved.planId&&saved.planId===offered.planId&&sameGroup(saved,offered)&&
    (!saved.planMajor?.trim()||saved.planMajor.trim()!==offered.planMajor?.trim());
}

export function conflictedUnits(stored:readonly SelectionEntry[],offered:readonly SelectionEntry[]){
  // Check the full catalogue before filtering. Two live directions may share
  // a name. A retired ID with a same-name replacement needs manual review.
  const byGroup=new Map<string,SelectionEntry[]>();
  const key=(e:SelectionEntry)=>JSON.stringify([e.schoolId,(e.groupCode||'').trim()]);
  for(const row of stored){
    if(!row.planId)continue;
    const group=key(row);
    if(!byGroup.has(group))byGroup.set(group,[]);
    byGroup.get(group)!.push(row);
  }
  const conflicts=new Set<string>();
  const current=new Map<string,Set<string>>();
  const candidates:SelectionEntry[]=[];
  for(const row of offered){
    const group=key(row);
    if(!row.planId||!byGroup.has(group))continue;
    candidates.push(row);
    if(!current.has(group))current.set(group,new Set());
    current.get(group)!.add(row.planId);
  }
  for(const row of candidates){
    const group=key(row);
    const clash=byGroup.get(group)!.some(saved=>changedPlan(saved,row)||
      (!current.get(group)!.has(saved.planId!)&&!!saved.planMajor?.trim()&&saved.planMajor.trim()===row.planMajor?.trim()));
    if(clash)conflicts.add(unitKey(row));
  }
  return conflicts;
}

type ManualChange=
 | {kind:'append';entry:SelectionEntry}
 | {kind:'remove';id:string}
 | {kind:'regroup';id:string;code:string};
export function editManual(profile:Profile,stored:readonly SelectionEntry[],change:ManualChange){
  const fail=(error:string)=>({error,next:[...stored]});
  const fixed=!!sheetRules(profile);
  const adding=change.kind==='append';
  const id=adding?change.entry.id:change.id;
  const matches=stored.filter(e=>e.id===id);
  if(!id||matches.length!==(adding?0:1))return fail('该志愿已变化，请重新核对。');
  if(change.kind==='remove'){
    return {error:'',next:keepPositions(stored,stored.filter(e=>e.id!==id),fixed)};
  }
  const original=matches[0];
  const choice=adding?{...change.entry}:{...original!,groupCode:change.code.trim()};
  if(choice.planId)return fail('计划专业组由原表确定。');
  if(duplicate(stored,choice))return fail(adding?'当前方案已包含相同院校、专业和专业组，请直接编辑现有条目。':'修改后与已有志愿重复，请核对专业组代码。');

  // A new member follows the destination group, even if its row precedes
  // that group's first recorded major. A split leaves the old slot occupied.
  const groups=sheetGroups(stored,fixed);
  const target=groups.find(g=>g.key===unitKey(choice));
  const source=original&&groups.find(g=>g.key===unitKey(original));
  const place=target||source;
  if(place?.reserve)choice.reserve=true;
  else delete choice.reserve;
  if(target||source?.items.length===1)choice.sheetPosition=place!.position;
  else delete choice.sheetPosition;

  const rows=adding?[...stored,choice]:stored.map(e=>e===original?choice:e);
  const anchored=keepPositions(stored,rows,fixed);
  const error=planLimit(profile,anchored,choice);
  if(error)return fail(error);
  // Record the slot assigned to a new group without sorting interleaved rows.
  return {error:'',next:keepPositions(anchored,anchored,fixed)};
}

export function planLimit(profile:Profile,entries:readonly SelectionEntry[],target:SelectionEntry){
  const fixed=sheetRules(profile);
  const planned=fixed&&entries.every(e=>e.planId&&e.groupCode?.trim());
  if(!planned&&entries.length>200)return '单个意向方案最多整理 200 项，请建立另一个方案。';
  if(fixed){
    const groups=sheetGroups(entries,true);
    if(groups.filter(g=>!g.reserve).length>fixed.primary)return '湖南本科批普通志愿最多 45 个院校专业组。';
    if(groups.filter(g=>g.reserve).length>fixed.reserve)return '模拟备选区最多放置 10 个院校专业组。';
    if(target.groupCode?.trim()&&entries.filter(e=>sameGroup(e,target)).length>fixed.perGroup)
      return '同一院校专业组最多选择 6 个专业，请先取消一项。';
  }
  return '';
}

// Keep real group positions when a filter hides a saved major. A manual
// choice occupies its own place but is never editable from this dialog.
export function groupDraft(stored:readonly SelectionEntry[],offered:readonly SelectionEntry[]){
  const target=offered[0];
  const visible=new Map(offered.map(e=>[e.planId,e]));
  const initial:string[]=[],positions:number[]=[];
  let others=0;
  for(const e of stored){
    if(!target||!sameGroup(e,target))continue;
    if(e.planId&&visible.has(e.planId)&&!changedPlan(e,visible.get(e.planId)!)){
      initial.push(e.planId);
      positions.push(initial.length+others);
    }else if(target.groupCode)others++;
  }
  return {initial,positions,others};
}

// Only replace the visible plan IDs of one school and group. Preserve other
// directions, hand-entered choices and the original IDs/notes of retained rows.
export function editGroup(profile:Profile,stored:readonly SelectionEntry[],offered:readonly SelectionEntry[],slots:Slots,adjustment:Adjustment,layout:'ordered'|'numbered'='ordered'){
  const fail=(error:string)=>({error,next:[...stored]});
  const target=offered[0];
  const byId=new Map(offered.map(e=>[e.planId,e]));
  if(!target||byId.size!==offered.length||offered.some(e=>!e.schoolId||!e.planId?.trim()||!e.planMajor?.trim()||!sameGroup(e,target)))
    return fail('招生计划未唯一对应，请核对院校、专业和组号。');
  const ids=slots.filter((s):s is string=>s!==null);
  if(new Set(ids).size!==ids.length||ids.some(id=>!byId.has(id)))return fail('选择与当前专业组不符，请重新选择。');
  const visible=(e:SelectionEntry)=>sameGroup(e,target)&&!!e.planId&&byId.has(e.planId);
  const previous=stored.filter(visible);
  if(previous.some(e=>changedPlan(e,byId.get(e.planId)!)))return fail('招生计划已变更，原专业已保留，请核对志愿表。');
  const original=new Map(previous.map(e=>[e.planId,e]));
  if(original.size!==previous.length)return fail('已有重复计划，请先整理志愿表。');
  const kept=stored.filter(e=>!visible(e));
  const anchor=target.groupCode?stored.find(e=>sameGroup(e,target)):undefined;
  const selected=ids.map(id=>{
    const item=original.get(id)??byId.get(id)!;
    if(!anchor?.sheetPosition)return item;
    return {...item,sheetPosition:anchor.sheetPosition,...(anchor.reserve?{reserve:true}:{})};
  });
  if(selected.some(e=>duplicate(kept,e)))return fail('已有相同的手填意向，请在志愿表中核对。');
  const next:SelectionEntry[]=[];
  // Explicit slots replace the original rows in place, including across
  // hidden rows. Compact edits can also omit a row or insert before a retained
  // row without placeholders. In that case use the retained IDs as anchors.
  const retained=new Set(ids.filter(id=>original.has(id)));
  const anchored=layout==='ordered'&&!slots.includes(null)&&(
    ids.slice(previous.length).some(id=>retained.has(id))||
    (ids.length<previous.length&&ids.every(id=>retained.has(id)))
  );
  const last=[...stored].reverse().find(e=>visible(e)||(target.groupCode&&sameGroup(e,target)&&(e.planId||e.majorId)));
  let cursor=0,index=0;
  for(const entry of stored){
    if(!visible(entry))next.push(entry);
    else if(anchored){
      if(retained.has(entry.planId!)){
        while(cursor<ids.length&&!retained.has(ids[cursor]!))next.push(selected[cursor++]!);
        next.push(selected[cursor++]!);
      }
    }else if(slots[index++])next.push(selected[cursor++]!);
    if(previous.length&&entry===last){next.push(...selected.slice(cursor));cursor=selected.length}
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
