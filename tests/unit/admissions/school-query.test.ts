import {expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {schoolNameFilter} from '../../../src/modules/admissions/domain/school-query';

const official={name:'中国地质大学（武汉）',code:'4142010491'};
it('accepts bracket width only for a uniquely identified school and preserves distinct sites and tracks',()=>{
  const alias='中国地质大学(武汉)';
  const match=schoolNameFilter(official.name,[official]);
  expect(match(alias)).toBe(true);
  expect(match(official.name)).toBe(true);
  for(const other of ['中国地质大学(北京)','中国地质大学','中国地质大学(武汉)(中外合作)','中国地质大学（武汉）(专项)',undefined])expect(match(other)).toBe(false);
  for(const schools of [[],[official,{name:alias,code:'4199999999'}],[{...official,code:''}]]){
    const strict=schoolNameFilter(official.name,schools);
    expect(strict(alias)).toBe(false);
    expect(strict(official.name)).toBe(true);
  }
});
it('matches eight independently counted school spellings in the 2024–2026 plan shards without borrowing another campus',()=>{
  const counts:Record<string,number>={'中国石油大学（华东）':211,'中国地质大学（北京）':204,'中国地质大学（武汉）':193,'中国石油大学（北京）':152,
    '中国矿业大学（北京）':126,'香港中文大学（深圳）':26,'香港城市大学（东莞）':8,'香港科技大学（广州）':2};
  const ctx={window:{} as {GaojiuAdmissionsData:{schools:typeof official[]}}};
  runInNewContext(readFileSync('dist/admissions-data.js','utf8'),ctx);
  const db=(f:string)=>JSON.parse(readFileSync('dist/admissions-db/'+f,'utf8'));
  const names=new Map<string,number>();
  for(const p of db('manifest.json').provinces)for(const part of p.files)if(part.type==='plan')
    for(const r of db(part.file).records)names.set(r.schoolName,(names.get(r.schoolName)||0)+1);
  for(const [title,count] of Object.entries(counts)){
    const include=schoolNameFilter(title,ctx.window.GaojiuAdmissionsData.schools);
    const hits=[...names].filter(([raw])=>raw!==title&&include(raw));
    expect(hits).toEqual([[title.replace('（','(').replace('）',')'),count]]);
  }
},15000);

it('includes only the verified BNU Beijing-campus alternative labels in Fujian and Tibet',()=>{
  const bnu={name:'北京师范大学',code:'4111010027'};
  const match=schoolNameFilter(bnu.name,[bnu]);
  const db=(f:string)=>JSON.parse(readFileSync('dist/admissions-db/'+f,'utf8'));
  const checks=[['福建',2024,'(其他类)',3,6],['福建',2025,'(其他类)',3,6],['福建',2026,'(其他类)',4,8],
    ['西藏',2024,'(公费)',1,3],['西藏',2025,'(公费)',2,3]] as const;
  for(const [province,year,suffix,lines,seats] of checks){
    const table=db('manifest.json').provinces.find((p:{province:string})=>p.province===province);
    const hits=[];
    for(const f of table.files)if(f.year===year&&f.type==='plan')for(const row of db(f.file).records)
      if(row.schoolName===bnu.name+suffix&&match(row.schoolName,row)){
        hits.push(row.planCount);
        expect(match(bnu.name+'(珠海校区)'+suffix,row)).toBe(false);
        expect(match(row.schoolName,{...row,sourceId:'other'})).toBe(false);
        expect(match(row.schoolName,{...row,type:'admission'})).toBe(false);
      }
    expect(hits.length).toBe(lines);
    expect(hits.reduce((a,b)=>a+b,0)).toBe(seats);
  }
});
