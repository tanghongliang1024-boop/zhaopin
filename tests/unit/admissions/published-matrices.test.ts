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
type Row={schoolName:string;year:number;sourceId:string;majorName:string;sourceLocator:string;province:string;planCount:number};
const subset:Row[]=[];
const original=new Set<string>();
for(const p of manifest.provinces)for(const part of p.files)if(part.type==='plan'){
  for(const row of db(part.file).records){
    if(/^univ-\d{10}-/.test(row.sourceId))subset.push(row);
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
