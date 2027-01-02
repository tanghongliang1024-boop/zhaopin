import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {makeAdmissionOptions,type AdmissionRecord} from '../../src/modules/journey-match-v4/domain/admissions';

const load=(file:string)=>JSON.parse(readFileSync('dist/admissions-db/'+file,'utf8'));
type Plan=AdmissionRecord&{studyLength?:string;tuition?:string;planCount:number;sourceLocator:string;admissionType:string;text?:string;educationLevel?:string};
type Part={year:number;type:string;file:string};
const manifest=load('manifest.json');
const target=(province:string,year:number,school:string):Plan[]=>manifest.provinces
  .find((p:{province:string})=>p.province===province).files
  .filter((f:Part)=>f.year===year&&f.type==='plan').flatMap((f:Part)=>load(f.file).records)
  .filter((r:Plan)=>r.schoolName===school);
const lzu=target('湖南',2025,'兰州大学'),jxnu=target('江西',2024,'江西师范大学');
const a=target('湖北',2024,'江西科技学院'),b=target('湖北',2025,'江西科技学院');
const jx=target('江西',2024,'上海外国语大学'),hb=target('湖北',2024,'上海外国语大学');
const art=target('湖南',2024,'华南理工大学');
const count=(rows:Plan[])=>[rows.length,rows.reduce((n,r)=>n+r.planCount,0)];

it('兰大湖南按官网四类别核对，校内组别不作为省编编号',()=>{
  expect(count(lzu)).toEqual([68,188]);
  for(const [type,n,total] of [['普通批',50,152],['国家专项计划',8,16],['高校专项计划',3,5],['艺术类',7,15]] as const)
    expect(count(lzu.filter(r=>r.admissionType===type))).toEqual([n,total]);
  expect(lzu.every(r=>r.text?.includes('校方组别')&&r.groupCode==null)).toBe(true);
  expect(lzu.find(r=>r.majorName==='音乐表演（钢琴）')?.planCount).toBe(2);
});

it('江西科技学院湖北本科与专科分开，2024 年仅核得本科表',()=>{
  expect(count(a)).toEqual([20,60]);
  expect(a.every(r=>r.batch==='本科普通批')).toBe(true);
  expect(count(b.filter(r=>r.batch==='本科普通批'))).toEqual([19,60]);
  expect(count(b.filter(r=>r.batch==='高职高专普通批'))).toEqual([7,20]);
  expect(b.find(r=>r.majorName==='计算机应用技术')).toMatchObject({planCount:5,category:'物理类',subjectRequirements:'不提科目要求'});
});

it('上外按图片各列核对，不用国家专项填普通批',()=>{
  expect(count(jx)).toEqual([19,37]);
  expect(count(hb)).toEqual([9,23]);
  expect(count(jx.filter(r=>r.batch==='提前批'))).toEqual([9,13]);
  expect(count(jx.filter(r=>r.admissionType==='国家专项'))).toEqual([5,9]);
  expect(count(hb.filter(r=>r.admissionType==='国家专项'))).toEqual([4,6]);
  expect(hb.some(r=>r.batch==='提前批')).toBe(false);
});

it('江西师大公费师范生保留定向地区和器乐方向，四项地名冲突隔离',()=>{
  expect(count(jxnu)).toEqual([151,625]);
  for(const [category,n,total] of [['历史类',59,225],['物理类',68,343],['体育类',8,34],['艺术类',16,23]] as const)
    expect(count(jxnu.filter(r=>r.category===category))).toEqual([n,total]);
  expect(jxnu.every(r=>r.admissionType==='省属公费师范生'&&r.majorName?.includes('定向到')&&r.text?.includes('户籍'))).toBe(true);
  expect(jxnu.filter(r=>r.majorName?.includes('器乐'))).toHaveLength(5);
  expect(jxnu.filter(r=>/^(物理学.*新余|化学.*(新余|鹰潭|宜春))/.test(r.majorName??''))).toHaveLength(0);
  expect(jxnu.filter(r=>r.majorName?.includes('汉语言文学')&&r.majorName.includes('南昌'))).toMatchObject([{planCount:6}]);
});

it('华南理工湖南艺术表按专业方向分行，不能重复计入合计行或冒用普通类',()=>{
  expect(count(art)).toEqual([14,28]);
  expect(count(art.filter(r=>r.majorName?.includes('器乐')))).toEqual([9,9]);
  expect(art.find(r=>r.majorName==='环境设计')?.planCount).toBe(4);
  expect(art.every(r=>r.category==='艺术类')).toBe(true);
});

it('七个院校省年组合均仅供原年查询，明细可回溯，不从平台附带填报代码',()=>{
  const rows=[...lzu,...jxnu,...a,...b,...jx,...hb,...art];
  expect(count(rows)).toEqual([307,1041]);
  expect(new Set(rows.map(r=>r.id)).size).toBe(307);
  expect(new Set(rows.map(r=>[r.sourceId,r.sourceLocator].join('|'))).size).toBe(307);
  expect(rows.every(r=>r.queryOnly===true&&r.type==='plan'&&r.level==='major'&&r.planCount>0&&r.groupCode==null&&r.majorCode==null)).toBe(true);
  for(const id of new Set(rows.map(r=>r.sourceId))){
    const sources=manifest.sources.filter((s:{id:string})=>s.id===id);
    expect(sources).toHaveLength(1);
    expect(sources[0].sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(sources[0].url).toMatch(/^https:\/\/[\w.]+\.edu\.cn\//);
  }
  expect(makeAdmissionOptions({province:'湖南',year:2025,subjectGroup:'物理类',subjects:['物理','化学','生物'],majorQuery:'',studentRank:null},rows,manifest.sources)).toEqual([]);
});

it('校方简章的专业要求、收费与例外可见，不把条件推及其他专业',()=>{
  expect(art.filter(r=>r.studyLength==='4年'&&r.tuition==='10000元/生·学年')).toHaveLength(14);
  expect(art.filter(r=>r.text?.includes('不招色盲'))).toHaveLength(3);
  expect(art.filter(r=>r.text?.includes('主项乐器'))).toHaveLength(9);
  expect(art.filter(r=>r.text?.includes('美声唱法'))).toHaveLength(1);
  expect(art.find(r=>r.majorName==='舞蹈学')?.text).toMatch(/原则上.*1\.63.*1\.73/);
  expect(jxnu.filter(r=>r.text?.includes('全国统考外语须为英语'))).toHaveLength(19);
  expect(jxnu.every(r=>r.text?.includes('履约服务期为6年'))).toBe(true);
  expect(jxnu.filter(r=>r.text?.includes('音乐教育类'))).toHaveLength(9);
  expect([...jx,...hb].every(r=>r.text?.includes('外语类专业')&&r.text.includes('未组织口试的省份除外'))).toBe(true);
  // The transfer ban applies to directed clinical medicine, outside this Hunan plan.
  expect(lzu.filter(r=>r.majorName==='临床医学')).toHaveLength(1);
  expect(lzu.filter(r=>r.text?.includes('不允许转专业'))).toHaveLength(0);
});
