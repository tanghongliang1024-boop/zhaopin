import type {SelectionEntry as Entry} from './major-selection.ts';
export type SheetProfile={province:string;year:string;batch?:string;examType?:string};
// Archived sheets predate the two fields. Use the original sheet defaults
// for those records, never the visitor's newly selected batch or category.
export function sheetScope(p:SheetProfile){
  return {province:p.province,year:String(p.year),batch:p.batch??'本科批',examType:p.examType??'普通类'};
}
export function sheetMatches(p:SheetProfile,saved:SheetProfile){
  const a=sheetScope(p),b=sheetScope(saved);
  return !!p.province&&!!p.year&&!!a.batch&&!!a.examType&&a.province===b.province&&a.year===b.year&&a.batch===b.batch&&a.examType===b.examType;
}
export type Place={position:number;reserve:boolean};
export type Assignment=Place&{key:string};
export type Unit=Assignment&{items:Entry[]};
export type SheetCommand=
 | {kind:'move'|'swap';key:string;to:number;reserve:boolean}
 | {kind:'delete';key:string}
 | {kind:'remove';key:string;id:string}
 | {kind:'major';key:string;id:string;to:number};

// Reserve slots are simulation aids. They are never added to the official count.
const hunan={primary:45,reserve:10,perGroup:6} as const;
export const sheetRules=(p:SheetProfile)=>p.province==='湖南'&&String(p.year)==='2026'&&
  (!p.batch||p.batch==='本科批')&&(!p.examType||p.examType==='普通类')?hunan:null;

export function groupAdjustment(rows:readonly Entry[]){
  return rows.find(e=>e.planId&&e.adjustment)?.adjustment||'';
}

export function groupBand(bands:readonly string[]){
  return bands[0]&&bands.every(value=>value===bands[0])?bands[0]:'待核';
}

export function unitKey(e:Entry){
  const code=(e.groupCode||'').trim();
  return code&&e.schoolId?JSON.stringify([e.schoolId,code]):JSON.stringify([e.schoolId,'',e.planId||e.id||e.majorId]);
}
const limit=(fixed:boolean,reserve:boolean)=>reserve?(fixed?hunan.reserve:0):fixed?hunan.primary:200;
const compare=(a:Unit,b:Unit)=>Number(a.reserve)-Number(b.reserve)||a.position-b.position;
const valid=(value:number,maximum:number)=>Number.isSafeInteger(value)&&value>0&&value<=maximum;

// A pre-existing split group is read in first-seen order. Allocate explicit slots
// first so a newly added group cannot displace a saved choice after a deletion.
export function sheetGroups(rows:readonly Entry[],fixed:boolean):Unit[]{
  const units=new Map<string,Unit>();
  for(const item of rows){
    const key=unitKey(item);
    if(!units.has(key))units.set(key,{key,position:0,reserve:!!item.reserve,items:[]});
    units.get(key)!.items.push(item);
  }
  const occupied=[new Set<number>(),new Set<number>()] as const;
  const used=(unit:Unit)=>occupied[unit.reserve?1:0];
  for(const unit of units.values()){
    const pos=unit.items[0]!.sheetPosition??0;
    if(valid(pos,limit(fixed,unit.reserve))&&!used(unit).has(pos)){
      unit.position=pos;used(unit).add(pos);
    }
  }
  for(const unit of units.values()){
    if(unit.position)continue;
    let free=1;
    while(used(unit).has(free))free++;
    unit.position=free;used(unit).add(free);
  }
  return [...units.values()].sort(compare);
}

function ordered(units:Unit[]){
  const next=units.sort(compare).flatMap(group=>group.items.map(item=>{
    const copy={...item,sheetPosition:group.position};
    if(group.reserve)copy.reserve=true;
    else delete copy.reserve;
    return copy;
  }));
  return {error:'',next};
}

export function changeSheet(rows:readonly Entry[],fixed:boolean,cmd:SheetCommand){
  const units=sheetGroups(rows,fixed),group=units.find(g=>g.key===cmd.key);
  const fail=(error:string)=>({error,next:[...rows]});
  if(!group)return fail('志愿已变化，请重新选择。');
  if(cmd.kind==='delete')return ordered(units.filter(g=>g!==group));
  if(cmd.kind==='major'||cmd.kind==='remove'){
    const index=group.items.findIndex(e=>e.id===cmd.id);
    if(!cmd.id||index<0)return fail('专业已变化，请重新选择。');
    const [selected]=group.items.splice(index,1);
    if(cmd.kind==='major'){
      if(!valid(cmd.to,group.items.length+1))return fail('请填写有效的组内顺序。');
      group.items.splice(cmd.to-1,0,selected!);
    }
    return ordered(units);
  }
  if(!valid(cmd.to,limit(fixed,cmd.reserve)))return fail('目标位置超出可填范围。');
  const other=units.find(g=>g.position===cmd.to&&g.reserve===cmd.reserve);
  if(other===group)return fail('请选择不同的位置。');
  if(cmd.kind==='swap'||group.reserve!==cmd.reserve){
    if(other){other.position=group.position;other.reserve=group.reserve}
    else if(cmd.kind==='swap')return fail('请选择一个已填志愿进行互换。');
  }else if(other){
    const lo=Math.min(group.position,cmd.to),hi=Math.max(group.position,cmd.to);
    for(const g of units){
      if(g!==group&&g.reserve===cmd.reserve&&g.position>=lo&&g.position<=hi)
        g.position+=cmd.to<group.position?1:-1;
    }
  }
  group.position=cmd.to;group.reserve=cmd.reserve;
  return ordered(units);
}

// Editing a group's majors must not renumber neighbouring groups.
// Keep the historical physical order of interleaved manual rows.
export function keepPositions(before:readonly Entry[],rows:readonly Entry[],fixed:boolean){
  const previous=new Map(sheetGroups(before,fixed).map(g=>[g.key,g]));
  return rows.map(e=>{
    const group=previous.get(unitKey(e));
    if(!group)return e;
    const copy={...e,sheetPosition:group.position};
    if(group.reserve)copy.reserve=true;else delete copy.reserve;
    return copy;
  });
}

export function assignSlot(before:readonly Entry[],rows:readonly Entry[],fixed:boolean,slot?:Assignment){
  const prev=sheetGroups(before,fixed);
  const fail=(error:string)=>({error,next:[...before]});
  if(slot){
    if(!valid(slot.position,limit(fixed,slot.reserve)))return fail('该位置不可填。');
    if(prev.some(g=>g.key===slot.key))return fail('该组已填，请在志愿表修改原组。');
    if(!rows.some(e=>unitKey(e)===slot.key)||prev.some(g=>g.reserve===slot.reserve&&g.position===slot.position))
      return fail('该位置已变化，请重新选择。');
  }
  // Match by unit identity even if the former first major has been removed.
  const index=new Map(prev.map(g=>[g.key,g]));
  const assigned=rows.map(e=>{
    const key=unitKey(e);
    const place=slot?.key===key?slot:index.get(key);
    return place?{...e,sheetPosition:place.position,reserve:place.reserve}:e;
  });
  const groups=sheetGroups(assigned,fixed);
  if(groups.some(g=>g.position>limit(fixed,g.reserve)))
    return fail('当前志愿区已满，请调整志愿后再保存。');
  return ordered(groups);
}

export function stepChoice(rows:readonly Entry[],fixed:boolean,id:string,step:-1|1){
  const index=rows.findIndex(e=>e.id===id);
  const source=rows[index],other=rows[index+step];
  if(!source||!other)return {next:[...rows],error:'该意向已在边界。'};
  const units=sheetGroups(rows,fixed);
  const key=unitKey(source),target=units.find(u=>u.key===unitKey(other))!;
  return changeSheet(rows,fixed,target.key===key
    ?{kind:'major',key,id,to:target.items.indexOf(other)+1}
    :{kind:'swap',key,to:target.position,reserve:target.reserve});
}
