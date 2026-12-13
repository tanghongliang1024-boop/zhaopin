import {directMajorName} from '../../../src/modules/admissions/domain/major-query';
import {expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const db=(f:string)=>JSON.parse(readFileSync('dist/admissions-db/'+f,'utf8'));
const manifest=db('manifest.json');
const controls=[[2024,8,184,4767,44551],[2025,15,302,7999,60205],[2026,20,508,14951,94901]] as const;
const context={window:{} as {GaojiuAdmissionsData:{schools:{name:string;code:string}[]}}};
runInNewContext(readFileSync('dist/admissions-data.js','utf8'),context);
const schools=new Map(context.window.GaojiuAdmissionsData.schools.map(s=>[s.name,s.code]));
type Row={admissionType?:string;category?:string;schoolName:string;year:number;sourceId:string;majorName:string;sourceLocator:string;province:string;planCount:number};
type Control=[name:string,year:number,province:string,lines:number,seats:number,sha256:string];
const extension=new Map(Object.entries(JSON.parse(readFileSync('tests/fixtures/sources/admissions/official-extensions.json','utf8')) as Record<string,Control>));
const extended:Row[]=[];
const subset:Row[]=[];
const original=new Set<string>();
for(const p of manifest.provinces)for(const part of p.files)if(part.type==='plan'){
  for(const row of db(part.file).records){
    if(extension.has(row.sourceId))extended.push(row);
    else if(/^univ-\d{10}-/.test(row.sourceId))subset.push(row);
    else original.add([row.schoolName,row.province,row.year].join('/'));
  }
}
it('checks three years of published school and province totals, separately from previous coverage',()=>{
  const sources=new Map<string,{url:string;sha256:string;province:string}>(manifest.sources.map((s:{id:string})=>[s.id,s]));
  for(const [year,nSchools,groups,count,seats] of controls){
    const rows=subset.filter(r=>r.year===year);
    expect(rows.length).toBe(count);
    expect(new Set(rows.map(r=>r.schoolName)).size).toBe(nSchools);
    expect(new Set(rows.map(r=>[r.schoolName,r.province].join('/'))).size).toBe(groups);
    expect(rows.reduce((sum,r)=>sum+r.planCount,0)).toBe(seats);
    expect(rows.filter(r=>{
      const s=sources.get(r.sourceId);
      return !s||s.province!==r.province||!s.url.startsWith('https://')||!s.sha256||!r.sourceLocator||
        original.has([r.schoolName,r.province,r.year].join('/'))||r.sourceId.split('-')[1]!==schools.get(r.schoolName)||
        !Number.isSafeInteger(r.planCount)||r.planCount<1||!r.majorName.trim();
    }).slice(0,2)).toEqual([]);
  }
});
it('preserves each Ningxia University AI education row independently of exam authority data',()=>{
  const ai=subset.filter(r=>r.schoolName==='宁夏大学'&&r.year===2026&&r.majorName==='人工智能教育');
  expect(ai.map(r=>r.province+r.planCount).sort()).toEqual(['天津4','河北4','上海3','山东5','河南4','四川4','贵州4','宁夏29'].sort());
});

it('retains the Harbin Normal directed programme designation but strips its published technical suffix only here',()=>{
  const rows=subset.filter(r=>r.sourceId==='univ-4123010231-2026-31'&&r.majorName.endsWith('（定向）#B26'));
  expect(rows.length).toBe(15);
  const names=['化学','生物科学','电子信息科学与技术','汉语国际教育','思想政治教育','学前教育','旅游管理','法学','历史学','汉语言文学'];
  expect(new Set(rows.map(r=>directMajorName({...r,type:'plan',level:'major'})))).toEqual(new Set(names));
  for(const r of rows){
    const row={...r,type:'plan',level:'major'};
    expect(directMajorName({...row,sourceId:'other'})).toBe(r.majorName);
    expect(directMajorName({...row,year:2025})).toBe(r.majorName);
    expect(directMajorName({...row,majorName:'法学#B26'})).toBe('法学#B26');
  }
});

it('verifies the additional annual publications against the independent source ledger, once per school, province and year',()=>{
  const sources=new Map<string,{url:string;sha256:string;province:string}>(manifest.sources.map((s:{id:string})=>[s.id,s]));
  const groups=new Map<string,Row[]>();
  for(const row of extended){
    const rows=groups.get(row.sourceId)??[];
    rows.push(row);
    groups.set(row.sourceId,rows);
  }
  expect(groups.size).toBe(1755);
  expect(extended.length).toBe(52250);
  const prior=new Set([...original,...subset.map(r=>[r.schoolName,r.province,r.year].join('/'))]);
  for(const [key,[name,year,province,n,seats,hash]] of extension){
    const records=groups.get(key)??[];
    const ref=sources.get(key);
    const group=[name,province,year].join('/');
    expect(prior.has(group),group).toBe(false);
    prior.add(group);
    expect(records.length,group).toBe(n);
    expect(records.reduce((s,r)=>s+r.planCount,0),group).toBe(seats);
    expect(ref?.sha256,group).toBe(hash);
    expect(ref?.province).toBe(province);
    expect(key.split('-')[1]).toBe(schools.get(name));
    expect(records.every(r=>r.province===province&&r.year===year&&r.schoolName===name&&r.sourceLocator&&
      r.category&&r.majorName.trim()&&Number.isSafeInteger(r.planCount)&&r.planCount>0),group).toBe(true);
    if(name==='海南热带海洋学院')expect(new URL(ref!.url).hostname).toBe('zslq.hntou.edu.cn');
    else expect(ref?.url).toMatch(/^https:\/\//);
  }
});
it('keeps the city-restricted Qingdao AI education intake and general seats on distinct rows',()=>{
  const ai=extended.filter(r=>r.majorName==='人工智能教育'&&r.schoolName==='青岛大学'&&r.year===2026);
  expect(ai.map(r=>r.province+r.admissionType+r.planCount).sort()).toEqual(['山东普通类6','山东面向青岛招生17','广东普通类5','甘肃普通类2'].sort());
});

it('checks both Beijing-campus historical plan columns and verifies all the instrument annotations by year',()=>{
  for(const [year,count,seats] of [[2024,677,1885],[2025,685,1879]]){
    const bnu:Row[]=[];
    for(const p of manifest.provinces)for(const part of p.files)if(part.type==='plan'&&part.year===year)
      for(const row of db(part.file).records)if(row.sourceId.startsWith('bnu-beijing-'))bnu.push(row);
    expect(bnu.length).toBe(count);
    expect(new Set(bnu.map(r=>r.province)).size).toBe(28);
    expect(bnu.reduce((s,r)=>s+r.planCount,0)).toBe(seats);
    const music=bnu.filter(r=>r.majorName.startsWith('音乐学（器乐）<'));
    expect(music).toHaveLength(9);
    for(const row of music){
      expect(directMajorName({...row,level:'major',type:'plan'})).toBe('音乐学');
      expect(directMajorName({...row,level:'major',type:'plan',year:2026})).toBe(row.majorName);
    }
  }
},15000);
