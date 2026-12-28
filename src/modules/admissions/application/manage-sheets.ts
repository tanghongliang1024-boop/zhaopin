import type {SelectionEntry} from '../domain/major-selection.ts';
import {sheetScope,type SheetProfile} from '../domain/voluntary.ts';

type Stored=SelectionEntry&{id:string;order:number};
export type Plan=SheetProfile&{
  id:string;name:string;createdAt:string;updatedAt:string;
  entries:Record<string,Stored|null>;
};
export type PlanBook={activeId:string;plans:Record<string,Plan|null>};
export type SheetAction={kind:'new'|'copy'}|{kind:'switch';id:string}|{kind:'rename';name:string};
type Context={profile:SheetProfile;now:()=>string;id:()=>string};

export function manageSheets(book:PlanBook,current:string,op:SheetAction,context:Context){
  const fail=(error:string)=>({error,next:book});
  const {plans,activeId}=book;
  const source=Object.hasOwn(plans,current)?plans[current]:undefined;
  if((current&&source?.id!==current)||(activeId&&activeId!==current))return fail('目标志愿表已经变化，请刷新后重试。');
  if(op.kind==='switch'){
    if(!op.id||!Object.hasOwn(plans,op.id)||plans[op.id]?.id!==op.id)return fail('该志愿表已删除。');
    return {error:'',next:{...book,activeId:op.id}};
  }
  const now=context.now();
  if(op.kind==='rename'){
    if(!source)return fail('请先新建志愿表。');
    const name=op.name.trim();
    if(!name||Array.from(name).length>12)return fail('请输入 1 至 12 个字的表名称。');
    return {error:'',next:{...book,plans:{...plans,[current]:{...source,name,updatedAt:now}}}};
  }
  if(Object.values(plans).filter(Boolean).length>=30)return fail('最多可保存 30 份志愿表。');
  const copy=op.kind==='copy';
  if(copy&&!source)return fail('请先选择要复制的志愿表。');
  const scope=sheetScope(copy&&source?source:context.profile);
  const {province,year}=scope;
  if(!province||!year)return fail('请先完善高考信息。');
  const id=context.id();
  const duplicate='标识重复，未更改志愿表，请重试。';
  if(!id||id in plans)return fail(duplicate);
  const entries:Plan['entries']={};
  if(copy&&source)for(const entry of Object.values(source.entries||{})){
    if(!entry)continue;
    const key=context.id();
    if(!key||key in entries||key in source.entries)return fail(duplicate);
    entries[key]={...entry,id:key};
  }
  const name=copy&&source?Array.from(source.name).slice(0,9).join('')+'·副本':String(year)+'年模拟志愿表';
  const created={id,name,...scope,entries,createdAt:now,updatedAt:now};
  return {error:'',next:{...book,activeId:id,plans:{...plans,[id]:created}}};
}
