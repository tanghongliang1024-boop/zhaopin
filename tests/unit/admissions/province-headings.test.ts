import {expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import {schoolNameFilter} from '../../../src/modules/admissions/domain/school-query';
import identities from '../../../src/modules/admissions/school-identities.json';

const query=(name:string)=>schoolNameFilter(name,identities);
const cases=[
 ['安徽科技工程大学','安徽科技学院','黑龙江',2025,'pubprov-heilongjiang-2025-physics','1677'],
 ['西藏农牧大学','西藏农牧学院(边境)','西藏',2025,'pubprov-xizang-initial-2025','1207'],
 ['三峡大学','三峡大学(民族班)','西藏',2026,'pubprov-xizang-initial-2026','1203'],
 ['北京航空航天大学','北京航空航天大学(中外1)','福建',2026,'pubfj-2026-0-document-004','2271']
] as const;
it.each(cases)('resolves the printed school label only in its own published scope for %s',(name,raw,province,year,sourceId,schoolCode)=>{
 const match=query(name);
 const row={province,year,sourceId,schoolCode,type:'plan'};
 expect(match(raw,row)).toBe(true);
 expect(query(raw)(raw,row)).toBe(true);
 for(const wrong of [{province:'湖南'},{type:'admission'},{year:2023},{sourceId:'other'},{schoolCode:'0000'},{schoolCode:null}]){
   expect(match(raw,{...row,...wrong})).toBe(false);
 }
 expect(match(raw+'(联合培养)',row)).toBe(false);
 expect(schoolNameFilter(name,[{name,code:'0000000000'}])(raw,row)).toBe(false);
});
it('does not turn two abolished institutions into current-year plans of the successor',()=>{
 // Single-school upgrades still change the entity and education level.
 expect(query('昆明科技职业大学')('云南经贸外事职业学院',{province:'黑龙江',year:2025,sourceId:'pubprov-heilongjiang-2025-physics',schoolCode:'5731',type:'plan'})).toBe(false);
 for(const year of [2024,2025]){
   expect(query('新疆工业职业技术大学')('新疆轻工职业技术学院',{province:'黑龙江',year,sourceId:'pubprov-heilongjiang-'+year+'-physics',schoolCode:'5908',type:'plan'})).toBe(false);
 }
 const match=query('应急管理大学');
 const row={province:'福建',year:2025,sourceId:'pubfj-2025-0-document-004',type:'plan'};
 for(const school of ['华北科技学院','防灾科技学院'])expect(match(school,row)).toBe(false);
});
type Heading=[string,number,string,string,string,string,string,string,number];
const evidence=JSON.parse(readFileSync('tests/fixtures/sources/admissions/province-headings.json','utf8')) as Heading[];
const db=(file:string)=>JSON.parse(readFileSync('dist/admissions-db/'+file,'utf8'));
it('checks published headings and provincial codes against the original source and the annual ministry register',()=>{
 const manifest=db('manifest.json');
 const registry=new Map(manifest.sources.map((x:{id:string;sha256:string})=>[x.id,x.sha256]));
 const counts=new Map<string,number>();
 const approved=new Set(evidence.map(r=>r[2]));
 for(const p of manifest.provinces)for(const part of p.files)if(part.type==='plan'){
   for(const r of db(part.file).records)if(approved.has(r.sourceId)){
      const k=JSON.stringify([p.province,part.year,r.sourceId,r.schoolCode,r.schoolName]);
      counts.set(k,(counts.get(k)??0)+1);
   }
 }
 const byId=new Map(identities.map(r=>[r.code,r.name]));
 const total:Record<string,number>={};
 const cache=new Map<string,ReturnType<typeof query>>();
 const seen=new Set<string>();
 for(const [province,year,sourceId,schoolCode,raw,code,canonical,digest,lines] of evidence){
   const key=JSON.stringify([province,year,sourceId,schoolCode,raw]);
   expect(seen.has(key)).toBe(false);seen.add(key);
   expect(byId.get(code)).toBe(canonical);
   expect(registry.get(sourceId)).toBe(digest);
   expect(counts.get(key)).toBe(lines);
   const match=cache.get(code)??query(canonical);cache.set(code,match);
   const row={province,year,sourceId,schoolCode,type:'plan'};
   expect(match(raw,row),key).toBe(true);
   expect(match(raw,{...row,schoolCode:'0000'}),key).toBe(false);
   expect(match(raw,{...row,type:'admission'}),key).toBe(false);
   total[province]=(total[province]??0)+lines;
 }
 expect(total).toEqual({福建:1463,西藏:1097,黑龙江:271});
});
it('前身四组历史计划保留省表原名，不能作为新校的当年计划',()=>{
  const name='湖北三峡职业技术大学',match=query(name),printed=query('湖北三峡职业技术学院');
  const manifest=db('manifest.json');
  for(const [province,year,count] of [['黑龙江',2024,5],['黑龙江',2025,3],['福建',2024,5],['福建',2025,3]] as const){
    const files=manifest.provinces.find((p:{province:string})=>p.province===province).files;
    const rows=[];
    for(const f of files)if(f.type==='plan'&&f.year===year){
      for(const r of db(f.file).records)if(printed(r.schoolName,r))rows.push(r);
    }
    expect(rows).toHaveLength(count);
    expect(rows.every(r=>r.schoolName==='湖北三峡职业技术学院'&&!match(r.schoolName,r))).toBe(true);
    expect(rows.reduce((n,r)=>n+r.planCount,0)).toBe(10);
    for(const r of rows)for(const wrong of [{sourceId:'other'},{type:'admission'},{year:2026},{schoolCode:'0000'},{province:'湖南'}]){
      expect(match(r.schoolName,{...r,...wrong})).toBe(false);
    }
  }
});
it('湖北三峡升格前各省只能由前身原名查询，不能把 2024、2025 的专科改为新校招生',()=>{
  const counts:Record<number,number>={2024:0,2025:0};
  const current=query('湖北三峡职业技术大学'),historical=query('湖北三峡职业技术学院');
  for(const p of db('manifest.json').provinces)for(const f of p.files)if(f.type==='plan'&&f.year<2026){
    for(const r of db(f.file).records)if(r.schoolName.startsWith('湖北三峡职业技术')){
      expect(current(r.schoolName,r),r.id).toBe(false);
      expect(historical(r.schoolName,r)).toBe(true);
      expect(r.educationLevel).toBe('专科');
      counts[r.year]=(counts[r.year]??0)+1;
    }
  }
  expect(counts).toEqual({2024:699+5+5,2025:452+3+3});
});
