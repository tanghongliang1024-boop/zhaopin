import {planLimit,type SelectionEntry} from './major-selection.ts';
import {unitKey,sheetGroups,sheetRules,sheetScope} from './voluntary.ts';

// Reconcile only on the same account after the versioned store rejects a stale revision.
// Treat each exam profile and each ordered school group as an indivisible choice.
type Dict=Record<string,unknown>;
type Equal=(a:unknown,b:unknown)=>boolean;
type Decision={value:unknown;conflict:boolean};
const object=(v:unknown):v is Dict=>!!v&&typeof v==='object'&&!Array.isArray(v);
const field=(o:Dict,k:string)=>Object.hasOwn(o,k)?o[k]:undefined;
const choose=(value:unknown):Decision=>({value,conflict:false});
const review=(value:unknown):Decision=>({value,conflict:true});

function entry(row:unknown,id:string):row is Dict & SelectionEntry{
  return object(row)&&row.id===id&&typeof row.schoolId==='string'&&!!row.schoolId&&
    typeof row.majorId==='string'&&typeof row.note==='string'&&typeof row.groupCode==='string'&&
    (row.planId==null||typeof row.planId==='string')&&
    (row.sheetPosition==null||Number.isSafeInteger(row.sheetPosition))&&
    (row.reserve==null||typeof row.reserve==='boolean');
}
function scope(sheet:Dict){
  return sheetScope({province:String(sheet.province??''),year:String(sheet.year??''),
    batch:String(sheet.batch??'本科批'),examType:String(sheet.examType??'普通类')});
}

// Use the same stable ordering, empty-slot allocation and main/reserve split
// as the sheet. Older rows and automatically added groups may have no slot.
export function displayedUnits(sheet:Dict,entries=sheet.entries){
  if(!object(entries))return null;
  const rows:(Dict & SelectionEntry)[]=[];
  for(const [id,row] of Object.entries(entries)){
    if(row===null)continue;
    if(!entry(row,id))return null;
    rows.push(row);
  }
  rows.sort((a,b)=>(Number(a.order)||0)-(Number(b.order)||0)||String(a.id).localeCompare(String(b.id)));
  return sheetGroups(rows,!!sheetRules(scope(sheet)));
}

function positions(sheet:Dict,entries:Dict){
  const groups=displayedUnits(sheet,entries);
  return groups&&new Map(groups.map(g=>[g.key,JSON.stringify([g.reserve,g.position])]));
}

type Group={row:Dict & SelectionEntry;key:string}[];
function units(entries:Dict){
  const map=new Map<string,Group>();
  for(const [key,row] of Object.entries(entries)){
    if(row===null)continue;
    if(!entry(row,key))return null;
    const identity=unitKey(row);
    if(!map.has(identity))map.set(identity,[]);
    map.get(identity)!.push({key,row});
  }
  for(const group of map.values())group.sort((a,b)=>Number(a.row.order)-Number(b.row.order)||a.key.localeCompare(b.key));
  return map;
}

function mergeRows(sheet:Dict,before:Dict,local:Dict,remote:Dict,merged:Dict,same:Equal):Dict|null{
  // An edited group code changes the grouping key. Compare the original row
  // identity first so two moves, or a move and a deletion, cannot pass as disjoint.
  for(const id of new Set([...Object.keys(before),...Object.keys(local),...Object.keys(remote)])){
    const prior=field(before,id),left=field(local,id),right=field(remote,id);
    if(!same(left,right)&&!same(left,prior)&&!same(right,prior))return null;
  }
  const a=units(local),b=units(remote),old=units(before);
  if(!a||!b||!old)return null;
  const entries={...merged};
  for(const key of new Set([...a.keys(),...b.keys(),...old.keys()])){
    const left=a.get(key),right=b.get(key),was=old.get(key);
    if(same(was,left)||same(was,right)||same(left,right))continue;
    if(!left||!right||left.length!==right.length)return null;
    for(const [index,item] of left.entries()){
      const other=right[index]!;
      if(same(item,other))continue;
      // A generated ID is incidental only for equivalent, independently added
      // copies. Do not combine different fees, directions, notes or positions.
      if(item.key===other.key||!item.row.planId||
        [item.key,other.key].some(id=>Object.hasOwn(before,id))||
        Object.hasOwn(remote,item.key)||Object.hasOwn(local,other.key)||
        !same({...item.row,id:other.key},other.row))return null;
      delete entries[item.key];
    }
  }
  const combined=units(entries);
  if(!combined)return null;
  const occupied=new Set<string>();
  if(typeof sheet.province!=='string'||typeof sheet.year!=='string')return null;
  const prior=positions(sheet,before),assigned=positions(sheet,entries);
  if(!prior||!assigned)return null;
  for(const source of [local,remote]){
    const proposed=positions(sheet,source);
    if(!proposed)return null;
    for(const [key,position] of proposed){
      if(assigned.has(key)&&position!==prior.get(key)&&position!==assigned.get(key))return null;
    }
  }
  const profile=scope(sheet);
  const rows=[...combined.values()].flatMap(g=>g.map(x=>x.row));
  for(const group of combined.values()){
    const first=group[0]!.row;
    if(planLimit(profile,rows,first))return null;
    if(!first.sheetPosition)continue;
    const slot=JSON.stringify([!!first.reserve,first.sheetPosition]);
    if(occupied.has(slot))return null;
    occupied.add(slot);
  }
  return entries;
}

// The stored version already represents identical intent. Keep its IDs,
// timestamp and revision even when the offline device clock is ahead.
function reconciledSheet(draft:Dict,remote:Dict,same:Equal){
  const {updatedAt:localTime,...content}=draft;
  const {updatedAt:serverTime,...stored}=remote;
  if(same(content,stored))return remote;
  // Genuine edits use the latest of the two canonical UTC times emitted by the editor.
  const iso=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(v);
  if(iso(serverTime)&&iso(localTime)&&serverTime>localTime)return {...draft,updatedAt:serverTime};
  return draft;
}

function sameSheet(sheet:Dict){
  return [sheet.id,sheet.createdAt,scope(sheet)];
}
export function reconcileChoices(key:string,base:unknown,mine:unknown,theirs:unknown,combined:unknown,same:Equal):Decision{
  if(same(mine,base)||same(mine,theirs))return choose(theirs);
  // The caller supplies only newer remote revisions. Null here is an explicit
  // clear, even when the previous value was also empty.
  if(theirs===null)return review(theirs);
  if(same(theirs,base))return choose(mine);
  if(key==='gaojiu:admissions-profile:1')return review(theirs);
  if(key!=='gaojiu:admissions-plans:1')return choose(combined);
  if(!object(mine)||!object(theirs)||!object(combined)||!object(mine.plans)||!object(theirs.plans)||!object(combined.plans))return review(theirs);
  const previous=object(base)?base.activeId:undefined;
  if(!same(mine.activeId,theirs.activeId)&&!same(mine.activeId,previous)&&!same(theirs.activeId,previous))return review(theirs);
  const original=object(base)&&object(base.plans)?base.plans:{};
  const plans={...combined.plans};
  for(const id of new Set([...Object.keys(mine.plans),...Object.keys(theirs.plans)])){
    const a=field(mine.plans,id),b=field(theirs.plans,id),old=field(original,id);
    if(same(a,b)||same(a,old)||same(b,old))continue;
    const target=field(plans,id);
    if(!object(a)||!object(b)||!object(target)||!object(old)||a.id!==id||
       !same(sameSheet(a),sameSheet(b))||!same(sameSheet(a),sameSheet(old))||
       (!same(a.name,old.name)&&!same(b.name,old.name)&&!same(a.name,b.name))||
       !object(old.entries)||!object(a.entries)||!object(b.entries)||!object(target.entries))return review(theirs);
    const entries=mergeRows(target,old.entries,a.entries,b.entries,target.entries,same);
    if(!entries)return review(theirs);
    plans[id]=reconciledSheet({...target,entries},b,same);
  }
  if(Object.values(plans).filter(Boolean).length>30||
     (typeof combined.activeId==='string'&&combined.activeId&&!field(plans,combined.activeId)))return review(theirs);
  return choose({...combined,plans});
}

// A guest import has no shared revision. Existing account choices take precedence.
export function importAdmissions(key:string,account:unknown,guest:unknown){
  if(key==='gaojiu:admissions-profile:1')return account;
  if(key!=='gaojiu:admissions-plans:1')return undefined;
  if(!object(account)||!object(account.plans)||!object(guest)||!object(guest.plans))return account;
  const added=Object.entries(guest.plans).filter(([id,sheet])=>!Object.hasOwn(account.plans as Dict,id)&&object(sheet)&&sheet.id===id);
  const plans={...account.plans,...Object.fromEntries(added)};
  if(!added.length||Object.values(plans).filter(Boolean).length>30)return account;
  return {...account,plans,activeId:account.activeId||added[0]![0]};
}
