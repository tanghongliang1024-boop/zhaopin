import {it,expect} from 'vitest';
import {readFileSync,readdirSync} from 'node:fs';
import {majorYear} from '../../../src/modules/admissions/domain/score-metrics';
import {recommend,type Fact} from '../../../src/modules/admissions/domain/simulation';
import {collegeObservations} from '../../../src/modules/admissions/adapters/college-observations';

const p:Fact={type:'plan',level:'major',year:2026,province:'湖南',category:'物理类',schoolName:'中国地质大学（北京）',
  id:'univ-4111011415-2026-18-53',sourceId:'univ-4111011415-2026-18',majorName:'数字经济(中外合作办学)',
  admissionType:'中外合作办学',majorCode:'56',campus:'海南校区',text:'办学地点：海南校区；学费100000元/年',batch:'本科批（普通）',planCount:5};
const ranks:Fact[]=JSON.parse(readFileSync('dist/admissions-db/province-43-rank-2026-01.json','utf8')).records;
it('地大北京校方物理2仅属校内标签，不冒充湖南省组号，绝不跨校区或跨版本串取',()=>{
  const raw=collegeObservations([p]);
  const rows=raw.records(2026);
  expect(rows).toHaveLength(1);
  expect(rows[0]?.groupCode).toBeUndefined();
  expect(rows[0]?.sourceLocator).toMatch(/2026.*中外合作办学.*第 2 条.*数字经济/);
  expect(rows[0]?.sourceLocator).not.toMatch(/校方代码|020109H/);
  expect(raw.sources.find(v=>v.id===rows[0]?.sourceId)?.url).toBe('https://zhsh.cugb.edu.cn/zsw/lnfs.html');
  expect(majorYear(p,2026,rows,ranks,18876,600)).toEqual({year:2026,seats:5,score:561,rank:43122,gap:24246,equivalent:561,delta:-39});
  expect(raw.records(2025)).toEqual([]);
  expect(collegeObservations([p,p]).records(2026)).toEqual([]);
  for(const patch of [{id:'other'},{year:2027},{sourceId:'other'},{type:'admission'},{level:'group'},
    {majorName:'数字经济'},{schoolName:'中国地质大学（武汉）'},{category:'历史类'},{campus:'本部'},
    {batch:'本科提前批'},{admissionType:'普通类'},{majorCode:'57'},{text:'办学地点：北京校区'},{schoolCode:'10290'},{groupCode:'205'},{province:'江西'}])
    expect(collegeObservations([{...p,...patch}]).records(2026)).toEqual([]);
});
it('青岛农大 2026 年在湘园艺只给 472 分，以一分段取末位，不抄 468 分的组线',()=>{
  const a:Fact={...p,id:'univ-4137010435-2026-18-1',sourceId:'univ-4137010435-2026-18',
    schoolName:'青岛农业大学',majorName:'园艺（含创新实验班）',admissionType:'普通类',majorCode:'02',text:'',campus:'园艺学院',groupCode:'101',planCount:2};
  const data=collegeObservations([a]).records(2026);
  expect(data).toHaveLength(1);
  expect(data[0]?.minRank).toBeUndefined();
  expect(majorYear(a,2026,data,ranks,18876,600)).toMatchObject({score:472,rank:138685,gap:119809,equivalent:472,delta:-128});
  expect(majorYear(a,2026,[...data,...data],ranks,18876,600).score).toBeNull();
});
it('长理 208 专业校方给出 25681，位于省属 575 分段，保留校方值而不是组线的同分末位 25798',()=>{
  const a:Fact={...p,schoolName:'长沙理工大学',schoolCode:'10536',id:'pubuni-csust-plan-70d583c73fdb6ae0d9-1',
    sourceId:'pubuni-csust-plan',majorName:'电气工程及其自动化(中外合作办学)',campus:'',text:'',majorCode:'080601H',groupCode:'208',planCount:91};
  const data=collegeObservations([a]);
  const old:Fact[]=JSON.parse(readFileSync('dist/admissions-db/province-43-rank-2024-01.json','utf8')).records;
  expect(majorYear(a,2024,[...data.records(2024),...old],ranks,18876,600)).toMatchObject({score:575,rank:25681,gap:6805,equivalent:587,delta:-13});
});

it('只采用公开专业表明列的最低值，不把平均分、平均分排名、位次区间当作专业精确位次',()=>{
  const a:Fact={type:'plan',level:'major',year:2026,category:'物理类',province:'江西',schoolName:'中国矿业大学',
    majorName:'地球物理学',admissionType:'普通类',batch:'本科',majorCode:'070801',campus:'中国矿业大学',schoolCode:'10290',
    id:'pubroot-cumt-cumt-2026-江西-25',sourceId:'pubroot-cumt',planCount:2};
  expect(collegeObservations([a]).records(2026)).toEqual([]);
});
it('山东师大汉语言 2026 招生网只列最低分，不把未标明的排名写成校方提供',()=>{
  const b:Fact={type:'plan',level:'major',year:2026,category:'历史类',province:'湖南',schoolName:'山东师范大学',
    majorName:'汉语言',admissionType:'普通类',batch:'本科批（普通）',id:'univ-4137010445-2026-18-37',
    sourceId:'univ-4137010445-2026-18',planCount:1};
  const orig=(JSON.parse(readFileSync('dist/admissions-db/province-43-plan-2026-01.json','utf8')).records as Fact[]);
  const row=orig.find(r=>r.id===b.id)!;
  expect(row).toMatchObject(b);
  const current=collegeObservations([row]).records(2026);
  expect(current).toHaveLength(1);
  expect(current[0]?.minScore).toBe(545);
  expect(current[0]?.minRank).toBeUndefined();
  expect(majorYear(row,2026,current,ranks,2139,600)).toMatchObject({rank:11109,equivalent:545,delta:-55});
});

function archiveRows(code:36|42|43,kind:'plan'|'rank'|'admission',year:number){
  const dir='dist/admissions-db/';
  return readdirSync(dir).filter(s=>s.startsWith('province-'+code+'-'+kind+'-'+year+'-'))
    .flatMap(s=>JSON.parse(readFileSync(dir+s,'utf8')).records as Fact[]);
}
const hn=archiveRows(43,'plan',2026),jx=archiveRows(36,'plan',2026);
it('江西三校的 56 条分专业最低分和位次来自校方列，不用最高分、平均分或批次线',()=>{
  const data=collegeObservations(jx);
  for(const [schoolName,n,id,majorName,minScore,minRank] of [
    ['中国传媒大学',22,'univ-4111010033-2026-14-3','广告学（计算广告双学士学位实验班）',607,12377],
    ['吉林建筑大学',30,'univ-4122010191-2026-14-1','土木工程',463,127379],
    ['海南热带海洋学院',4,'univ-4146011100-2026-14-28','旅游管理(中外合作办学)',445,145711]
  ] as const){
    const list=data.records(2026).filter(r=>r.schoolName===schoolName);
    expect(list).toHaveLength(n);
    expect(list.find(r=>r.referencePlanId===id)).toMatchObject({majorName,minScore,minRank,province:'江西',category:'物理类'});
  }
});
it('广西大学计算机 109 组的专业最低分为 610，组线为 599，历年分数按湖南当年适用分段换算',()=>{
  const x=hn.find(r=>r.id==='invschool-ad1776bca89fc2ad-1')!;
  expect(x).toMatchObject({schoolName:'广西大学',majorName:'计算机科学与技术',groupCode:'109'});
  const item=recommend({province:'湖南',year:'2026',track:'新高考选科',subjects:['物理','化学','生物'],score:'600'},
    [...hn,...ranks,...archiveRows(43,'admission',2026)]).items.find(t=>t.plan.id===x.id);
  expect(item?.line).toMatchObject({schoolName:'广西大学',groupCode:'109',minScore:599});
  expect(item?.metrics).toMatchObject({score:599,rank:19372,gap:496,equivalent:599,delta:-1});
  const data=collegeObservations([x]);
  for(const [year,score,rank,gap,equivalent,delta] of [
    [2026,610,14355,-4521,610,10],[2025,599,16296,-2580,605,5],[2024,601,13821,-5055,611,11]
  ] as const){
    expect(majorYear(x,year,[...data.records(year),...archiveRows(43,'rank',year)],ranks,18876,600))
      .toMatchObject({score,rank,gap,equivalent,delta});
  }
});
it('湘潭大学数学类 2024 湖南分段含地方性加分，590 分对应 18383 名',()=>{
  const x=hn.find(r=>r.id==='xtu-plan-2026-page-41-43-10')!;
  const data=collegeObservations([x]);
  expect(majorYear(x,2024,[...data.records(2024),...archiveRows(43,'rank',2024)],ranks,18876,600))
    .toMatchObject({score:590,rank:18383,gap:-493,equivalent:601,delta:1});
});
it('北师大两校区识别 PDF 末列，赣理国际经济与贸易与珠海社科试验班分开，公费和优师不并入',()=>{
  const b=jx.find(r=>r.id==='bnu-beijing-2026-36-36-13')!;
  const z=jx.find(r=>r.id==='bnu-zhuhai-2026-36-r5')!;
  expect([b.campus,z.campus]).toEqual(['北京校区','珠海校区']);
  const data=collegeObservations([b,z]);
  const current=archiveRows(36,'rank',2026);
  for(const [year,score,rank,gap,equivalent,delta] of [[2024,623,4677,-10345,635,35],[2025,613,5438,-9584,632,32]] as const){
    const records=[...data.records(year),...archiveRows(36,'rank',year)];
    expect(majorYear(b,year,records,current,15022,600)).toMatchObject({score,rank,gap,equivalent,delta});
    expect(majorYear(z,year,records,current,15022,600).score).toBe(year===2024?null:612);
  }
  expect(collegeObservations([{...z,campus:'北京校区'}]).records(2025)).toEqual([]);
});

it('烟台交流计划只接同方向专业，普通类同名不借用，武汉理工历史中外按招生项目核',()=>{
  const h=archiveRows(42,'plan',2026);
  const whut=recommend({province:'湖南',year:'2026',track:'新高考选科',subjects:['物理','化学','生物'],score:'600'},
    [...hn,...ranks,...archiveRows(43,'admission',2026)]).items.find(v=>v.plan.id==='pubuni-whut-3384');
  expect(whut?.plan.batch).toBe('本科批');
  const data=collegeObservations([...hn.filter(v=>v.id!==whut!.plan.id),whut!.plan,...h]);
  const known=(id:string,yr:number)=>data.records(yr).find(v=>v.referencePlanId===id);
  expect(known('invschool-b23d37ef6479d4f3-5',2025)).toMatchObject({minScore:556,minRank:12119});
  expect(known('invschool-b23d37ef6479d4f3-5',2025)?.sourceLocator).toContain('中外高水平大学学生交流计划');
  expect(known('invschool-fe931ff8c7a56b7a-1',2025)).toMatchObject({minScore:512,minRank:76221});
  expect(known('invschool-fe931ff8c7a56b7a-1',2026)).toBeUndefined();
  expect(known('invschool-1c681ea88b97ed75-3',2024)).toMatchObject({minScore:528,minRank:14934});
  expect(known('pubuni-whut-3384',2024)).toMatchObject({minScore:583,minRank:21515});
});

it('跨年同名只作参考，专业计划校区或目录码变动随分数标出，不沿用另一校区的人数',()=>{
  const plans=['物理','历史'].flatMap(subject=>recommend({province:'湖南',year:'2026',track:'新高考选科',
    subjects:[subject,'化学','生物'],score:'600'},[...hn,...ranks,...archiveRows(43,'admission',2026)]).items.map(v=>v.plan));
  const data=collegeObservations(plans);
  for(const [id,year,warning] of [
    ['univ-4146010589-2026-18-55',2025,/海甸校区.*儋州校区/],
    ['univ-4121010158-2026-18-5',2025,/黑石礁校区.*大黑石校区/],
    ['univ-4137011065-2026-18-43',2024,/浮山校区.*金家岭校区/],
    ['pubuni-ncu-plan-4167c2717fba5cdee3-40',2025,/101011.*140007/],
    ['pubuni-ncu-plan-4167c2717fba5cdee3-40',2024,/101011.*140007/]
  ] as const){
    const plan=plans.find(r=>r.id===id)!;
    const rows=[...archiveRows(43,'plan',year),...archiveRows(43,'rank',year),...data.records(year)];
    const historic=majorYear(plan,year,rows,ranks,18876,600);
    expect(historic.score,id).toBeGreaterThan(0);
    expect(historic.comparisonNote).toMatch(warning);
    expect(historic.seats).toBeNull();
    expect(majorYear(plan,2026,data.records(2026),ranks,18876,600).comparisonNote).toBeUndefined();
  }
});
it('专业方向是匹配条件。同一计划 ID 和同名不能串接试验班与普通班，历史人数也按方向区分',()=>{
  const regular=hn.find(r=>r.id==='invschool-7eb980c3700ede71-11')!;
  const special=hn.find(r=>r.id==='invschool-7eb980c3700ede71-41')!;
  expect(regular.text).toBeFalsy();
  expect(special.text).toBe('招考方向 试验班');
  const broken=collegeObservations([{...regular,text:special.text!},{...special,text:''}]);
  expect(broken.records(2026)).toEqual([]);
  const data=collegeObservations([regular,special]);
  const rows=[...archiveRows(43,'plan',2025),...data.records(2025)];
  expect(majorYear(regular,2025,rows,ranks,18876,600)).toMatchObject({seats:4,score:604});
  expect(majorYear(special,2025,rows,ranks,18876,600)).toMatchObject({seats:2,score:607});
});

it('北理工 2024 可见筛选只给省份、科类与年份',()=>{
  const rows=collegeObservations([...hn,...archiveRows(42,'plan',2026),...jx]).records(2024);
  const bit=rows.filter(r=>r.schoolName==='北京理工大学');
  expect(bit).toHaveLength(4);
  expect(bit.map(r=>r.minScore).sort()).toEqual([606,612,616,617]);
  for(const row of bit){
    expect(row.sourceLocator).not.toContain('统招');
    expect(row.sourceLocator).toContain(row.majorName!);
  }
});
it('浙理工同分时按专业名定位，不能假定原表行序稳定',()=>{
  const zstu=collegeObservations(jx).records(2026).filter(r=>r.schoolName==='浙江理工大学');
  expect(zstu.length).toBeGreaterThan(1);
  expect(zstu.filter(r=>r.minScore===585).map(r=>r.sourceLocator)).toEqual(expect.arrayContaining([
    expect.stringContaining('工业设计'),expect.stringContaining('生物科学类（生物技术、生物制药）')]));
  for(const row of zstu)expect(row.sourceLocator?.replaceAll('（','(').replaceAll('）',')'))
    .toContain(row.majorName!.replaceAll('（','(').replaceAll('）',')'));
  for(const row of zstu){
    expect(row.sourceLocator).not.toMatch(/第 *\d+ *条/);
    expect(row.sourceLocator).toContain('首轮最低分');
  }
});
it('校方全称和简称须按学院、项目和年份核实，郑大不同临床学院不得跨年复用',()=>{
  const data=collegeObservations(hn);
  const fifth=(y:number)=>data.records(y).find(r=>r.referencePlanId==='hn26-near-zz-r33');
  expect(fifth(2026)).toMatchObject({minScore:606,minRank:16047});
  expect(fifth(2024)).toMatchObject({minScore:603,minRank:13129});
  expect(fifth(2025)).toBeUndefined();
  expect(fifth(2026)?.sourceLocator).toContain('第五临床医学院');
  const joint=data.records(2024).find(r=>r.referencePlanId==='invschool-7eb980c3700ede71-46');
  expect(joint).toMatchObject({minScore:574,minRank:26214});
  expect(joint?.sourceLocator).toContain('中外合办');
  expect(joint?.sourceLocator).toContain('历年分数');
});

it('山西大学两年都写太原校区仍须核对备注中的实际就读校区，只标记 2025 化学类的变动',()=>{
  const item=hn.find(p=>p.id==='univ-4114010108-2026-18-11')!;
  const source=collegeObservations([item]);
  const previous=[...archiveRows(43,'plan',2025),...source.records(2025)];
  expect(majorYear(item,2025,previous,ranks,18876,600)).toMatchObject({
    score:546,rank:47840,seats:null,scopeChanged:true,comparisonNote:expect.stringMatching(/坞城校区.*东山校区/)});
  const before=[...archiveRows(43,'plan',2024),...source.records(2024)];
  const old=majorYear(item,2024,before,ranks,18876,600);
  expect(old.score).toBeGreaterThan(0);
  expect(old.comparisonNote).toBeUndefined();
  expect(collegeObservations([{...item,text:'就读校区 坞城校区'}]).records(2025)).toEqual([]);
});

it('海南大学分年级就读安排在备注中，保留三亚崖州、保亭与五年学制，不拿旧园林名额',()=>{
  const source=collegeObservations(hn);
  for(const year of [2024,2025]){
    const rows=[...archiveRows(43,'plan',year),...source.records(year)];
    for(const suffix of [13,45,46,47,48,49,50,51,52,54,55]){
      const item=hn.find(p=>p.id==='univ-4146010589-2026-18-'+suffix)!;
      const value=majorYear(item,year,rows,ranks,18876,600);
      expect(value.score).toBeGreaterThan(0);
      if(suffix===13&&year===2025){
        // Both years explicitly list 观澜湖. The split campus applies to 2024 only.
        expect(value).toMatchObject({seats:2});
        expect(value.comparisonNote).toBeUndefined();
      }else{
        expect(value.comparisonNote).toContain('海甸校区');
        expect(value.seats).toBeNull();
      }
      if(suffix===45)expect(value.comparisonNote).toMatch(/三亚崖州湾科教园.*三亚崖州校区/);
      if(suffix===46||suffix===47)expect(value.comparisonNote).toContain('保亭热带果蔬科创基地');
      if(suffix===49)expect(value.comparisonNote).toContain('二、三、四、五年级在三亚崖州校区');
    }
  }
});

it('宁夏大学校区说明保留中卫校区第一学年与银川校区后三个学年',()=>{
  const item=hn.find(p=>p.id==='univ-4164010749-2026-18-1')!;
  const data=collegeObservations([item]);
  const prior=majorYear(item,2025,[...archiveRows(43,'plan',2025),...data.records(2025)],ranks,18876,600);
  expect(prior.score).toBeGreaterThan(0);
  expect(prior.comparisonNote).toContain('第一学年在中卫校区就读，后三个学年在银川校区就读');
  expect(prior.seats).toBeNull();
});

it('华工、兰大只按相同大类与班型参考旧年数据，不能赋给所含单专业或其他方向',()=>{
  const data=collegeObservations(hn);
  const past=(id:string,y:number)=>{
    const plan=hn.find(r=>r.id===id)!;
    return majorYear(plan,y,[...archiveRows(43,'plan',y),...archiveRows(43,'rank',y),...data.records(y)],ranks,18876,600);
  };
  expect(past('scut-hn-26-047',2025)).toMatchObject({score:639,rank:3975,gap:-14901,equivalent:645,delta:45,seats:null,
    comparisonNote:expect.stringMatching(/专业类参考.*计算机类.*所含专业/)});
  expect(past('scut-hn-26-047',2024)).toMatchObject({score:645,rank:2862,gap:-16014,equivalent:651,delta:51,seats:null});
  expect(past('scut-hn-26-035',2025)).toMatchObject({score:635,comparisonNote:expect.stringContaining('理工交叉创新班')});
  expect(past('scut-hn-26-040',2025)).toMatchObject({score:647,comparisonNote:expect.stringContaining('卓越人才班')});
  expect(past('scut-hn-26-034',2025)).toMatchObject({score:633,comparisonNote:expect.stringContaining('双学位班')});
  expect(past('hn26-near-lz-r43',2025)).toMatchObject({score:608,rank:12636,gap:-6240,equivalent:614,delta:14,seats:null,
    comparisonNote:expect.stringContaining('含基地班')});
  for(const id of ['hn26-near-lz-r3','scut-hn-26-033']){
    expect(hn.find(r=>r.id===id)).toBeDefined();
    expect(past(id,2025).score).toBeNull();
  }
  const group=hn.find(r=>r.id==='scut-hn-26-047')!;
  expect(collegeObservations([{...group,majorName:'计算机科学与技术'}]).records(2025)).toEqual([]);
  expect(data.records(2026).find(r=>r.referencePlanId===group.id)).toBeUndefined();
});
