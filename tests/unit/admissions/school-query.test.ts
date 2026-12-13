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
