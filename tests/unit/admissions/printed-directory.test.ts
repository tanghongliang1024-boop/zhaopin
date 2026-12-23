import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {runInNewContext} from 'node:vm';
import {schoolNameFilter} from '../../../src/modules/admissions/domain/school-query';

type Link={raw:string;scope:string;related:string;province:string;year:number;count:number};
const page={window:{} as {GaojiuMajorQuery:{printedPlans:(q:string,exact?:boolean)=>Link[]}}};
runInNewContext(readFileSync('dist/major-query.js','utf8'),page);
const {printedPlans}=page.window.GaojiuMajorQuery;
it('宁夏工商按年度列出前身，2024 七省不混入现校',()=>{
 const related=printedPlans('宁夏工商职业技术大学',true);
 expect(related.filter(r=>r.year===2025)).toEqual([{raw:'宁夏工商职业技术学院',scope:'历史前身',related:'宁夏工商职业技术大学',province:'宁夏',year:2025,count:47}]);
 const a=related.filter(r=>r.year===2024);
 expect(a.map(r=>[r.province,r.count]).sort()).toEqual([['宁夏',82],['新疆',15],['甘肃',10],['河北',6],['河南',4],['四川',3],['山东',1]].sort());
 expect(a.every(r=>r.raw==='宁夏工商职业技术学院'&&r.year===2024&&r.scope==='历史前身')).toBe(true);
});
it('preserves conflicting names, brackets and history without attaching them to the main school',()=>{
 const old=printedPlans('昆明科技职业大学',true);
 expect(old.filter(r=>r.raw==='云南经贸外事职业学院'&&r.province==='黑龙江')).toEqual([
   {raw:'云南经贸外事职业学院',scope:'历史前身',related:'昆明科技职业大学',province:'黑龙江',year:2025,count:2},
   {raw:'云南经贸外事职业学院',scope:'历史前身',related:'昆明科技职业大学',province:'黑龙江',year:2024,count:4}
 ]);
 expect(printedPlans('内蒙古科技大学',true).some(r=>r.raw==='内蒙古科技大学包头医学院')).toBe(false);
 expect(printedPlans('包头医学院')[0]).toMatchObject({scope:'独立法人',related:''});
 expect(printedPlans('合肥工业大学',true)).toContainEqual(expect.objectContaining({raw:'合肥工业大学[宣城校区]',province:'黑龙江',year:2026,count:7}));
 expect(printedPlans('上海交通大学',true)).toContainEqual(expect.objectContaining({raw:'上海交通大学医学院',province:'黑龙江',year:2026,count:5}));
 expect(printedPlans('香港城市大学',true)).toContainEqual(expect.objectContaining({province:'福建',year:2025,count:7,related:''}));
 expect(printedPlans('不存在的院校')).toEqual([]);
});
it('reconciles 637 original and 29 newly documented campus province-year selections with the published records, separately from catalogue rows',()=>{
 const directory=printedPlans('');
 const names=new Set(directory.map(r=>r.raw));
 expect(names.size).toBe(214);
 expect(directory.length).toBe(571+50+8+8+29);
 const key=(name:string,province:string,year:number)=>JSON.stringify([name,province,year]);
 const counts=new Map<string,number>(),scopes:Record<string,number>={};
 const db=(f:string)=>JSON.parse(readFileSync('dist/admissions-db/'+f,'utf8'));
 const env={window:{} as {GaojiuAdmissionsData:{schools:{name:string;code:string;ownership?:string}[]}}};
 runInNewContext(readFileSync('dist/admissions-data.js','utf8'),env);
 const schools=env.window.GaojiuAdmissionsData.schools;
 const matches=new Map([...names].map(name=>[name,schoolNameFilter(name,schools)]));
 const parents=new Map(directory.filter(r=>r.related).map(r=>[r.raw,schoolNameFilter(r.related,schools,'link')]));
 let campusHits=0;
 const related=new Map(directory.filter(r=>r.related).map(r=>[r.raw,schoolNameFilter(r.related,schools)]));
 for(const p of db('manifest.json').provinces)for(const f of p.files)if(f.type==='plan'){
   for(const r of db(f.file).records)if(names.has(r.schoolName)){
     const k=key(r.schoolName,p.province,f.year);
     expect(matches.get(r.schoolName)!(r.schoolName,r)).toBe(true);
     expect(parents.get(r.schoolName)?.(r.schoolName,r)??false).toBe(false);
     const isZhuhai=r.schoolName.startsWith('北京师范大学(珠海校区)')&&r.year===2026;
     expect(related.get(r.schoolName)?.(r.schoolName,r)??false).toBe(isZhuhai);
     if(isZhuhai)campusHits++;
     counts.set(k,(counts.get(k)??0)+1);
   }
 }
 for(const a of directory){
    const k=key(a.raw,a.province,a.year);
    expect(counts.get(k),k).toBe(a.count);
    counts.delete(k);
    scopes[a.scope]=(scopes[a.scope]??0)+a.count;
 }
 expect(counts.size).toBe(0);
 expect(campusHits).toBe(32+436+18);
 expect(scopes).toEqual({'历史前身':1406+1151+86+121+47,'分校区':1304+454,'境外分校':74,'院系':186,'香港院校':106,'独立法人':45,'军警院校':1637});
});
