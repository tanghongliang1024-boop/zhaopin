import {expect,it} from 'vitest';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {schoolNameFilter} from '../../src/modules/admissions/domain/school-query';
import {majorYear} from '../../src/modules/admissions/domain/score-metrics';
import type {Fact} from '../../src/modules/admissions/domain/simulation';
import {collegeObservations} from '../../src/modules/admissions/adapters/college-observations';
import {makeAdmissionOptions,type AdmissionRecord} from '../../src/modules/journey-match-v4/domain/admissions';

const read=(name:string)=>JSON.parse(readFileSync('dist/admissions-db/'+name,'utf8'));
type Entry=Fact & {id:string;sourceId:string;queryOnly?:boolean;planCount?:number;admittedCount?:number;maxScore?:number};
const manifest=read('manifest.json');
const files=(province:string,year:number):Entry[]=>manifest.provinces.find((p:{province:string})=>p.province===province)
  .files.filter((f:{year:number})=>f.year===year).flatMap((f:{file:string})=>read(f.file).records);
const hb=files('湖北',2024),hn=files('湖南',2025);
const campus='北京师范大学(珠海校区)';
const sample:Entry={id:'original',sourceId:'synthetic',type:'plan',level:'major',year:2024,province:'湖北',
  schoolName:campus,category:'物理类',majorName:'英语',admissionType:'优师计划',batch:'本科提前批',queryOnly:true};

it('限查询的历史原表不得抵消已核定的跨年参考，也不能自动补缺',()=>{
  const plan={...sample,id:'next',year:2026,queryOnly:false};
  const raw:Entry={...sample,type:'admission',minScore:619};
  const ref={...raw,id:'reviewed',queryOnly:false,referencePlanId:plan.id};
  expect(majorYear(plan,2024,[raw],[],null,null).score).toBeNull();
  expect(majorYear(plan,2024,[ref,raw],[],null,null).score).toBe(619);
});

it('只供查询的优师计划不能让推荐器认定资格，历史记录也不能被跨年冒用',()=>{
  const src=[{id:'synthetic',url:'https://example.org/table'}];
  const historical:AdmissionRecord&{queryOnly:boolean}={...sample,type:'admission',minScore:619,minRank:3210,subjectRequirements:'不限',queryOnly:true};
  const input={province:'湖北',year:2024,subjectGroup:'物理类',subjects:['物理','化学','生物'],majorQuery:'英语',studentRank:null};
  expect(makeAdmissionOptions(input,[{...historical,type:'plan',educationLevel:'普通本科',subjectRequirements:'不限'}],src)).toHaveLength(0);
  const active={...historical,type:'plan',queryOnly:false,year:2026,id:'next',educationLevel:'普通本科'};
  const old=makeAdmissionOptions({...input,year:2026},[active],src);
  expect(old).toHaveLength(1);
  expect(old[0]?.history).toEqual([]);
  const known=makeAdmissionOptions({...input,year:2026},[active,{...historical,queryOnly:false}],src);
  expect(known[0]?.history).toMatchObject([{year:2024,referenceRank:3210}]);
  expect(makeAdmissionOptions({...input,year:2026},[active,historical],src)).toEqual(old);
});

it('北师大 2024 湖北两个表分开核算，优师和高校专项各保留独立英语行',()=>{
  const all=hb.filter(r=>r.schoolName===campus||r.schoolName==='北京师范大学');
  const campusPlans=all.filter(r=>r.schoolName===campus&&r.type==='plan');
  expect(campusPlans).toHaveLength(12);
  expect(campusPlans.filter(r=>r.admissionType==='优师计划')).toHaveLength(10);
  expect(campusPlans.reduce((sum,r)=>sum+r.planCount!,0)).toBe(47);
  expect(all.filter(r=>r.schoolName==='北京师范大学'&&r.type==='plan')).toHaveLength(31);
  const scores=all.filter(r=>r.level==='major'&&r.type==='admission');
  expect(scores).toHaveLength(41);
  expect(scores.filter(r=>r.schoolName===campus)).toHaveLength(12);
  expect(scores.filter(r=>r.admittedCount!=null||r.minRank!=null||r.groupCode!=null)).toHaveLength(0);
  expect(scores.filter(r=>r.schoolName===campus&&r.majorName==='英语'&&r.category==='物理类')
    .map(r=>[r.admissionType,r.minScore,r.maxScore])).toEqual([['优师计划',619,639],['高校专项计划',620,620]]);
  expect(scores.filter(r=>r.majorName==='法学（卓越实验班）')).toMatchObject([{minScore:628,maxScore:631}]);
  expect(scores.filter(r=>r.majorName==='音乐学（钢琴）'||r.majorName==='艺术设计学')).toHaveLength(0);
});

it('湖南原表逐校保留，录取人数和专业组原文不作计划或省编组号',()=>{
  const rows=hn.filter(r=>r.type==='admission'&&r.level==='major');
  const nw=rows.filter(r=>r.schoolName==='西北农林科技大学');
  const lz=rows.filter(r=>r.schoolName==='兰州大学');
  expect([nw.length,lz.length]).toEqual([62,68]);
  expect(nw[0]).toMatchObject({majorName:'电气工程及其自动化',minScore:614,maxScore:619,admittedCount:3});
  expect(lz[0]).toMatchObject({majorName:'微电子科学与工程（集成电路设计与应用创新班）',minScore:623,admittedCount:1});
  expect([...nw,...lz].filter(r=>r.planCount!=null||r.groupCode!=null||r.minRank!=null)).toHaveLength(0);
});

it('各校 2026 年实际历史分与仅有既有存档时逐项相等，湖南 61 和湖北 40 个未核项继续待核',()=>{
  for(const [province,year,school,existing,expectedPlans] of [
    ['湖南',2025,'西北农林科技大学',19,44],['湖南',2025,'兰州大学',18,54],['湖北',2024,'北京师范大学',14,34],['湖北',2024,campus,0,20]
  ] as const){
    const plans=files(province,2026).filter(r=>r.schoolName===school&&r.type==='plan'&&r.level==='major');
    expect(plans).toHaveLength(expectedPlans);
    const references=collegeObservations(plans).records(year);
    const records=[...(year===2025?hn:hb),...references].filter(r=>r.schoolName===school);
    const before=records.filter(r=>!('queryOnly' in r&&r.queryOnly));
    const values=(history:Fact[])=>plans.map(p=>majorYear(p,year,history,[],null,null).score);
    expect(values(before).filter(s=>s!==null)).toHaveLength(existing);
    expect(values(records)).toEqual(values(before));
  }
});

it('查北师大可展开本次珠海两类原表，编号或生源年不符不得借用，不关联到北京校区',()=>{
  const name='北京师范大学';
  const directory=[{name,code:'4111010027'}];
  const lookup=schoolNameFilter(name,directory);
  const rows=hb.filter(r=>r.schoolName===campus);
  expect(rows).toHaveLength(24);
  for(const r of rows){
    expect(lookup(campus,r)).toBe(true);
    for(const alter of [{year:2025},{sourceId:'unrelated'},{province:'湖南'},{schoolCode:'10027'},{level:'group'}]){
      expect(lookup(campus,{...r,...alter})).toBe(false);
    }
    expect(schoolNameFilter(name,directory,'printed')(campus,r)).toBe(false);
  }
});

it('限定四个校方来源，逐记录固定专业、类别、人数与分数，原件定位可追溯',()=>{
  const ids=['bnu-zhuhai-2024-42-plan','bnu-hb-2024-major','nwafu-hn-2025-major','lzu-hn-2025-major'];
  const rows=[...hb,...hn].filter(r=>ids.includes(r.sourceId));
  expect(rows).toHaveLength(183);
  expect(new Set(rows.map(r=>r.id)).size).toBe(183);
  expect(rows.every(r=>r.queryOnly===true&&r.sourceLocator&&r.level==='major')).toBe(true);
  // Independently reconciled against the BNU PDF and the two Hunan school exports.
  for(const [file,hash] of [
    ['province-42-plan-2024-08.json','6fdab7d436dfb2552158bcf205214ba7fa0a2dac5e0ae155f2a5f000fb011e17'],
    ['province-42-admission-2024-09.json','4ad496b140ade0163373c626072526b363f0e5ff5a5ebd1ad8c9effd7e48a0f4'],
    ['province-43-admission-2025-10.json','1f8e0ab1d6f4524bd686d02a30edba58613c46f8a60a73df0122a5d452a9f9c6']
  ] as const){
    const bytes=readFileSync('dist/admissions-db/'+file,'utf8').replaceAll('\r\n','\n');
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(hash);
  }
  for(const id of ids){
    const src=manifest.sources.filter((s:{id:string})=>s.id===id);
    expect(src).toHaveLength(1);
    expect(src[0].sha256).toMatch(/^[a-f0-9]{64}$/);
  }
});
