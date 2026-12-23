import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {schoolNameFilter} from '../../../src/modules/admissions/domain/school-query';

const db=(f:string)=>JSON.parse(readFileSync('dist/admissions-db/'+f,'utf8'));
const context={window:{} as {GaojiuAdmissionsData:{schools:{name:string;code:string}[]}}};
runInNewContext(readFileSync('dist/admissions-data.js','utf8'),context);
const {schools}=context.window.GaojiuAdmissionsData;
const fj=db('manifest.json').provinces.find((p:{province:string})=>p.province==='福建');
type Row={province:string;schoolName:string;schoolCode:string;year:number;type:string;sourceId:string;majorName:string;planCount?:number;quotaScope?:string};
const plans:Row[]=fj.files.filter((f:{type:string})=>f.type==='plan').flatMap((f:{file:string})=>db(f.file).records);
const match=(name:string)=>schoolNameFilter(name,schools);
const actual=(name:string)=>{
  const test=match(name);
  return plans.filter(r=>test(r.schoolName,r));
};

// Selected pages from the three physics publications. Columns are year, local code, lines and printed subtotal.
for(const [name,cells] of [
  ['上海科技大学',[[2024,'3136',8,8],[2025,'3207',8,8],[2026,'3732',8,8]]],
  ['南方科技大学',[[2024,'2963',1,33],[2025,'3022',1,34],[2025,'3023',2,6],[2026,'3420',1,34],[2026,'3421',2,6]]],
] as const)it(name+' 院校入口命中综合评价，保留中外合作附注',()=>{
  const found=actual(name).filter(r=>r.schoolName.includes('综合评价'));
  for(const [year,code,count,total] of cells){
    const rows=found.filter(r=>r.year===year&&r.schoolCode===code);
    expect(rows).toHaveLength(count);
    expect(rows.reduce((n,r)=>n+(r.planCount??0),0)).toBe(total);
    if(code==='3023'||code==='3421')expect(rows.every(r=>r.schoolName.includes('中外合作'))).toBe(true);
  }
});
it('checks six independent early-batch tables, preserving the Shenzhen school and national-only quotas',()=>{
  const names=['北京外国语大学','昆山杜克大学','深圳北理莫斯科大学','上海科技大学','上海纽约大学','南方科技大学','香港中文大学（深圳）'];
  const hits=names.flatMap(actual).filter(r=>r.schoolName.includes('综合评价'));
  expect(hits).toHaveLength(100);
  expect(hits.reduce((n,r)=>n+(r.planCount??0),0)).toBe(361);
  const outside=hits.filter(r=>r.schoolName.startsWith('上海纽约大学'));
  expect(outside).toHaveLength(6);
  expect(outside.every(r=>r.planCount===undefined&&r.quotaScope==='全国不分省')).toBe(true);
  const branch=hits.filter(r=>r.schoolName.includes('香港中文大学'));
  expect(branch.length).toBeGreaterThan(0);
  expect(branch.some(r=>match('香港中文大学')(r.schoolName,r))).toBe(false);
});
it('Fujian Normal University 2024 physical and history publications, printed totals 140 and 60',()=>{
  const rows=actual('福建师范大学').filter(r=>r.year===2024&&r.schoolCode==='1089'&&r.schoolName.endsWith('(闽台合作)'));
  for(const [sourceId,total] of [['pubfj-2024-2-document-001',140],['pubfj-2024-5-document-001',60]] as const)
    expect(rows.filter(r=>r.sourceId===sourceId).reduce((n,r)=>n+(r.planCount??0),0)).toBe(total);
});
it('will not infer another campus or carry local codes between publications, years or provinces',()=>{
  const name='南方科技大学',label=name+'（综合评价）（中外合作）',filter=match(name);
  const row={province:'福建',year:2026,type:'plan',sourceId:'pubfj-2026-0-document-001',schoolCode:'3421'};
  expect(filter(label,row)).toBe(true);
  for(const diff of [{schoolCode:'3420'},{schoolCode:''},{sourceId:'pubfj-2026-2-document-001'},{year:2025},{type:'admission'},{province:'广东'}])
    expect(filter(label,{...row,...diff})).toBe(false);
  expect(filter(label)).toBe(false);
  expect(filter(name+'(综合评价)',row)).toBe(false);
  expect(filter(name+'(其他校区)(综合评价)(中外合作)',row)).toBe(false);
  expect(schoolNameFilter(name,[{name,code:'4131014423'}])(label,row)).toBe(false);
  expect(schoolNameFilter(name,[...schools,...schools])(label,row)).toBe(false);
});

it('matches the complete independently reconciled set of eligible printed subtotals',()=>{
  const labels=new Map(schools.map(s=>[s.name.replaceAll('（','(').replaceAll('）',')'),s]));
  const ids=new Set<string>(),entries=new Set<string>();
  // Cross-check both the original 2,077 printed subtotals and the second review
  // of 406 more Fujian headings (886 lines, 9,321 places).
  const reviewed=JSON.parse(readFileSync('tests/fixtures/sources/admissions/province-headings.json','utf8')) as [string,number,string,string][];
  const extra=new Set(reviewed.filter(r=>r[0]==='福建').map(r=>r[2]+'/'+r[3]));
  const priorIds=new Set<string>(),priorKeys=new Set<string>();
  let priorRecords=0,priorSeats=0,priorCampus=0;
  let namedCampus=0,zhuhai=0;
  let records=0,seats=0;
  for(const r of plans){
    const raw=r.schoolName.replaceAll('（','(').replaceAll('）',')');
    if(labels.has(raw))continue;
    // Keep any campus name that is part of the ministry entry.
    const school=[...raw.matchAll(/\(/g)].reverse()
      .map(m=>labels.get(raw.slice(0,m.index))).find(Boolean);
    if(!school||school.name==='深圳大学'||school.name==='北京师范大学'&&raw.endsWith('(其他类)')||/\(组\d+\)$/.test(raw))continue;
    const filter=schoolNameFilter(school.name,[school]);
    if(!filter(raw,r))continue;
    expect(filter(raw,{...r,schoolCode:''})).toBe(false);
    expect(filter(raw,{...r,year:r.year+1})).toBe(false);
    // 独立分校区入口须按 2026 省表校码查，不能计入本部小计。
    if(school.name==='北京师范大学'&&raw.startsWith('北京师范大学(珠海校区)')){
      expect(r.schoolCode).toBe(raw.endsWith('(高校专项)')?'2314':'2313');
      expect(schoolNameFilter(school.name,[school],'link')(raw,r)).toBe(false);
      expect(filter(raw,{...r,schoolCode:r.schoolCode==='2313'?'2314':'2313'})).toBe(false);
      zhuhai++;
      continue;
    }
    ids.add(school.code);entries.add(r.sourceId+'/'+r.schoolCode);
    const campus=/[（(]/.test(school.name)&&!raw.includes('综合评价');
    if(campus)namedCampus++;
    if(!extra.has(r.sourceId+'/'+r.schoolCode)){
      priorIds.add(school.code);priorKeys.add(r.sourceId+'/'+r.schoolCode);
      priorRecords++;priorSeats+=r.planCount??0;
      if(campus)priorCampus++;
    }
    records++;seats+=r.planCount??0;
  }
  expect(zhuhai).toBe(13);
  expect(priorCampus).toBe(23);
  expect([priorIds.size,priorKeys.size,priorRecords,priorSeats]).toEqual([401,2077,6394,50723]);
  expect(namedCampus).toBe(24);
  expect([ids.size,entries.size,records,seats]).toEqual([411,2483,7280,60044]);
});
