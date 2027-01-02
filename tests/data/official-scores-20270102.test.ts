import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {makeAdmissionOptions,type AdmissionRecord} from '../../src/modules/journey-match-v4/domain/admissions';

type Score=AdmissionRecord&{sourceLocator:string;campus?:string;maxScore?:number;averageScore?:number;admittedCount?:number};
type Source={id:string;sha256:string;url:string;province:string;years:number[]};
type Part={type:string;year:number;file:string};
const load=(file:string)=>JSON.parse(readFileSync('dist/admissions-db/'+file,'utf8'));
const manifest=load('manifest.json');
const sources:Source[]=manifest.sources.filter((s:Source)=>s.id.startsWith('visible-grade-1229-'));
const rows:Score[]=manifest.provinces.flatMap((p:{files:Part[]})=>p.files
  .filter(f=>f.type==='admission'&&[2024,2025].includes(f.year))
  .flatMap(f=>load(f.file).records)).filter((r:Score)=>r.sourceId.startsWith('visible-grade-1229-'));
const at=(hash:string,line=1)=>rows.find(r=>r.sourceId==='visible-grade-1229-'+hash&&r.sourceLocator.endsWith('第'+line+'行'));

it('只取校方分专业表公开有最低分且选中条件一致的 100 份原表',()=>{
  expect(sources).toHaveLength(100);
  expect(new Set(sources.map(s=>s.sha256)).size).toBe(100);
  expect(rows).toHaveLength(1101);
  expect(new Set(rows.map(r=>[r.schoolName,r.province,r.year].join('/'))).size).toBe(59);
  expect(new Set(rows.map(r=>[r.schoolName,r.province,r.year,r.category,r.admissionType,r.majorName].join('/'))).size).toBe(1101);
  expect(new Set(rows.map(r=>r.sourceId))).toEqual(new Set(sources.map(s=>s.id)));
  for(const [p,y,n] of [['湖北',2024,137],['湖北',2025,168],['江西',2024,124],['江西',2025,158],['湖南',2024,236],['湖南',2025,278]] as const)
    expect(rows.filter(r=>r.province===p&&r.year===y)).toHaveLength(n);
  expect(rows.filter(r=>r.schoolName==='中国矿业大学'||(r.schoolName==='北京理工大学'&&r.year===2025)||(r.schoolName==='江西师范大学'&&r.province==='江西'))).toHaveLength(0);
  expect(rows.every(r=>r.type==='admission'&&r.level==='major'&&r.queryOnly===true&&Number.isInteger(r.minScore)&&!r.groupCode&&!r.majorCode&&r.minRank==null)).toBe(true);
  for(const s of sources){
    expect(s.url).toMatch(/^https:\/\/[^/]+\.edu\.cn\//);
    expect(s.id).toBe('visible-grade-1229-'+s.sha256.slice(0,12));
    expect(rows.filter(r=>r.sourceId===s.id).every(r=>r.province===s.province&&s.years[0]===r.year)).toBe(true);
  }
  expect(makeAdmissionOptions({province:'湖北',year:2025,subjectGroup:'物理类',majorQuery:'',studentRank:null},rows,manifest.sources)).toEqual([]);
});

it('按原表列名区分最高分、平均分、录取数和位次概念，不补缺列',()=>{
  expect(rows.filter(r=>r.maxScore!=null)).toHaveLength(995);
  expect(rows.filter(r=>r.averageScore!=null)).toHaveLength(797);
  expect(rows.filter(r=>r.admittedCount!=null)).toHaveLength(121);
  for(const [label,n] of [['最低分排名',386],['最低分录取位次',20],['最低分参考位次',130],['最低分区间排名',64],['最低分排位区间',92],['平均分排名',30]] as const)
    expect(rows.filter(r=>r.text?.includes(label))).toHaveLength(n);
  expect(at('e3b2096b455d')).toMatchObject({schoolName:'北京科技大学',majorName:'材料科学与工程（高精尖班）',minScore:628,maxScore:628,admittedCount:1});
  expect(at('e3b2096b455d')).not.toHaveProperty('averageScore');
  expect(at('17afbec31c92')).toMatchObject({schoolName:'南京农业大学',majorName:'工程管理',minScore:584,averageScore:585,maxScore:586});
  expect(at('17afbec31c92')?.text??'').not.toMatch(/排名|位次/);
  expect(at('185446da3ac4')).toMatchObject({schoolName:'大连海洋大学',majorName:'环境工程',minScore:512});
  expect(at('185446da3ac4')).not.toHaveProperty('maxScore');
  expect(at('09c17a4f22a1')?.text).toContain('平均分排名 27124');
  expect(at('0c457e8c5cf1')).toMatchObject({province:'湖南',batch:'本科批(普通)',admittedCount:1,minScore:566});
  expect(at('0c457e8c5cf1')?.text).toMatch(/123组.*最低分区间排名 33318~33968/);
});

it('河北农大以保定校区校表为准，保留跨源差异和合作办学方向',()=>{
  const hebei=rows.filter(r=>r.schoolName==='河北农业大学'&&r.province==='江西'&&r.year===2024);
  expect(hebei).toHaveLength(9);
  expect(hebei.every(r=>r.campus==='保定校区'&&r.text?.includes('低 1 分'))).toBe(true);
  expect(at('9d952633b9c9')).toMatchObject({majorName:'机械设计制造及其自动化(中外合作办学)',admissionType:'中外合作办学',minScore:514,averageScore:516.93,maxScore:518});
  expect(at('f26b815a5f30',7)).toMatchObject({majorName:'机械设计制造及其自动化',admissionType:'普通类',minScore:519,averageScore:525.74,maxScore:531});
});
it('第二批原表保留公开整数均分、组别例外和区间，不引入隐藏字段',()=>{
  const grade=(school:string,year:number,major:string)=>rows.find(r=>r.province==='湖南'&&r.year===year&&r.schoolName===school&&r.majorName===major);
  expect(grade('中山大学',2025,'临床医学（八年制）')).toMatchObject({minScore:668,averageScore:670,maxScore:673});
  expect(grade('中国农业大学',2025,'草业科学')).toMatchObject({minScore:617,averageScore:618,maxScore:619});
  expect(grade('南昌大学',2025,'口腔医学')?.text).toContain('最低分排位区间 9531~9830');
  // Y20 组表取整为 515 分，分专业表保留一位小数。
  expect(grade('江西师范大学',2025,'广播电视编导')).toMatchObject({minScore:511,maxScore:518,averageScore:514.5,admissionType:'不组织专业考试的艺术类专业',admittedCount:2});
  expect(grade('江西师范大学',2025,'广播电视编导')?.text).toContain('专业组名称 Y20组');
  expect(grade('北京理工大学',2024,'宇航与机电类（筑梦计划）')?.minScore).toBe(633);
  const bit=rows.filter(r=>r.schoolName==='北京理工大学');
  expect(bit).toHaveLength(42);
  expect(bit.every(r=>!r.admissionType&&r.year===2024&&r.averageScore==null&&r.maxScore==null)).toBe(true);
  expect(rows.filter(r=>r.round)).toHaveLength(0);
});
