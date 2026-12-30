import {indexMajorYears} from '../../../src/modules/admissions/domain/score-metrics.ts';
import {shortSubject,subjectDescription,subjectSummary} from '../../../src/modules/admissions/web/subject-display.ts';
import {describe,expect,it} from 'vitest';
import {majorYear} from '../../../src/modules/admissions/domain/major-selection.ts';
import {recommend,type Fact} from '../../../src/modules/admissions/domain/simulation.ts';

const base={province:'湖南',category:'物理类',year:2026};
const profile={province:'湖南',year:'2026',track:'新高考选科',subjects:['物理','化学','生物'],score:'600'};
const plan:Fact={...base,type:'plan',level:'major',batch:'本科批（普通）',groupCode:'213',
  schoolName:'武汉大学',schoolCode:'10486',majorName:'药学(中外合作办学)',admissionType:'中外合作办学',subjectRequirements:'物理+化学',planCount:2};
const line:Fact={...base,type:'admission',level:'group',batch:'本科批',groupCode:'213',schoolCode:'4201',
  schoolName:'武汉大学',groupName:'第213组(中外合作办学或国际项目)',round:'第一次投档',minScore:606};
const point=(score:number,count:number,cumulative:number,year=2026,batch='普通高考'):Fact=>
  ({...base,year,type:'rank',batch,score,count,cumulative});
const mine=point(600,493,18876),six=point(606,472,16047),high=point(653,148,2661);
const nothing={score:null,rank:null,gap:null,equivalent:null,delta:null};
const admission={...plan,type:'admission',minScore:606};
const major=(history:Fact[],current:Fact[]=[mine,six])=>majorYear(plan,2026,history,current,18876,600);
const rec=(points:Fact[],rank?:string,record=line)=>recommend({...profile,...(rank?{rank}:{})},[plan,record,...points]).items[0]!;
describe('组投档与专业录取分别计算五项，湖南省考试院 2026 物理类分段行 92/98',()=>{
  it('213 组 606 对照 600，最低位次减我的位次，等效分减我的分数',()=>{
    expect(rec([six,mine])).toMatchObject({lineRank:16047,rankDelta:-2829,
      metrics:{year:2026,score:606,rank:16047,gap:-2829,equivalent:606,delta:6}});
    expect(rec([six,mine],'18500').metrics).toMatchObject({gap:-2453,delta:6});
    expect(rec([six,mine],'1').metrics).toMatchObject({rank:16047,gap:null,equivalent:606,delta:null});
  });
  it('同分同位、靠后和低分保留零及正负方向，有明确位次不用同分末位覆盖',()=>{
    expect(rec([mine],undefined,{...line,minScore:600}).metrics).toMatchObject({gap:0,delta:0});
    expect(rec([mine,point(598,450,19871)],undefined,{...line,minScore:598}).metrics).toMatchObject({gap:995,delta:-2});
    expect(rec([six,mine],undefined,{...line,minRank:16000})).toMatchObject({lineRank:16000,metrics:{rank:16000,gap:-2876}});
  });
  it('缺线、区间、同分多行、反查重叠或来源冲突不能伪造位次和等效分',()=>{
    expect(rec([mine],undefined,{...line,groupCode:'218'}).metrics).toMatchObject(nothing);
    for(const rows of [[],[six,six],[{...six,isRange:true}],[{...six,category:'历史类'}],[{...six,year:2025}]]){
      expect(rec([mine,...rows]).metrics).toMatchObject({...nothing,score:606});
    }
    expect(rec([mine,six,point(607,300,16100)]).metrics).toMatchObject({equivalent:null,delta:null});
    expect(rec([mine,six],undefined,{...line,minRank:18876}).metrics).toMatchObject({...nothing,score:606});
  });
  it('新专业只显示当年计划；有真实同年专业录取时才补齐五项，不从组线推断',()=>{
    expect(major([line,plan])).toEqual({year:2026,seats:2,...nothing});
    expect(major([line,admission])).toEqual({year:2026,seats:2,score:606,rank:16047,gap:-2829,equivalent:606,delta:6});
    expect(major([{...admission,minRank:16020}])).toMatchObject({rank:16020,gap:-2856,equivalent:606});
    for(const patch of [{schoolCode:'4201'},{groupCode:'210'},{admissionType:'普通类'},{level:'group'},{category:'历史类'},{batch:'本科提前批'},{majorName:'药学'},{year:2024},{province:'湖北'},{minScore:800}]){
      expect(major([{...admission,...patch}])).toEqual({year:2026,seats:2,...nothing});
    }
    expect(major([admission,admission])).toMatchObject(nothing);
  });
  it('往年有专业分无位次时，只取同省同科当年分段末位，换算按目标年位次区间',()=>{
    const p={...plan,groupCode:'107',majorName:'法学',admissionType:'普通类'};
    const old={...p,year:2025,groupCode:'06',planCount:5};
    const raw={...old,type:'admission',minScore:647,planCount:8};
    const last=point(647,133,2614,2025);
    const read=(rows:Fact[],current=[high])=>majorYear(p,2025,[old,raw,...rows],current,18876,600);
    expect(read([last])).toEqual({year:2025,seats:5,score:647,rank:2614,gap:-16262,equivalent:653,delta:53});
    for(const rows of [[],[last,last],[{...last,year:2026}],[{...last,batch:'体育类'}],[{...last,isRange:true}],[{...last,category:'历史类'}],[{...last,province:'湖北'}]]){
      expect(read(rows)).toMatchObject({...nothing,score:647});
    }
    expect(read([last],[high,{...high,cumulative:4000}])).toMatchObject({rank:2614,equivalent:null,delta:null});
  });
  it('武大 020101 名称变化以同一校方专业目录码的当年唯一计划支撑，不能匹配经济学类或其他专业',()=>{
    const p={...plan,groupCode:'107',majorName:'经济学(数智经济与管理创新班)',majorCode:'020101',admissionType:'普通类'};
    const old={...p,year:2024,majorName:'经济学(数智经济与管理本硕博试验班)'};
    const raw={...old,type:'admission',majorCode:'',minScore:648,minRank:2511};
    const read=(plans:Fact[])=>majorYear(p,2024,[raw,...plans],[point(654,123,2513)],18876,600);
    expect(read([old])).toEqual({year:2024,seats:2,score:648,rank:2511,gap:-16365,equivalent:654,delta:54});
    for(const rows of [[],[old,old],[{...old,majorCode:'0201'}],[{...old,schoolCode:'12345'}],[{...old,majorName:'经济学类'}]]){
      expect(read(rows)).toMatchObject(nothing);
    }
  });
  it('中南部属本科普通类按原表核对，2024 只用全国性加分列，专项和省属不串入',()=>{
    const p={...plan,schoolName:'中南大学',schoolCode:'',majorName:'软件工程',batch:'本科批',groupCode:'107',admissionType:'普通类',planCount:28};
    const old={...p,year:2024,groupCode:'',planCount:27,batch:'',admissionType:'本科普通类'};
    const raw={...old,type:'admission',minScore:638};
    const country=point(638,180,3912,2024,'普通高考（含全国性加分）'),local=point(638,179,3945,2024,'普通高考（含全国性和地方性加分）');
    const read=(rows:Fact[],current=p)=>majorYear(current,2024,rows,[point(645,185,4009)],18876,600);
    expect(read([old,raw,country,local])).toEqual({year:2024,seats:27,score:638,rank:3912,gap:-14964,equivalent:645,delta:45});
    expect(read([old,raw,local])).toMatchObject({...nothing,score:638});
    expect(read([old,{...raw,admissionType:'国家专项计划'},country])).toMatchObject(nothing);
    expect(read([country,local,{...raw,schoolName:'某省属高校',admissionType:'普通类'}],{...p,schoolName:'某省属高校'})).toMatchObject({...nothing,score:638});
  });
});

describe('独立复审发现的冲突不得继续换算或由预设趋势覆盖',()=>{
  it('原年同一位次由不同分数覆盖即为冲突，校方单独给出的有效位次可用',()=>{
    const raw={...admission,year:2025,minScore:647,minRank:2614};
    const read=(rows:Fact[])=>majorYear(plan,2025,[raw,...rows],[high],18876,600);
    const last=point(647,133,2614,2025),wrong=point(648,133,2614,2025);
    for(const rows of [[],[last]])expect(read(rows)).toMatchObject({score:647,rank:2614,gap:-16262,equivalent:653,delta:53});
    for(const rows of [[wrong],[last,wrong]])expect(read(rows)).toMatchObject({...nothing,score:647});
    expect(majorYear(plan,2025,[{...admission,year:2025,minScore:647},last,wrong],[high],18876,600)).toMatchObject({...nothing,score:647});
  });
  it('明确不同校区、同年代号冲突不串专业，跨年招生代号可变',()=>{
    const p={...plan,majorCode:'100701',applicationMajorCode:'078',campus:'东校区'};
    const read=(r:Fact)=>majorYear(p,r.year,[r],[six],18876,600);
    for(const patch of [{campus:'西校区'},{majorCode:'080901'},{applicationMajorCode:'079'}]){
      expect(read({...admission,...patch})).toMatchObject(nothing);
    }
    expect(read({...admission,campus:'东校区',majorCode:'100701',applicationMajorCode:'078'})).toMatchObject({score:606,rank:16047});
    expect(read({...admission,year:2025,applicationMajorCode:'079',minRank:16000})).toMatchObject({score:606,rank:16000});
  });
  it('湖南普通与中外组号相同时不互借，招生类型标普通但专业明确标注中外仍核实组名',()=>{
    const normal={...plan,admissionType:'普通类',majorName:'药学'};
    const plain={...line,groupName:'第213组'};
    const read=(p:Fact,r:Fact)=>recommend(profile,[p,r,mine,six]).items[0]!.metrics;
    for(const other of [line,{...line,groupName:'第213组(国家专项)'},{...plain,batch:'本科提前批'}])
      expect(read(normal,other)).toMatchObject(nothing);
    expect(read(plan,plain)).toMatchObject(nothing);
    expect(read({...plan,admissionType:'普通类'},line)).toMatchObject({rank:16047});
    expect(read(normal,plain)).toMatchObject({rank:16047});
  });
  it('宁大 106 的固定趋势不覆盖显式冲突或组内更精确的录取位次',()=>{
    const n={...plan,schoolName:'宁夏大学',schoolCode:'10749',majorName:'建筑学',groupCode:'106',
      admissionType:'普通类',planCount:3,subjectRequirements:'不提科目要求'};
    const g={...line,schoolName:'宁夏大学',groupName:'第106组',groupCode:'106',schoolCode:'6402',minScore:548};
    const read=(minRank?:number)=>recommend(profile,[n,minRank===undefined?g:{...g,minRank},mine,point(548,650,53708),point(557,700,46000),point(551,690,51000)]).items[0]!;
    expect(read().trend?.rows[0]?.rank).toBe(53708);
    expect(read(53000)).toMatchObject({metrics:{score:548,rank:null},trend:null});
    expect(read(53650)).toMatchObject({metrics:{score:548,rank:53650},trend:null});
  });
});

it('核对过的补充专业成绩只读绑定原计划，不能串给同名其他方向、无主键计划或失效重编计划',()=>{
  const tied={...admission,referencePlanId:'one'};
  const read=(p:Fact)=>majorYear(p,2026,[tied],[six],18876,600);
  expect(read({...plan,id:'one'})).toMatchObject({score:606,rank:16047});
  expect(read({...plan,id:'two'})).toMatchObject(nothing);
  expect(read(plan)).toMatchObject(nothing);
});

it('非湖南省属的中国海洋大学 2024 年在湘 587 分用全国性加分表，不混取另一列',()=>{
  const p={...plan,schoolName:'中国海洋大学'};
  const old={...p,type:'admission',year:2024,minScore:587};
  const nation=point(587,438,19611,2024,'普通高考（含全国性加分）');
  const local=point(587,433,19712,2024,'普通高考（含全国性和地方性加分）');
  expect(majorYear(p,2024,[old,nation,local],[mine],18876,600)).toMatchObject({score:587,rank:19611,gap:735});
  expect(majorYear(p,2024,[old,local],[mine],18876,600)).toMatchObject({...nothing,score:587});
});

it('2024 桂电 591 分的校方位次落在地方列却超出全国列，保留原分并提示口径冲突',()=>{
  const g={...plan,schoolName:'桂林电子科技大学',majorName:'计算机科学与技术',admissionType:'普通类'};
  const origin=[point(591,428,17826,2024,'普通高考（含全国性加分）'),point(591,431,17928,2024,'普通高考（含全国性和地方性加分）')];
  const read=(minRank:number)=>majorYear(g,2024,[{...g,year:2024,type:'admission',minScore:591,minRank},...origin],[point(602,456,17914)],18876,600);
  expect(read(17928)).toMatchObject({...nothing,score:591,rankConflict:true});
  expect(read(17826)).toMatchObject({score:591,rank:17826,equivalent:602,delta:2});
});

describe('投档卡片和专业弹窗按首选、再选显示选科条件',()=>{
  for(const [category,subjectRequirements,short,long] of [
    ['物理类','物理,化学(2门科目考生均须选考方可报考)','化','首选物理，再选化学'],
    ['物理类','物理,化学(2门科目均须选考方可报考)','化','首选物理，再选化学'],
    ['物理类','物理,化学,生物(3门科目考生均须选考方可报考)','化且生','首选物理，再选化学且生物'],
    ['历史类','思想政治,历史(2门科目考生均须选考方可报考)','政','首选历史，再选思想政治'],
    ['物理类','物理(1门科目考生必须选考方可报考)','不限','首选物理，再选不限'],
    ['物理类','生物,地理(2门科目考生均须选考方可报考)','生且地','首选物理，再选生物且地理'],
    ['物理类','物理+化学+生物','化且生','首选物理，再选化学且生物'],
    ['物理类','物理+化学或生物','化或生','首选物理，再选化学或生物'],
    ['物理类','选考条件待核','选考条件待核','首选物理，再选选考条件待核']
  ] as const)it(subjectRequirements,()=>{
    const row={...plan,category,subjectRequirements};
    expect(shortSubject(row)).toBe(short);
    expect(subjectDescription(row)).toBe(long);
  });
});

describe('跨视图选科摘要按同一计划解释，不改动选科原文',()=>{
  for(const [category,subjectRequirements,short,full] of [
    ['物理类','物理','不限','首选物理，再选不限'],
    ['物理类','物理+化学','化','首选物理，再选化学'],
    ['物理类','物理+化学+生物','化且生','首选物理，再选化学且生物'],
    ['历史类','历史+政治','政','首选历史，再选政治'],
    ['历史类','思想政治必选','政','首选历史，再选思想政治'],
    ['物理类','思想政治必选','政','首选物理，再选思想政治'],
    ['历史类','历史','不限','首选历史，再选不限'],
    ['物理类','不提科目要求','不限','首选物理，再选不限'],
    ['物理类','    ','待核','首选物理，再选待核'],
    ['物理类',' 物理+化学 ','化','首选物理，再选化学'],
    ['物理类','物理+','待核','首选物理，再选待核'],
    ['综合改革','化学或生物','化学或生物','化学或生物']
  ] as const)it(category+' '+JSON.stringify(subjectRequirements),()=>{
    const input=Object.freeze({...plan,category,subjectRequirements});
    expect(shortSubject(input)).toBe(short);
    expect(subjectDescription(input)).toBe(full);
    expect(input.subjectRequirements).toBe(subjectRequirements);
  });
  it('同组等价要求共用简写，不能用第一项代替混合要求或未核项',()=>{
    const first={...plan,subjectRequirements:'物理+化学'};
    const other={...plan,subjectRequirements:'物理,化学(2门科目考生均须选考方可报考)'};
    expect(subjectSummary([first,other])).toEqual({subject:'化',requirement:'首选物理，再选化学'});
    for(const extra of [{...plan,subjectRequirements:'物理'},{...plan,subjectRequirements:''},
      {...plan,category:'历史类',subjectRequirements:'历史+化学'}]){
      expect(subjectSummary([first,extra])).toEqual({subject:'详见各专业',requirement:''});
      expect(subjectSummary([extra,first])).toEqual({subject:'详见各专业',requirement:''});
    }
    expect(subjectSummary([])).toEqual({subject:'待核',requirement:''});
  });
  it('要求选思想政治的不同写法可合并，不能合并到不限或缺项',()=>{
    const politics={...plan,category:'历史类',subjectRequirements:'思想政治必选'};
    const same={...politics,subjectRequirements:'思想政治,历史(2门科目考生均须选考方可报考)'};
    expect(subjectSummary([politics,same])).toEqual({subject:'政',requirement:'首选历史，再选思想政治'});
    for(const other of ['历史',''])expect(subjectSummary([politics,{...same,subjectRequirements:other}]))
      .toEqual({subject:'详见各专业',requirement:''});
  });
  it('物理类没有选科字段时提示待核',()=>{
    const item={...plan};delete item.subjectRequirements;
    expect(shortSubject(item)).toBe('待核');
    expect(subjectDescription(item)).toBe('首选物理，再选待核');
  });
});

describe('同一历史分片批量查专业',()=>{
  it('不同院校、科类、年份和模拟考生隔离，历史分段仍按省表取值',()=>{
    const prior:Fact={...admission,year:2025,minScore:599};
    const elsewhere:Fact={...prior,schoolName:'隔离校',minScore:611};
    const data=[prior,elsewhere,{...prior,category:'历史类'},{...prior,province:'湖北'},point(599,250,16047,2025)];
    const first=indexMajorYears(data,[mine,six],18876,600);
    expect(first(plan,2025)).toEqual({year:2025,seats:null,score:599,rank:16047,gap:-2829,equivalent:606,delta:6});
    expect(first({...plan,schoolName:'隔离校'},2025)).toMatchObject({score:611,rank:null,equivalent:null});
    expect(first(plan,2024)).toMatchObject(nothing);
    const second=indexMajorYears(data,[mine,six],16047,606);
    expect(second(plan,2025)).toMatchObject({rank:16047,gap:0,equivalent:606,delta:0});
    expect(first(plan,2025)).toMatchObject({rank:16047,gap:-2829,delta:6});
  });
  it('保留同校冲突、同分重复与缺失，不从其他包或院校组借用结果',()=>{
    const prior:Fact={...admission,year:2025,minScore:599};
    const row=point(599,300,16047,2025);
    expect(indexMajorYears([prior,prior,row],[mine,six],18876,600)(plan,2025)).toMatchObject(nothing);
    expect(indexMajorYears([prior,row,row],[mine,six],18876,600)(plan,2025)).toMatchObject({...nothing,score:599});
    expect(indexMajorYears([line],[mine,six],18876,600)(plan,2026)).toEqual({year:2026,seats:2,...nothing});
    expect(indexMajorYears([admission],[mine,six],18876,600)(plan,2026)).toEqual({year:2026,seats:2,score:606,rank:16047,gap:-2829,equivalent:606,delta:6});
  });
});
