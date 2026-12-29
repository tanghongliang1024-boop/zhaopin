import {describe,expect,it} from 'vitest';
import {programmeLookup,matchesSearch,practiceBand,professionalBand,tuition,mandatory,planTags,allows,cleanSelection,rankPriority,orderMissingLast,type Facets} from '../../../src/modules/admissions/domain/plan-filters.ts';
import type {Fact} from '../../../src/modules/admissions/domain/simulation.ts';

import {resolveSchool} from '../../../src/modules/admissions/adapters/school-filters.ts';
const p:Fact={type:'plan',year:2026,category:'物理类',province:'湖南',schoolName:'样本大学',schoolCode:'4201',groupCode:'213',majorName:'计算机科学与技术',id:'item'};
const cs={name:'计算机科学与技术',code:'080901',discipline:'工学',category:'计算机类',keywords:['计算机','信息技术'],levelLabel:'普通本科'};
const catalogue=[cs,{...cs,name:'软件工程',code:'080902',keywords:['软件']},{...cs,levelLabel:'职业本科',discipline:'另一门类'}];
const resolve=programmeLookup(catalogue);
describe('#295 筛选依据不会改选中专业身份',()=>{
 it('只用本科目录，同名职业本科不冲掉本科',()=>expect(resolve(p)).toMatchObject({discipline:'工学',category:'计算机类',keywords:['计算机','信息技术']}))
 it.each(['计算机科学与技术(中外合作办学)','计算机科学与技术（中外合作办学）（邓迪国际学院）','计算机科学与技术(中外合作办学)（校本部）','计算机科学与技术（人工智能方向）'])('%s 可按门类及职业关键词找到，专业方向仍保留',majorName=>{
   const plan={...p,majorName};expect(resolve(plan)).toMatchObject({discipline:'工学',category:'计算机类',keywords:['计算机','信息技术']});expect(plan).toEqual({...p,majorName});
 });
 it.each(['计算机科学与技术及应用','计算机科学与技术+软件工程','计算机科学与技术（合作）另一个专业','计算机科学与技术(未闭合','实验班（含计算机科学与技术）'])('%s 不能用包含或任意前缀当专业',majorName=>{
   expect(resolve({...p,majorName})).toBeUndefined();
 });
 it('学校的体检标记和中外合作专业代码可分类；不识别未知字符',()=>{
   expect(resolve({...p,majorName:'▲计算机科学与技术（邓迪国际学院）',majorCode:'079'})).toMatchObject({discipline:'工学'});
   expect(resolve({...p,majorName:'计算机科学与技术(中外合作办学)',majorCode:'080901H'})).toMatchObject({discipline:'工学'});
   expect(resolve({...p,majorName:'甲计算机科学与技术'})).toBeUndefined();
 });
 it('同名歧义或明确不同专业代码不猜',()=>{
   expect(programmeLookup([...catalogue,{...cs,code:'909090'}])(p)).toBeUndefined();
   expect(resolve({...p,majorCode:'080902',majorName:'计算机科学与技术(中外合作办学)'})).toBeUndefined();
 });
 it('按专业类只识别门类，不带入单个方向的就业标签',()=>{
   expect(resolve({...p,majorName:'计算机类（含软件工程）'})).toEqual({discipline:'工学',category:'计算机类',keywords:[]});
 });
 it('院校按有依据的名单与办学属性筛选，不按主管部门猜办学性质',()=>{
   const csu=resolveSchool({name:'中南大学',code:'4143010533',province:'湖南',supervisor:'教育部',ownership:'未标注'});
   expect(csu.ownership).toBe('公办');expect(csu.features).toEqual(expect.arrayContaining(['985','211','双一流']));
   expect(csu.category).toBe('综合类');
   const u=resolveSchool({name:'未核验大学',supervisor:'教育部',ownership:'未标注'});
   expect(u.ownership).toBe('');expect(u.features).not.toContain('985');
 });
});
describe('#325 卡片标题检索',()=>{
 const listed={schoolTitle:'样本大学中外合作',caption:'样本大学中外合作 [213 组]'};
 it.each(['样本大学中外合作','样本大学 中外合作','样本大学中外合作 [213 组]','样本大学中外合作 [第213 专业组]','冲样本大学中外合作 [213 组]','样本大学中外合作【２１３组】'])('%s 不丢失同一计划',q=>{
   expect(matchesSearch(p,'院校',q,listed)).toBe(true);
   expect(matchesSearch(p,'院校',q)).toBe(false);
   expect(matchesSearch(p,'专业',q,listed)).toBe(false);
 });
 it('仍保留原始校名精确组号和范围隔离',()=>{
   expect(matchesSearch(p,'院校','样本大学',listed)).toBe(true);
   expect(matchesSearch(p,'院校','样本大学 [213 组]')).toBe(true);
   expect(matchesSearch(p,'院校','样本大学中外合作 13组',listed)).toBe(false);
   expect(matchesSearch(p,'院校','样本大学中外合作 [4201 组]',listed)).toBe(false);
   expect(matchesSearch(p,'院校','样本大学中外合作 [216 组]',listed)).toBe(false);
   expect(matchesSearch(p,'院校','样本大学国家专项 [213 组]',listed)).toBe(false);
   expect(matchesSearch(p,'院校','高风险样本大学中外合作',listed)).toBe(false);
 });
 it('学校标题中的专项计划和参考组号可以整体查询',()=>{
   const special={schoolTitle:'样本大学国家专项',caption:'样本大学国家专项 [参考 Y02 组]'};
   expect(matchesSearch({...p,groupCode:'Y02'},'院校',special.caption,special)).toBe(true);
   expect(matchesSearch({...p,groupCode:'Y02'},'院校','样本大学国家专项 [参考 Y03 组]',special)).toBe(false);
 });
});
describe('#296 检索和条件恢复',()=>{
 it.each(['样本大学 213','4201 213','4201 第213组','样本大学【213组】','４２０１','  样本 大学  '])('院校查询 %s',q=>expect(matchesSearch(p,'院校',q)).toBe(true));
 it('院校代码、专业代码和组号分开，数字不做模糊后缀或计划 ID 匹配',()=>{
   expect(matchesSearch({...p,schoolCode:'10486'},'院校','4201 213',{schoolCode:'4201'})).toBe(true);
   expect(matchesSearch({...p,majorCode:'A119'},'院校','119')).toBe(false);
   expect(matchesSearch(p,'院校','13')).toBe(false);
   expect(matchesSearch(p,'院校','4201 216')).toBe(false);
   expect(matchesSearch(p,'院校','计算机')).toBe(false);
   expect(matchesSearch({...p,majorName:'计算机科学与技术（中外合作办学）'},'专业','计算机科学与技术(中外合作办学)')).toBe(true);
   expect(matchesSearch({...p,majorCode:'080901'},'专业','080901')).toBe(true);
   expect(matchesSearch(p,'专业','样本')).toBe(false);
 });
 it('丢弃未知键和畸形对象，保留同名地区的完整定位，不共享引用',()=>{
   const x={cities:['湖南|长沙市','湖南|长沙市',false,{},''],intentMajors:['法学'],foreign:'yes',maxFee:'-1',regions:'北京'};
   const y=cleanSelection(x);x.intentMajors.push('经济学');
   expect(y).toEqual({cities:['湖南|长沙市'],intentMajors:['法学']});expect(cleanSelection(null)).toEqual({});
 });
});
describe('#297 分档和排序',()=>{
 it.each([[null,'待核'],[-21,'高风险'],[-20,'冲'],[-1,'冲'],[0,'稳'],[9,'稳'],[10,'保']] as const)('演练差值 %s 的边界',(delta,label)=>expect(practiceBand(delta)).toBe(label));
 it('专业分采用本年实录，未知及冲突不借组线',()=>{
  expect(professionalBand(600,{score:610})).toBe('冲');expect(professionalBand(600,{score:599})).toBe('稳');
  expect(professionalBand(600,{score:null})).toBe('待核');expect(professionalBand(null,{score:603})).toBe('待核');
  expect(professionalBand(600,{score:602,rankConflict:true})).toBe('待核');
 });
 it.each([-1,751,Infinity,NaN])('预估分 %s 不在有效范围时不分档',s=>{
   expect(professionalBand(s,{score:600})).toBe('待核');
   expect(professionalBand(600,{score:s})).toBe('待核');
 });
 it('去年同位次参考优先包含同位，未知靠后，升降序未知均在末尾',()=>{
   expect([21300,18876,18875,null].map(r=>rankPriority(18876,r))).toEqual([0,0,1,null]);expect(rankPriority(null,120)).toBeNull();
   for(const asc of [true,false])expect([null,2,null,1].sort((a,b)=>orderMissingLast(a,b,asc))).toEqual(asc?[1,2,null,null]:[2,1,null,null]);
 });
});
describe('#298 多维筛选',()=>{
 it.each([['5000',5000],['5,000元/年',5000],['每学年 5000 元',5000],['免学费',0],['待定',null],['5000-8000',null],['第一年5000元',null],['100美元',null],['1.2万',null],['0',null],['',null]] as const)('年学费 %s 不猜区间、币种和未定值',(fee,n)=>expect(tuition(fee)).toBe(n));
 it('只把每门都明确必选的再选科目作为限制',()=>{
   expect(mandatory('物理+化学+生物')).toEqual(['化学','生物']);
   expect(mandatory('物化必选')).toEqual(['化学']);expect(mandatory('思想政治必选')).toEqual(['思想政治']);
   expect(mandatory('物理,化学(2门科目考生均须选考方可报考)')).toEqual(['化学']);
   expect(mandatory('首选物理，再选化学')).toEqual(['化学']);
   for(const v of ['物理,化学(2门任选1门)','化学或生物','不限','物理+不限'])expect(mandatory(v)).toEqual([]);
 });
 it('条件只能由明确说明识别，语种不限不当限制，不能把师范校当师范专业',()=>{
   expect(planTags({...p,majorName:'数学（非师范）'},'普通类','不限色弱、不限色盲')).toEqual(['普通类']);
   expect(planTags({...p,schoolName:'测试师范大学',text:'不限制外语语种'},'普通类','')).toEqual(['普通类']);
   expect(planTags({...p,majorName:'化学（师范）'},'普通类','色盲色弱不予录取，只招英语语种考生')).toEqual(expect.arrayContaining(['师范','色盲','色弱','语种要求']));
 });
 const i:Facets={region:'湖南',city:'湖南|长沙市',owner:'公办',features:['985','211'],supervisor:'教育部',level:'本科',schoolCategory:'综合类',discipline:'工学',category:'计算机类',major:'软件工程',jobs:['软件','开发'],tags:['普通类','色弱'],subjects:['化学'],fee:5000};
 it('同类择一、跨类同时满足，意向和地区可叠加',()=>{
   expect(allows(i,{regions:['湖南','湖北'],intentCities:['湖南|长沙市'],disciplines:['工学','法学'],jobs:['开发'],maxFee:'5000'})).toBe(true);
   expect(allows(i,{regions:['湖北'],intentCities:['湖南|长沙市']})).toBe(false);
   expect(allows(i,{cities:['湖北|长沙市']})).toBe(false);expect(allows(i,{cities:['湖南|长沙市'],regions:['湖北']})).toBe(true);
   expect(allows(i,{features:['强基计划']})).toBe(false);expect(allows(i,{features:['211','强基计划']})).toBe(true);
   expect(allows(i,{disciplines:['工学'],intentMajors:['法学']})).toBe(false);
 });
 it('职业、行业及关键词可叠加，未关联的院校专业不默认符合',()=>{
   const x={...i,careers:[{role:'软件开发',industry:'软件和信息技术服务业'},{role:'数据分析',industry:'互联网服务'}]};
   expect(allows(x,{roles:['软件开发'],industries:['互联网服务']})).toBe(false);
   expect(allows(x,{roles:['软件开发'],industries:['软件和信息技术服务业'],jobs:['软件']})).toBe(true);
   expect(allows(x,{roles:['软件测试']})).toBe(false);
   expect(allows(i,{industries:['软件和信息技术服务业']})).toBe(false);
 });
 it('限制项同时满足，排除优先，学费边界和未知值',()=>{
   expect(allows(i,{subjects:['化学','生物']})).toBe(false);expect(allows(i,{include:['普通类'],exclude:['色弱']})).toBe(false);
   expect(allows(i,{minFee:'5000',maxFee:'5000'})).toBe(true);expect(allows(i,{minFee:'5001'})).toBe(false);
   expect(allows({...i,fee:null},{maxFee:'30000'})).toBe(false);expect(allows({...i,owner:''},{owners:['公办']})).toBe(false);
 });
});

describe('#308 来源中的招生限制只认明确记载',()=>{
 it.each([
  ['色弱、色盲不录。入学后第一外语为英语。',['色盲','色弱']],
  ['章程第十四条规定色弱、色盲和规定颜色识别不符者不能录取。',['色盲','色弱']],
  ['无色盲、色弱，在银川校区就读',['色盲','色弱']],
  ['不录色盲及章程所列单色识别不全者',['色盲']],
  ['外语语种不限，不招收色弱、色盲考生',['色盲','色弱']],
  ['不招色盲，色弱不受限制',['色盲']],
  ['轻度色觉异常（俗称色弱）不予录取',['色弱']],
  ['不限制色弱，无色盲要求。体检详见章程。',[]],
  ['不招复读生，色盲色弱请查章程',[]],
  ['招考方向 师范类。数学科学学院。普通类。是否口试 否',['师范']],
  ['招考方向 非师范类。文学与新闻传播学院(师范教育学院)；包含专业 北京师范大学联合培养。',[]],
  ['高考应试外语语种须为英语',['语种要求']],
  ['外语语种：英语',['语种要求']],
  ['外语语种 英语',['语种要求']],
  ['日语专业要求外语语种为日语或英语，日语或英语单科成绩不低于75分',['语种要求']],
  ['限英语语种考生',['语种要求']],
  ['只招英语考生',['语种要求']],
  ['入学后第一外语为英语。须修英语课程。英语成绩不低于100分。非英语语种考生慎报。',[]],
  ['外语要求：语种不限，建议英语语种考生报考。只招有专业志愿的考生，外语教学为英语。',[]],
  ['未限制外语语种。部分课程以英语授课，建议英语语种考生报考。',[]],
  ['外语要求：英语单科成绩不低于120分。',[]],
 ] as const)('%s', (text,tags)=>expect(planTags({...p,text},'普通类','')).toEqual(['普通类',...tags]));
});
