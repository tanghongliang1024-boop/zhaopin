import {describe,it,expect} from 'vitest';
import {sheetGroups,changeSheet,assignSlot,unitKey,sheetRules,sheetMatches} from '../../../src/modules/admissions/domain/voluntary.ts';
import {editManual,conflictedUnits,editGroup,planLimit,type SelectionEntry} from '../../../src/modules/admissions/domain/major-selection.ts';

const hn={province:'湖南',year:'2026',batch:'本科批',examType:'普通类'};
const row=(id:string,groupCode:string,schoolId='whu'):SelectionEntry=>({
  id,schoolId,groupCode,planId:'plan-'+id,planMajor:'方向'+id,majorId:'',note:'笔记'+id,adjustment:'服从'
});
const a=row('a','213'),b=row('b','107'),c=row('c','107'),d=row('d','107','other');
const original=Object.freeze([a,b,d,c].map(e=>Object.freeze(e)));
const keys=(rows:readonly SelectionEntry[])=>rows.map(e=>e.id);

describe('湖南按院校专业组填报',()=>{
 it('只允许省份、年份、批次和类别一致时编辑。老表按原始默认值识别，显式空值不算匹配',()=>{
  const old={province:'湖南',year:'2026'};
  expect(sheetMatches(hn,old)).toBe(true);
  for(const patch of [{year:'2029'},{province:'广东'},{batch:'专科批'},{examType:'艺术类'},{batch:''},{examType:''}])
   expect(sheetMatches({...hn,...patch},old)).toBe(false);
  expect(sheetMatches({...hn,batch:'专科批'},{...hn,batch:'专科批'})).toBe(true);
 });
 it('只有湖南普通本科批本年使用45个主位和10个模拟备选位',()=>{
  expect(sheetRules(hn)).toEqual({primary:45,reserve:10,perGroup:6});
  for(const p of [{year:'2025'},{province:'江西'},{examType:'艺术类'},{batch:'专科批'}])
    expect(sheetRules({...hn,...p})).toBeNull();
 });
 it('三项专业计两组，拆分的旧记录按首次出现顺序归组。不同学校同号分开',()=>{
  expect(sheetGroups([a,b,c],true)).toHaveLength(2);
  const groups=sheetGroups(original,true);
  expect(groups.map(g=>[g.position,g.reserve,keys(g.items)])).toEqual([[1,false,['a']],[2,false,['b','c']],[3,false,['d']]]);
  expect(keys(original)).toEqual(['a','b','d','c']);
 });
 it('无号方向和手填意向不被合并或冒充已核计划',()=>{
  const manual={id:'m',schoolId:'whu',groupCode:'',majorId:'law',note:'手填'};
  const rows=[row('e',''),row('f',''),manual,{...manual,id:'n',majorId:'eco'}];
  expect(sheetGroups(rows,true).map(g=>keys(g.items))).toEqual([['e'],['f'],['m'],['n']]);
  expect(unitKey({...b,groupCode:' 107 '})).toBe(unitKey(c));
 });
 it('整组前移保留所有成员、方向、笔记和服从，写回后可重建，不拆组',()=>{
  const r=changeSheet(original,true,{kind:'move',key:unitKey(b),to:1,reserve:false});
  expect(r.error).toBe('');
  expect(keys(r.next)).toEqual(['b','c','a','d']);
  expect(r.next[0]).toMatchObject(b); expect(r.next[1]).toMatchObject(c);
  expect(sheetGroups(r.next,true).map(g=>[g.position,keys(g.items)])).toEqual([[1,['b','c']],[2,['a']],[3,['d']]]);
 });
 it('组内调序不能跨组。撤下一项保留其他成员，撤下最后一项释放其原志愿位',()=>{
  const moved=changeSheet(original,true,{kind:'major',key:unitKey(c),id:'c',to:1});
  expect(keys(moved.next)).toEqual(['a','c','b','d']);
  const first=changeSheet(moved.next,true,{kind:'remove',key:unitKey(b),id:'b'});
  expect(keys(first.next)).toEqual(['a','c','d']);
  const last=changeSheet(first.next,true,{kind:'remove',key:unitKey(c),id:'c'});
  expect(sheetGroups(last.next,true).map(g=>[g.position,keys(g.items)])).toEqual([[1,['a']],[3,['d']]]);
 });
 it('明确区分整组移动与两个志愿对调，不能覆盖第三组',()=>{
  const out=changeSheet(original,true,{kind:'swap',key:unitKey(a),to:3,reserve:false});
  expect(keys(out.next)).toEqual(['d','b','c','a']);
  const forward=changeSheet(original,true,{kind:'move',key:unitKey(a),to:3,reserve:false});
  expect(keys(forward.next)).toEqual(['b','c','d','a']);
  const del=changeSheet(original,true,{kind:'delete',key:unitKey(b)});
  expect(keys(del.next)).toEqual(['a','d']);
 });
 it('末位、备选区、返回主表和跨区对调各自保留位置和组内顺序',()=>{
  const to=changeSheet(original,true,{kind:'move',key:unitKey(b),to:10,reserve:true});
  expect(to.error).toBe('');
  expect(sheetGroups(to.next,true).map(g=>[g.reserve,g.position,keys(g.items)])).toEqual([[false,1,['a']],[false,3,['d']],[true,10,['b','c']]]);
  const swapped=changeSheet(to.next,true,{kind:'swap',key:unitKey(a),to:10,reserve:true});
  expect(keys(swapped.next)).toEqual(['b','c','d','a']);
  const back=changeSheet(swapped.next,true,{kind:'move',key:unitKey(a),to:45,reserve:false});
  expect(sheetGroups(back.next,true).map(g=>g.position)).toEqual([1,3,45]);
 });
 it('跨组、越界、目标丢失等失败保留原始顺序和值',()=>{
  for(const op of [
   {kind:'move',key:unitKey(a),to:46,reserve:false},{kind:'move',key:unitKey(a),to:11,reserve:true},
   {kind:'swap',key:unitKey(b),to:44,reserve:false},{kind:'move',key:unitKey(a),to:0,reserve:false},
   {kind:'major',key:unitKey(b),id:'a',to:1},{kind:'remove',key:unitKey(a),id:'d'},
   {kind:'major',key:unitKey(c),id:'b',to:3},{kind:'delete',key:'unknown'}
  ] as const){
   const out=changeSheet(original,true,op);
   expect(out.error).not.toBe('');expect(out.next).toEqual(original);
  }
  expect(changeSheet(original,false,{kind:'move',key:unitKey(b),to:1,reserve:true}).error).not.toBe('');
 });
 it('恢复有洞的旧表不串位。已有位置优先，新组补首个空位，重复位置不丢记录',()=>{
  const next=[{...b,sheetPosition:4},{...a,sheetPosition:1},{...d,sheetPosition:4},c];
  expect(sheetGroups(next,true).map(g=>[g.position,keys(g.items)])).toEqual([[1,['a']],[2,['d']],[4,['b','c']]]);
  expect(sheetGroups([a,{...b,sheetPosition:1}],true).map(g=>[g.position,keys(g.items)])).toEqual([[1,['b']],[2,['a']]]);
 });
 it('指定空位添加，拒绝挤掉现有志愿，备选组追加同组专业仍留原区',()=>{
  const newRows=[a,b,c];
  const r=assignSlot([a],newRows,true,{key:unitKey(b),position:7,reserve:true});
  expect(r.error).toBe('');
  expect(r.next.slice(1).map(e=>[e.sheetPosition,e.reserve])).toEqual([[7,true],[7,true]]);
  const extra=row('extra','107');
  const updated=assignSlot(r.next,[...r.next,extra],true);
  expect(updated.next.at(-1)).toMatchObject({id:'extra',sheetPosition:7,reserve:true});
  expect(assignSlot([a],newRows,true,{key:unitKey(b),position:1,reserve:false}).error).not.toBe('');
  expect(assignSlot([a],newRows,true,{key:unitKey(a),position:9,reserve:false}).error).not.toBe('');
 });
 it('45 个主位均满时仍能新增备选。满组不能用备选突破 6 个专业限制',()=>{
  const list=Array.from({length:45},(_,i)=>row('g'+i,String(300+i)));
  const spare={...a,reserve:true,sheetPosition:1};
  expect(planLimit(hn,[...list,a],a)).toMatch(/45/);
  expect(planLimit(hn,[...list,spare],spare)).toBe('');
  const extra=Array.from({length:10},(_,i)=>({...row('r'+i,String(700+i)),reserve:true}));
  expect(planLimit(hn,[...list,...extra,spare],spare)).toMatch(/10/);
  expect(editGroup(hn,[spare],[spare,{...b,groupCode:'213'}],['plan-a','plan-b'],'服从').next[1]).toMatchObject({reserve:true,sheetPosition:1});
  const six=Array.from({length:6},(_,i)=>({...row('r'+i,'213'),reserve:true}));
  expect(planLimit(hn,[...six,a],a)).toMatch(/6/);
 });
 it('完整的 45×6 方案不被旧 200 条手填限制截断',()=>{
  const rows=Array.from({length:270},(_,i)=>row(String(i),String(100+Math.floor(i/6))));
  expect(planLimit(hn,rows,rows[269]!)).toBe('');
  expect(sheetGroups(rows,true)).toHaveLength(45);
 });
});

import {manageSheets,type PlanBook} from '../../../src/modules/admissions/application/manage-sheets.ts';
import {stepChoice} from '../../../src/modules/admissions/domain/voluntary.ts';

describe('旧清单操作和主备区归属',()=>{
 const held={...a,reserve:true,sheetPosition:10};
 const manual={id:'m',schoolId:'whu',majorId:'major-id',groupCode:'107',note:'保留手填'};
 const view=(list:readonly SelectionEntry[])=>list.map(e=>[e.id,e.groupCode,!!e.reserve,e.sheetPosition]);
 it('改到已有组以目标为准，原主备、专业、笔记和组内次序都可追溯',()=>{
  const before=[{...manual,sheetPosition:1},held];
  const merged=editManual(hn,before,{kind:'regroup',id:'m',code:'213'});
  expect(merged.error).toBe('');
  expect(view(merged.next)).toEqual([['m','213',true,10],['a','213',true,10]]);
  expect(merged.next[0]?.note).toBe('保留手填');expect(merged.next[1]?.adjustment).toBe('服从');
  expect(view(before)).toEqual([['m','107',false,1],['a','213',true,10]]);
 });
 it('续加备选继承位置。删除首项仍留原区，删除旧表首组不压缩后续组',()=>{
  const append=editManual(hn,[held,d],{kind:'append',entry:{...manual,groupCode:'213'}});
  expect(view(append.next)).toEqual([['a','213',true,10],['d','107',false,1],['m','213',true,10]]);
  expect(view(editManual(hn,append.next,{kind:'remove',id:'a'}).next)).toEqual([['d','107',false,1],['m','213',true,10]]);
  expect(view(editManual(hn,[b,a],{kind:'remove',id:'b'}).next)).toEqual([['a','213',false,2]]);
 });
 it('拆分同组到新组，原位置留给剩余专业。整组改号仍在原位',()=>{
  const first={...manual,reserve:true,sheetPosition:8};
  const split=editManual(hn,[first,a,b],{kind:'regroup',id:'m',code:'111'});
  expect(view(split.next)).toEqual([['m','111',true,1],['a','213',false,1],['b','107',true,8]]);
  const solo=editManual(hn,[first,a],{kind:'regroup',id:'m',code:'111'});
  expect(view(solo.next)).toEqual([['m','111',true,8],['a','213',false,1]]);
 });
 it('错误目标、重复专业、计划锁定、满区分拆均拒绝，历史超额仍可逐条删除',()=>{
  const list=[manual,a];
  for(const result of [editManual(hn,list,{kind:'remove',id:'gone'}),editManual(hn,list,{kind:'regroup',id:'a',code:'114'}),
   editManual(hn,list,{kind:'append',entry:{...manual,id:'duplicate'}})]){
   expect(result.error).not.toBe('');expect(result.next).toEqual(list);
  }
  const full=Array.from({length:10},(_,i)=>({...row('r'+i,String(107+i)),reserve:true,sheetPosition:i+1}));
  const old=[...full,{...manual,reserve:true,sheetPosition:1}];
  expect(editManual(hn,old,{kind:'regroup',id:'m',code:'121'}).error).toMatch(/10/);
  const oversized=[...old,{...d,reserve:true},{...a,reserve:true}];
  const reduced=editManual(hn,oversized,{kind:'remove',id:'a'});
  expect(reduced.error).toBe('');expect(reduced.next.length).toBe(oversized.length-1);
 });
});

describe('主表操作与旧清单',()=>{
 const old={id:'whu',name:'我的表',province:'湖南',year:'2026',createdAt:'then',updatedAt:'then',entries:{a:{...a,id:'a',order:0},b:{...b,id:'b',order:1},c:null}};
 const book:PlanBook={activeId:'whu',plans:{whu:old,deleted:null}};
 const setup=()=>{
   let seq=0;
   return {profile:hn,now:()=>'fixed',id:()=>'copy-'+(++seq)};
 };
 it('按当前高考信息新建空表并切换，原表保留。切回时不修改任一表',()=>{
   const result=manageSheets(book,'whu',{kind:'new'},setup());
   expect(result.error).toBe('');
   expect(result.next.activeId).toBe('copy-1');
   expect(result.next.plans['copy-1']).toMatchObject({province:'湖南',year:'2026',createdAt:'fixed',updatedAt:'fixed',entries:{}});
   expect(result.next.plans.whu).toEqual(old);
   expect(manageSheets(result.next,'copy-1',{kind:'switch',id:'whu'},setup()).next.activeId).toBe('whu');
   expect(book.activeId).toBe('whu');expect(Object.keys(book.plans)).toEqual(['whu','deleted']);
 });
 it('创建记录真实批次和类别，复制继承来源，旧表沿用原始默认，忽略当前画像',()=>{
   const config={...setup(),profile:{...hn,batch:'专科批',examType:'艺术类',score:'600'}};
   const created=manageSheets(book,'whu',{kind:'new'},config).next.plans['copy-1'];
   expect(created).toMatchObject({province:'湖南',year:'2026',batch:'专科批',examType:'艺术类'});
   expect(created).not.toHaveProperty('score');
   const legacy=manageSheets(book,'whu',{kind:'copy'},config).next.plans['copy-2'];
   expect(legacy).toMatchObject(hn);
   const saved={...book,plans:{whu:{...old,batch:'专科批',examType:'艺术类'}}};
   expect(manageSheets(saved,'whu',{kind:'copy'},setup()).next.plans['copy-1'])
    .toMatchObject({province:'湖南',year:'2026',batch:'专科批',examType:'艺术类'});
 });
 it('复制保留专业位和备注，换独立标识，删除标记不复活，不写原表',()=>{
   const copy=manageSheets(book,'whu',{kind:'copy'},setup());
   expect(copy.error).toBe('');
   const active=copy.next.plans[copy.next.activeId]!;
   expect(active.name).not.toBe(old.name);
   expect(Object.keys(active.entries)).toEqual(['copy-2','copy-3']);
   expect(active.entries['copy-3']).toEqual({...b,id:'copy-3',order:1});
   expect(active.entries['copy-2']).not.toBe(old.entries.a);
   expect(copy.next.plans.whu).toEqual(old);
 });
 it('改名限制 1–12 字，拒绝已变目标、已删除表、重复ID和超限',()=>{
   for(const name of ['   ','一二三四五六七八九十十一二']){
     const r=manageSheets(book,'whu',{kind:'rename',name},setup());
     expect(r.error).toMatch(/12/);expect(r.next).toEqual(book);
   }
   const r=manageSheets(book,'whu',{kind:'rename',name:'  新名称 '},setup());
   expect(r.next.plans.whu).toMatchObject({name:'新名称',updatedAt:'fixed',entries:old.entries});
   expect(old.name).toBe('我的表');
   expect(manageSheets(book,'bad',{kind:'copy'},setup()).error).not.toBe('');
   expect(manageSheets(book,'whu',{kind:'switch',id:'deleted'},setup()).error).not.toBe('');
   expect(manageSheets(book,'whu',{kind:'copy'},{...setup(),id:()=>'whu'}).error).not.toBe('');
   const plans={...book.plans};
   for(let i=0;i<29;i++)plans[i]={...old,id:String(i)};
   expect(manageSheets({...book,plans},'whu',{kind:'new'},setup()).error).toMatch(/30/);
 });
 it('旧清单跨组箭头移动整组，组内箭头只改变专业顺序',()=>{
   const rows=[a,b,c,d];
   expect(keys(stepChoice(rows,true,'b',-1).next)).toEqual(['b','c','a','d']);
   expect(keys(stepChoice(rows,true,'c',1).next)).toEqual(['a','d','b','c']);
   expect(keys(stepChoice(rows,true,'c',-1).next)).toEqual(['a','c','b','d']);
   expect(stepChoice(rows,true,'a',-1).error).not.toBe('');
 });
});

import {groupDraft} from '../../../src/modules/admissions/domain/major-selection.ts';
describe('同组来源行序变化 #185',()=>{
 const ref={...b,planId:'whu-whu-plan-18-2026-da39a3-17',planMajor:'经济学(数智经济与管理创新班)'};
 const reused={...ref,planMajor:'经济学类'};
 it('原表重排后同一个行号指向另一专业时不回显，不允许编辑时清掉旧项',()=>{
   expect(groupDraft([ref,c],[reused,c])).toEqual({initial:['plan-c'],positions:[2],others:1});
   for(const choices of [[],['plan-c'],[reused.planId]]){
     const result=editGroup(hn,[ref,c],[reused,c],choices,'');
     expect(result.error).toMatch(/变更|不符/);
     expect(result.next).toEqual([ref,c]);
   }
 });
 it('专业名缺失须另核。同名、其他学校和其他组保持可编辑',()=>{
   expect(editGroup(hn,[{...ref,planMajor:''}],[reused],[],'').error).not.toBe('');
   expect(editGroup(hn,[ref],[ref],[ref.planId],'').error).toBe('');
   for(const e of [{...reused,id:'other',schoolId:'other'},{...reused,id:'new',groupCode:'108'}]){
     expect(editGroup(hn,[ref],[e],[e.planId],'服从').next).toEqual([ref,e]);
   }
 });
});

it('已占用的未编号手填与编号组共享 45 个位置，旧超额允许减项',()=>{
  const rows=Array.from({length:44},(_,i)=>row(String(i),String(400+i)));
  const manual={schoolId:'x',groupCode:'',majorId:'',note:'手填',id:'manual'};
  const full=[...rows,manual];
  expect(planLimit(hn,full,manual)).toBe('');
  expect(planLimit(hn,[...full,a],a)).toMatch(/45/);
  expect(planLimit(hn,[...full,{...manual,id:'other'}],manual)).toMatch(/45/);
  expect(planLimit(hn,[...full,{...a,reserve:true}],a)).toBe('');
  expect(editGroup(hn,[...full,a,b],[a],[],'').next).toEqual([...full,b]);
  const six=Array.from({length:6},(_,i)=>row('same'+i,'107'));
  expect(planLimit(hn,[...six,{...manual,groupCode:'107',schoolId:'whu'}],b)).toMatch(/6/);
});

it('换行号的同名计划待核，不妨碍两个已核同名方向或外校及别组',()=>{
  const prior={...a,planId:'old-75',planMajor:'药学(中外合作办学)'};
  const current={...prior,planId:'current-74'};
  expect([...conflictedUnits([prior],[current])]).toEqual([unitKey(current)]);
  expect([...conflictedUnits([prior],[prior,current])]).toEqual([]);
  expect([...conflictedUnits([prior],[{...current,schoolId:'not-whu'}, {...current,groupCode:'210'}])]).toEqual([]);
  expect([...conflictedUnits([prior],[{...current,planMajor:'药学'}])]).toEqual([]);
  expect([...conflictedUnits([prior],[{...current,planId:'old-75',planMajor:'药学'}])]).toEqual([unitKey(current)]);
});
