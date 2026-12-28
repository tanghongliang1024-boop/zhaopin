import {it, expect} from 'vitest';
import {audit,duplicate,type Fact} from '../../../src/modules/admissions/domain/simulation.ts';
import * as selection from '../../../src/modules/admissions/domain/major-selection.ts';
const hunan={province:'湖南',year:'2026'};
const base={schoolId:'whu',majorId:'',groupCode:'107',note:'招生简章'};
const economics={...base,planId:'economics',planMajor:'经济学(数智经济与管理创新班)'};
const broad={...base,planId:'group',planMajor:'经济学类'};
const law={...base,majorId:'law',planId:'law107',planMajor:'法学'};
const stored={...economics,id:'e1',note:'保留我的备注'};
const unrelated={...law,id:'e2',groupCode:'108',planId:'law108'};
const offered=[economics,broad,law];
it('以招生计划区分专业方向，兼容已精确匹配的手填条目，不合并空白意向',()=>{
  expect(duplicate([economics],broad)).toBe(false);
  expect(duplicate([economics],base)).toBe(false);
  expect(duplicate([economics],{...economics,majorId:'new'})).toBe(true);
  expect(duplicate([law],{...base,majorId:'law'})).toBe(true);
  expect(duplicate([law],{...law,planId:'another'})).toBe(false);
  expect(duplicate([unrelated],law)).toBe(false);
  expect(audit([economics,broad,base]).majorsPending).toBe(1);
  expect(audit([{...base,planId:'missing-name'}]).majorsPending).toBe(1);
});
it('专业编号保留空位，后选补位，不改变初始快照',()=>{
  const one=selection.toggleSlot([],economics.planId,6);
  const two=selection.toggleSlot(one,broad.planId,6);
  const remove=selection.toggleSlot(two,economics.planId,6);
  expect(remove).toEqual([null,'group']);
  expect(selection.toggleSlot(remove,'law107',6)).toEqual(['law107','group']);
  expect(selection.toggleSlot(remove,'group',6)).toEqual([]);
  expect(one).toEqual(['economics']);
  expect(selection.toggleSlot(['a','b','c','d','e','f'],'g',6)).toEqual(['a','b','c','d','e','f']);
});
it('一次提交按专业序号排列，保留已存标识、个人备注、其他组和被筛掉的专业',()=>{
  const hidden={...law,id:'e3'};
  const manual={...base,id:'e4'};
  const initial=[unrelated,stored,hidden,manual];
  const result=selection.editGroup(hunan,initial,[economics,broad],['group','economics'],'服从');
  expect(result.error).toBe('');
  expect(result.next).toEqual([unrelated,{...broad,adjustment:'服从'},{...stored,adjustment:'服从'},{...hidden,adjustment:'服从'},manual]);
  expect(initial).toEqual([unrelated,stored,hidden,manual]);
  expect(selection.editGroup(hunan,initial,[economics,broad],[],'').next).toEqual(initial.filter(e=>e!==stored));
});
it('拒绝跨组、丢失计划、同一计划重复、手动条目冲突和歧义来源',()=>{
  for(const [scope,picks] of [[offered,['missing']],[[economics,unrelated],['law108']],[offered,['group','group']],[[broad,broad],['group']],[[{...law,planId:''}],['']],[[{...law,schoolId:''}],['law107']]] as const){
    expect(selection.editGroup(hunan,[],scope,picks,'').error).toBeTruthy();
  }
  const manual={...base,majorId:'law',id:'m'};
  expect(selection.editGroup(hunan,[manual],offered,['law107'],'').error).toMatch(/已有|重复/);
  expect(selection.editGroup(hunan,[manual,unrelated],offered,['group'],'').next).toEqual([manual,unrelated,broad]);
  expect(selection.editGroup(hunan,[stored,{...stored,id:'dupe'}],offered,[],'').error).toBeTruthy();
});
it('湖南 2026 本科批普通志愿同组 6 个、共 45 组，包含筛选外的已保存项，非当年不套用，当年未编号方向独占志愿位',()=>{
  const six=Array.from({length:6},(_,i)=>({...broad,planId:'p'+i}));
  expect(selection.editGroup(hunan,six.slice(1),[law],['law107'],'').error).toBe('');
  expect(selection.editGroup(hunan,six,[law],['law107'],'').error).toMatch(/6/);
  const groups=Array.from({length:45},(_,i)=>({...broad,schoolId:'s'+i,planId:'p'+i}));
  expect(selection.editGroup(hunan,groups,[law],['law107'],'').error).toMatch(/45/);
  expect(selection.editGroup(hunan,groups.slice(1),[law],['law107'],'').error).toBe('');
  expect(selection.editGroup({...hunan,year:'2025'},six,[law],['law107'],'').error).toBe('');
  expect(selection.editGroup(hunan,groups,[{...law,groupCode:''}],['law107'],'').error).toMatch(/45/);
  expect(selection.editGroup(hunan,groups.slice(1),[{...law,groupCode:''}],['law107'],'').error).toBe('');
  const full=Array.from({length:200},(_,i)=>({...base,id:'m'+i,groupCode:''}));
  expect(selection.editGroup(hunan,full,[broad],['group'],'').error).toMatch(/200/);
});
const plan:Fact={type:'plan',year:2026,province:'湖南',category:'物理类',level:'major',batch:'本科批（普通）',admissionType:'中外合作办学',schoolName:'武汉大学',schoolCode:'10486',groupCode:'213',majorName:'药学(中外合作办学)',sourceId:'root-whu-plan',id:'whu-whu-plan-18-2026-da39a3-74',planCount:2,subjectRequirements:'物理+化学',text:'学制 四年'};
it('按来源和完整专业方向核对湖南代号及分段收费，不复用名称相似、其他年度或目录代码',()=>{
  const p=selection.majorFacts(plan);
  expect([p.code,p.fee,p.duration]).toEqual(['078','80000','4年']);
  expect(p.notice).toMatch(/奥克兰/);
  expect(p.notice).toMatch(/第4年/);
  expect(p.sources.map(s=>s.url).join(' ')).toContain('555edu.com');
  for(const change of [{year:2025},{province:'湖北'},{category:'历史类'},{majorName:'药学'},{groupCode:'212'},{sourceId:'other'},{id:'other'},{schoolName:'其他'},{admissionType:'普通类'},{planCount:3}]){
    const x=selection.majorFacts({...plan,majorCode:'100701H',...change});
    expect(x.code).toBe('');
    expect(x.fee).toBe('');
  }
  expect(selection.majorFacts({...plan,id:'other',duration:'5年',text:'',applicationMajorCode:'0X',tuition:'5600'})).toMatchObject({code:'0X',fee:'5600',duration:'5年'});
});
it('只采信唯一同年同省同科同校的分专业记录，不以组投档、冲突数据或跨年名额补缺',()=>{
  const last={...plan,year:2025,groupCode:'09',planCount:3};
  const admission={...last,type:'admission',minRank:1234,minScore:642};
  const rank:Fact={province:'湖南',category:'物理类',type:'rank',year:2026,score:650,count:20,cumulative:1240,batch:'普通高考'};
  const check=(rows:Fact[],points:Fact[]=[rank])=>selection.majorYear(plan,2025,rows,points,1300,645);
  expect(check([last,admission])).toEqual({year:2025,seats:3,score:642,rank:1234,gap:-66,equivalent:650,delta:5});
  expect(check([admission,admission,last,last])).toMatchObject({seats:null,score:null,rank:null});
  for(const change of [{year:2026},{province:'广东'},{category:'历史类'},{level:'group'},{admissionType:'普通类'},{majorName:'药学'},{schoolCode:'12345'},{schoolName:'其他'},{batch:'本科提前批'}]){
    expect(check([{...last,...change},{...admission,...change}])).toMatchObject({seats:null,score:null,rank:null,gap:null,equivalent:null,delta:null});
  }
  for(const points of [[rank,rank],[{...rank,isRange:true}],[{...rank,year:2025}],[{...rank,category:'历史类'}],[{...rank,cumulative:1233}],[{...rank,count:6}],[{...rank,batch:'体育类'}]]){
    expect(check([admission],points)).toMatchObject({seats:null,score:642,rank:1234,equivalent:null,delta:null});
  }
});

it('武大同校专项仅作为组内参考，校方本科批（普通）必须同时有同一组及同类型的湖南省本科首投记录',async()=>{
  const {specialPlans}=await import('../../../src/modules/admissions/domain/simulation.ts');
  const line={...plan,type:'admission',level:'group',groupCode:'317',groupName:'第317组(国家专项)',round:'第一次投档',batch:'本科批',schoolCode:'4201'};
  const offer={...plan,groupCode:'317',majorName:'专项示例',admissionType:'国家专项计划'};
  expect(specialPlans([offer],line)).toEqual([offer]);
  for(const patch of [{category:'历史类'},{batch:'提前批'},{admissionType:'高校专项计划'},{admissionType:'普通类'},{groupCode:'318'},{schoolName:'同名学院'}]){
    expect(specialPlans([{...offer,...patch}],line)).toEqual([]);
  }
});

it('组间条目穿插时只改服从不得重排，删除不前移其他保留专业，补位跟随原锚点',()=>{
  const second={...law,id:'e3',note:'法学备注'};
  const third={...broad,id:'e4'};
  const order=[stored,unrelated,second,third];
  const adjust=selection.editGroup(hunan,order,offered,['economics','law107','group'],'服从');
  expect(adjust.next.map(e=>e.id)).toEqual(['e1','e2','e3','e4']);
  expect(adjust.next[1]).toEqual(unrelated);
  expect(adjust.next[2]).toEqual({...second,adjustment:'服从'});
  const visible=[economics,broad];
  expect(selection.editGroup(hunan,order,visible,['economics','group'],'不服从').next.map(e=>e.id)).toEqual(['e1','e2','e3','e4']);
  expect(selection.editGroup(hunan,order,visible,['group'],'').next).toEqual([unrelated,second,third]);
  expect(selection.editGroup(hunan,order,visible,['group','economics'],'').next).toEqual([third,unrelated,second,stored]);
  expect(selection.editGroup(hunan,[stored,unrelated,second],offered,['economics','group','law107'],'').next)
    .toEqual([stored,unrelated,broad,second]);
});

it('筛选外的专业与手填项保留顺位，补位、仅撤下、追加均按整组编号',()=>{
  const hidden={...law,id:'e3',note:'隐藏项备注'};
  const hand={...base,id:'e4',majorId:'other'};
  const third={...broad,id:'e5'};
  const fourth={...base,planId:'new',planMajor:'新方向'};
  const visible=[economics,broad,fourth];
  const initial=[stored,unrelated,hidden,third,hand];
  const change=(ids:(string|null)[])=>selection.editGroup(hunan,initial,visible,ids,'').next;
  expect(change([null,'group'])).toEqual([unrelated,hidden,third,hand]);
  expect(change(['new','group'])).toEqual([fourth,unrelated,hidden,third,hand]);
  expect(change(['economics','group','new'])).toEqual([...initial,fourth]);
  expect(change(['new'])).toEqual([fourth,unrelated,hidden,hand]);
  expect(change([null,'new'])).toEqual([unrelated,hidden,fourth,hand]);
  expect(change(['group','new'])).toEqual([third,unrelated,hidden,fourth,hand]);
  expect(selection.groupDraft(initial,visible)).toEqual({initial:['economics','group'],positions:[1,3],others:2});
  expect(selection.groupDraft([hand,hidden,stored],visible)).toEqual({initial:['economics'],positions:[3],others:2});
});

it('显式专业序号包含重新选回的旧 ID 时，其位置仍以用户点击为准，保留隐藏项和跨组条目',()=>{
  const hidden={...law,id:'hidden',note:'原有备注'};
  const hand={...base,id:'manual',majorId:'other'};
  const third={...broad,id:'e5'};
  const replacement={...base,planId:'new',planMajor:'新方向'};
  const visible=[economics,broad,replacement];
  for(const fixed of [hidden,hand]){
    const initial=[stored,unrelated,fixed,third];
    const save=(ids:(string|null)[])=>selection.editGroup(hunan,initial,visible,ids,'','numbered');
    expect(save(['new','group','economics'])).toEqual({error:'',next:[replacement,unrelated,fixed,third,stored]});
    expect(save(['group'])).toEqual({error:'',next:[third,unrelated,fixed]});
    expect(save([null,'group'])).toEqual({error:'',next:[unrelated,fixed,third]});
    expect(save(['new','economics','group'])).toEqual({error:'',next:[replacement,unrelated,fixed,stored,third]});
    expect(save(['group','economics','new'])).toEqual({error:'',next:[third,unrelated,fixed,stored,replacement]});
    expect(save(['economics',null])).toEqual({error:'',next:[stored,unrelated,fixed]});
  }
});
