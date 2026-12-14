import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {it,expect} from 'vitest';
import type {PlanRow} from '../../scripts/test/business/admissions-screening';
import {majorCodeLookup} from '../../src/modules/admissions/domain/major-query';

const read=(path:string)=>JSON.parse(readFileSync('dist/admissions-db/'+path,'utf8'));
const manifest=read('manifest.json');
const context={window:{} as {GaojiuAdmissionsData:{majors:{name:string,level:string,code:string}[],schools:{name:string,level:string}[]}}};
runInNewContext(readFileSync('dist/admissions-data.js','utf8'),context);
const {schools,majors}=context.window.GaojiuAdmissionsData;
const lookup=majorCodeLookup(majors,schools);
type Row=PlanRow&{sourceLocator?:string};
const byName=new Map<string,Row[]>();
for(const p of manifest.provinces)for(const f of p.files)if(f.type==='plan'){
 for(const r of read(f.file).records){
  const a=byName.get(r.schoolName)??[];
  a.push(r);byName.set(r.schoolName,a);
 }
}
const total=(a:Row[])=>a.reduce((n,r)=>n+r.planCount!,0);
function rows(name:string,year:number,hash:string){
 const source=manifest.sources.filter((s:{sha256?:string})=>s.sha256?.startsWith(hash));
 expect(source).toHaveLength(1);
 const a=(byName.get(name)??[]).filter(r=>r.year===year&&r.sourceId===source[0].id);
 expect(a.length).toBeGreaterThan(0);
 expect(a.every(r=>r.category&&r.province&&r.sourceLocator&&r.majorName&&r.planCount!>0)).toBe(true);
 return a;
}
it('太原卫生 2026 原表普通批与对口升学分开，护理专业去向明确',()=>{
 const a=rows('太原卫生职业学院',2026,'c1c28bac85e1af0b');
 expect(a).toHaveLength(13);
 expect(total(a)).toBe(1000);
 expect(a.every(r=>r.province==='山西'&&r.educationLevel==='专科')).toBe(true);
 for(const r of a){
  const direct=r.category==='单独考试';
  expect(r.batch).toBe(direct?'对口升学专科（高职）批':'普通专科（高职）批');
  expect(r.subjectRequirements).toBe(direct?'不需要选考科目':'不提科目要求');
 }
 for(const [name,code,alias,history,physics,single] of [
  ['护理','520201','01',150,200,100],['智慧健康养老服务与管理','590302','02',20,30,50],
  ['眼视光技术','520901','03',45,55,0],['药学','520301','04',70,80,50],['中医康复技术','520416','05',70,80,0]
 ] as const){
  const match=a.filter(r=>r.majorName===name);
  expect(match.every(r=>r.majorCode===code&&r.universityMajorCode===alias&&lookup(r)===code)).toBe(true);
  expect(total(match.filter(r=>r.category==='历史类'))).toBe(history);
  expect(total(match.filter(r=>r.category==='物理类'))).toBe(physics);
  expect(total(match.filter(r=>r.category==='单独考试'&&r.admissionType==='对口升学'))).toBe(single);
 }
});
it('忻州现代康养 2026 简章第7页两表同专业，保留五行不分科对口计划',()=>{
 const a=rows('忻州现代康养职业学院',2026,'90391b8f616a9eff');
 expect(a).toHaveLength(15);
 expect(total(a)).toBe(500);
 expect(a.every(r=>r.province==='山西'&&r.sourceLocator?.startsWith('PDF第7页')&&lookup(r)===r.majorCode)).toBe(true);
 const normal=a.filter(r=>r.batch==='普通专科（高职）批');
 expect(total(normal)).toBe(350);
 for(const [name,history,physics] of [['中药学',40,45],['中医养生保健',40,45],['药膳与食疗',20,20],['中医康复技术',50,50],['森林生态旅游与康养',20,20]] as const){
  const codes:Record<string,string>={'中药学':'520410','中医养生保健':'520417','药膳与食疗':'520418','中医康复技术':'520416','森林生态旅游与康养':'410210'};
  expect(a.filter(r=>r.majorName===name).map(r=>r.majorCode)).toEqual(Array(3).fill(codes[name]));
  const local=normal.filter(r=>r.majorName===name);
  expect(local.find(r=>r.category==='历史类')?.planCount).toBe(history);
  expect(local.find(r=>r.category==='物理类')?.planCount).toBe(physics);
  expect(a.filter(r=>r.majorName===name&&r.admissionType==='对口升学')).toMatchObject([{planCount:30,category:'原表未分科类',batch:'对口升学专科（高职）批'}]);
 }
});

it.each([
 ['60b1a427dfdcb586','内蒙古商贸职业学院',2025,86,540,5,'市场营销','内蒙古',2],
 ['c4af63afab6ae68c','内蒙古商贸职业学院',2026,99,493,6,'市场营销','河北',10],
 ['90521de663a001c7','广东工程职业技术学院',2024,34,339,9,'机电一体化技术','山西',15],
 ['4d107e2bc4d28733','广东工程职业技术学院',2025,33,332,9,'机电一体化技术','广西',10],
 ['9171217cad174c9d','临沧职业学院',2026,22,600,1,'茶叶生产与加工技术','云南',33]
] as const)('%s %s %i 网页表格按原表核对，不混合省内外及春季计划',(hash,name,year,n,quota,provinces,major,province,places)=>{
 const a=rows(name,year,hash);
 expect(a).toHaveLength(n);
 expect(total(a)).toBe(quota);
 expect(new Set(a.map(r=>r.province)).size).toBe(provinces);
 expect(total(a.filter(r=>r.majorName===major&&r.province===province))).toBe(places);
 expect(a.every(r=>r.educationLevel==='专科')).toBe(true);
 if(name==='广东工程职业技术学院')expect(a.some(r=>r.province==='广东')).toBe(false);
 if(name==='临沧职业学院')expect(a.every(r=>r.admissionType==='春季高考')).toBe(true);
 if(name==='内蒙古商贸职业学院'&&year===2025){
  const marketing=a.filter(r=>r.majorName==='市场营销');
  for(const p of ['河北','新疆'])expect(total(marketing.filter(r=>r.province===p))).toBe(2);
  expect(marketing.filter(r=>r.province==='内蒙古')).toMatchObject([{category:'历史类',planCount:1},{category:'物理类',planCount:1}]);
 }
});

it.each([
 ['3a3d9ff23ff5183e',2025,73,1487,'正文第2张图片表1第3行第4列'],
 ['519b015fd61a30ba',2026,78,1570,'图片1第3行第7列']
] as const)('淮北理工 %s %i 按普通本科分省图登记',(hash,year,n,places,cell)=>{
 const a=rows('淮北理工学院',year,hash);
 expect(a).toHaveLength(n);
 expect(total(a)).toBe(places);
 expect(a.every(r=>r.educationLevel==='本科'&&r.admissionType==='普通本科')).toBe(true);
 expect(a.find(r=>r.sourceLocator===cell)).toMatchObject({province:'安徽',majorName:'电子信息工程',category:'物理类',planCount:95});
});
it('郑州幼师 2025 地方公费师范与五年一贯制保留原名、学制与独立渠道',()=>{
 const a=rows('郑州幼儿师范高等专科学校',2025,'77c9348e91682c06');
 expect(a).toHaveLength(69);
 expect(total(a)).toBe(2875);
 expect(a.find(r=>r.sourceLocator==='图片1第3行第5列')).toMatchObject({majorName:'学前教育',text:'原表专业 学前教育（地方公费师范生）汝阳县',admissionType:'地方公费师范生（汝阳县）',province:'河南',category:'历史组',planCount:3});
 expect(a.filter(r=>r.admissionType==='五年一贯制')).toMatchObject([{majorName:'学前教育（五年一贯制）',province:'河南',studyLength:'5年',planCount:100}]);
});

it.each([
 [2024,'宁夏工商职业技术学院',17,121,2662],
 [2025,'宁夏工商职业技术学院',4,47,2105],
 [2025,'宁夏工商职业技术大学',15,88,1506],
 [2026,'宁夏工商职业技术大学',30,166,2165]
] as const)('按 %i 年原名及全部有效筛选核验宁夏工商各生源地',(year,name,n,count,quota)=>{
 const a=(byName.get(name)??[]).filter(r=>r.year===year);
 expect(a).toHaveLength(count);
 expect(total(a)).toBe(quota);
 expect(new Set(a.map(r=>r.sourceId)).size).toBe(n);
 expect(a.every(r=>r.sourceLocator?.includes([r.province,year,r.admissionType,r.category].join(' ')))).toBe(true);
 if(year===2024){
  expect((byName.get('宁夏工商职业技术大学')??[]).some(r=>r.year===2024)).toBe(false);
  expect(a.every(r=>r.educationLevel==='专科')).toBe(true);
  const accounting=a.filter(r=>r.province==='宁夏'&&r.majorName==='大数据与会计');
  expect(accounting.map(r=>[r.category,r.planCount,lookup(r)]).sort()).toEqual([['文史',12,'530302'],['理工',14,'530302'],['技能测试',122,'530302']].sort());
 }else{
  if(name==='宁夏工商职业技术学院'){
   expect(a.every(r=>r.educationLevel==='专科'&&r.province==='宁夏'&&/^(高职单招|对口招生)/.test(r.admissionType??''))).toBe(true);
   expect(total(a.filter(r=>r.admissionType==='高职单招'))).toBe(289);
   expect(a.filter(r=>r.admissionType?.startsWith('对口招生'))).toHaveLength(31);
  }else{
  const bachelor=a.filter(r=>r.admissionType==='本科');
  expect(bachelor).toHaveLength(year===2025?7:49);
  expect(bachelor.every(r=>r.educationLevel==='职业本科')).toBe(true);
  if(year===2026){
   const accounting=bachelor.filter(r=>r.province==='宁夏'&&r.majorName==='大数据与会计');
   expect(accounting.map(r=>[r.category,r.planCount,lookup(r)]).sort()).toEqual([['物理类',70,'330302'],['历史类',70,'330302']].sort());
   expect(a.filter(r=>r.province==='宁夏'&&r.majorName==='大数据与会计'&&lookup(r)==='330302')).toHaveLength(2);
   const single=a.filter(r=>r.admissionType?.startsWith('对口招生'));
   expect(single).toHaveLength(10);
   expect(single.every(r=>r.educationLevel==='专科')).toBe(true);
   expect(single.filter(r=>lookup(r)==='530302')).toMatchObject([{majorName:'大数据与会计',planCount:20}]);
  }else{
   const college=a.filter(r=>r.admissionType==='普通高考'&&r.educationLevel==='专科');
   expect(college).toHaveLength(81);
   expect(total(college)).toBe(1006);
   expect(college.filter(r=>r.majorName?.includes('定向培养军士'))).toHaveLength(6);
   expect(a.some(r=>r.province==='宁夏'&&r.majorName==='电气自动化技术'&&r.category==='物理类')).toBe(false);
   expect(a.some(r=>r.province==='新疆'&&r.category==='理工'&&['大数据技术','化工智能制造技术','金融科技应用','工商企业管理'].includes(r.majorName!))).toBe(false);
   expect(a.filter(r=>r.province==='新疆'&&r.category==='文史'&&r.majorName==='工商企业管理')).toMatchObject([{planCount:5}]);
   expect(a.some(r=>r.province==='新疆'&&r.category==='文史'&&r.majorName==='人力资源管理')).toBe(false);
  }
  }
 }
});

it('汝阳县公费师范 3+2 人保留原文与地区，进入专科查询，不并入同名本科',()=>{
 const local=rows('郑州幼儿师范高等专科学校',2025,'77c9348e91682c06').filter(r=>r.sourceLocator?.startsWith('图片1第3行第'));
 expect(local).toHaveLength(2);
 expect(total(local)).toBe(5);
 expect(local.map(lookup)).toEqual(['570102K','570102K']);
 expect(local.every(r=>r.text?.includes('学前教育（地方公费师范生）汝阳县')&&r.admissionType?.includes('汝阳县'))).toBe(true);
});

it.each([
 ['2db1a4aa59c3dcaa','广东工程职业技术学院',2024,49,1966,'广东','电梯工程技术',50,'网页表2第3行第7列'],
 ['4f354c2871d34036','广东工程职业技术学院',2026,37,303,'安徽','电气自动化技术',10,'图片1第2行第4列'],
 ['0a7ae66bc91610de','广东工程职业技术学院',2026,58,3804,'广东','物联网应用技术',56,'图片1第2行第4列'],
 ['91e13b3ee2e859b3','郑州幼儿师范高等专科学校',2026,19,990,'河南','学前教育',300,'图片1第2行第9列'],
 ['b120e445708c0323','广东工程职业技术学院',2025,74,3015,'广东','电梯工程技术',53,'图片1第3行第4列']
] as const)('%s %s %i 按校方各批次原件及栏目核对',(hash,name,year,n,quota,province,major,places,cell)=>{
 const a=rows(name,year,hash);
 expect(a).toHaveLength(n);
 expect(total(a)).toBe(quota);
 expect(a.find(r=>r.sourceLocator===cell)).toMatchObject({province,majorName:major,planCount:places});
 if(year===2024)expect(a.filter(r=>r.admissionType==='专本衔接')).toHaveLength(5);
 if(year===2025)expect(a.every(r=>r.admissionType==='春季高考')).toBe(true);
 if(province==='河南')expect(a.every(r=>r.admissionType==='对口招生'&&r.province==='河南')).toBe(true);
});

it('郑州幼师对口智能控制技术相同的10人按印刷科类分别保存',()=>{
 const a=rows('郑州幼儿师范高等专科学校',2026,'91e13b3ee2e859b3').filter(r=>r.majorCode==='460303');
 expect(a).toMatchObject([
  {category:'机电与制造类',planCount:10,sourceLocator:'图片1第18行第9列'},
  {category:'电子信息与电气类',planCount:10,sourceLocator:'图片1第19行第9列'}
 ]);
});

it('宁夏工商原件的定向条件与代码依据同时可见，逐省保留限定',()=>{
 const a=(byName.get('宁夏工商职业技术大学')??[]).filter(r=>r.year===2025&&r.majorName==='机电一体化技术（空军定向培养军士）');
 for(const province of ['河北','山东','四川','甘肃']){
  const rows=a.filter(r=>r.province===province);
  expect(rows).toHaveLength(1);
  const r=rows[0]!;
  expect(r.text).toContain(province==='河北'?'定向培养军士生；只招男生，与空军部队联合培养':'与空军部队联合培养，只招男生');
  expect(r.text).toContain('专业代码据同年招生简章第2页第7行');
  expect(r.planCount).toBe(10);
 }
});

it.each([
 ['4d107e2bc4d28733','1274','1262',false],
 ['b120e445708c0323','1262','1274',true]
] as const)('广东工程 2025 %s 表只引用本渠道章程，不把广东春季报名条件展示给省外考生',(hash,right,wrong,spring)=>{
 const group=rows('广东工程职业技术学院',2025,hash);
 expect(group.every(r=>(r.province==='广东')===spring)).toBe(true);
 const note=manifest.sources.find((s:{id:string})=>s.id===group[0]!.sourceId).notes;
 expect(note).toContain('http://www.gpc.net.cn/zs/info/1038/'+right+'.htm');
 expect(note).not.toContain('/'+wrong+'.htm');
 expect(note.includes('参加广东省2025年普通高考报名')).toBe(spring);
});

it.each([
 ['普通高考','1182',72],['对口招生','1178',31],['高职单招','1171',18]
] as const)('宁夏工商 2024 %s 只用适用于该渠道的章程第二条佐证层次',(type,doc,count)=>{
 const group=(byName.get('宁夏工商职业技术学院')??[]).filter(r=>r.year===2024&&r.admissionType===type);
 expect(group).toHaveLength(count);
 for(const id of new Set(group.map(r=>r.sourceId))){
  const note=manifest.sources.find((s:{id:string})=>s.id===id).notes as string;
  expect(note).toContain('第一章第二条 http://zsw.nxgs.edu.cn/info/1003/'+doc+'.htm');
  expect(note.match(/\/1003\/11\d\d\.htm/g)).toEqual(['/1003/'+doc+'.htm']);
 }
});
