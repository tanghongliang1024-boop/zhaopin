import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {expect,it} from 'vitest';
import {summarizeMajorPlans,majorCodeLookup,majorPlanIndex} from '../../../src/modules/admissions/domain/major-query';

const entries=[
  {code:'120801',name:'电子商务',level:'bachelor'},
  {code:'530701',name:'电子商务',level:'college'},
  {code:'330701',name:'电子商务',level:'vocational-bachelor'},
  {code:'510209',name:'人工智能技术应用',level:'college'},
  {code:'310209',name:'人工智能工程技术',level:'vocational-bachelor'},
  {code:'040117TK',name:'人工智能教育',level:'bachelor'}
] as const;
const sample={schoolName:'甲大学',province:'福建',year:2026,type:'plan',level:'major',majorName:'电子商务'};
it('routes the same name by education level, independently of input order, and rejects conflicts',()=>{
 const input=[
   {...sample,educationLevel:'本科'},
   {...sample,schoolName:'乙学院',educationLevel:'专科',majorName:'电子商务（合作办学）'},
   {...sample,schoolName:'丙校',educationLevel:'职业本科'},
   {...sample,schoolName:'丁校',educationLevel:'高职本科'},
   {...sample,schoolName:'戊校',educationLevel:'本科层次职业教育'},
   {...sample,educationLevel:'本科',batch:'高职（专科）批'},
   {...sample,educationLevel:'预科'},sample,
   {...sample,educationLevel:'本科',type:'admission'},
   {...sample,level:'group',educationLevel:'专科'},
   {...sample,majorName:'计算机类',text:'含人工智能工程技术',educationLevel:'职业本科'},
   {...sample,majorName:'人工智能教育',educationLevel:'专科'}
 ];
 const result={'120801':[['福建',2026,1,['甲大学']]],'530701':[['福建',2026,1,['乙学院']]],'330701':[['福建',2026,3,['丙校','丁校','戊校']]]};
 expect(summarizeMajorPlans(entries,input)).toEqual(result);
 expect(summarizeMajorPlans([...entries].reverse(),input)).toEqual(result);
});
it('keeps actual 2026 school and province examples in their own programme levels',()=>{
 const db=(file:string)=>JSON.parse(readFileSync('dist/admissions-db/'+file,'utf8'));
 const env={window:{} as {GaojiuAdmissionsData:{schools:{name:string,level:string}[]}}};
 runInNewContext(readFileSync('dist/admissions-data.js','utf8'),env);
 const controls=[
   ['天津','天津海运职业学院','电子商务',5,'530701'],
   ['天津','江西农业大学南昌商学院','电子商务',1,'120801'],
   ['河北','重庆财经职业学院','人工智能技术应用',1,'510209'],
   ['黑龙江','上海中侨职业技术大学','人工智能工程技术',1,'310209'],
   ['黑龙江','兰州石化职业技术大学','电子商务',2,'330701']
 ] as const;
 const selected=[];
 for(const p of db('manifest.json').provinces)if(['河北','黑龙江','天津'].includes(p.province))
   for(const f of p.files)if(f.type==='plan'&&f.year===2026)
     for(const r of db(f.file).records)if(controls.some(([prov,school,name,seats])=>r.province===prov&&r.schoolName===school&&r.majorName===name&&r.planCount===seats))selected.push(r);
 const index=db('../major-coverage.json').byCode;
 for(const [prov,school,name,seats,code] of controls){
   const rows=selected.filter(r=>r.province===prov&&r.schoolName===school&&r.majorName===name&&r.planCount===seats);
   expect(rows.length).toBeGreaterThan(0);
   expect(Object.keys(summarizeMajorPlans(entries,rows,env.window.GaojiuAdmissionsData.schools))).toEqual([code]);
   expect(index[code]).toEqual(expect.arrayContaining([[prov,2026,expect.any(Number),expect.any(Array)]]));
 }
});
it('uses the published undergraduate scope only on the verified institution, year and track',()=>{
 const rows=[
  {code:'100201K',name:'临床医学',level:'bachelor'},
  {code:'520101K',name:'临床医学',level:'college'},
  {code:'030101K',name:'法学',level:'bachelor'}
 ];
 const hust={...sample,schoolName:'华中科技大学',sourceId:'hust-plans',majorName:'临床医学',admissionType:'普通类'};
 const art={...sample,educationLevel:'本科',schoolName:'景德镇艺术职业大学',majorName:'法学'};
 const outputs=summarizeMajorPlans(rows,[
   hust,{...hust,admissionType:'高职专科'},{...hust,year:2027},{...hust,schoolName:'甲大学'},
   {...hust,sourceId:'other'},{...hust,admissionType:'未注明'},{...hust,educationLevel:'职业本科'},
   art,{...art,educationLevel:'职业本科'}
 ],[{name:'景德镇艺术职业大学',level:'本科'}]);
 expect(outputs).toEqual({'100201K':[['福建',2026,1,['华中科技大学']]],'520101K':[['福建',2026,1,['华中科技大学']]],'030101K':[['福建',2026,1,['景德镇艺术职业大学']]]});
});
it('retains every unlabelled same-name undergraduate row in reviewed source years',()=>{
 const env={window:{} as {GaojiuAdmissionsData:{majors:{name:string,level:string,code:string}[],schools:{name:string,level:string}[]}}};
 runInNewContext(readFileSync('dist/admissions-data.js','utf8'),env);
 const {majors,schools}=env.window.GaojiuAdmissionsData;
 const lookup=majorCodeLookup(majors,schools);
 const db=(file:string)=>JSON.parse(readFileSync('dist/admissions-db/'+file,'utf8'));
 const nonOrdinary=new Set(majors.filter(m=>m.level!=='bachelor').map(m=>m.name));
 const shared=new Map(majors.filter(m=>m.level==='bachelor'&&nonOrdinary.has(m.name)).map(m=>[m.name,m.code]));
 const totals:Record<string,number[]>={};
 const known:Record<string,string>={};
 for(const p of db('manifest.json').provinces)for(const part of p.files)if(part.type==='plan'){
   for(const r of db(part.file).records){
     if(r.id==='hust-plans-26756'||r.id==='pubroot-bjtu-bjtu-2026-北京-21')known[r.id]=lookup(r)??'';
     if(r.educationLevel||/本科|专科|高职/.test([r.batch,r.admissionType].join(' '))||r.level!=='major')continue;
     const code=shared.get((r.majorName??'').split(/[（(]/)[0].trim());
     if(!code||lookup(r)!==code)continue;
     const counts=totals[r.schoolName]??=[0,0,0];
     const i=part.year-2024;counts[i]=(counts[i]??0)+1;
   }
 }
 expect(known).toEqual({'hust-plans-26756':'100201K','pubroot-bjtu-bjtu-2026-北京-21':'130508'});
 expect(totals).toEqual({'华中科技大学':[188,215,263],'北京交通大学':[0,0,17],'中国矿业大学':[16,11,9],
   '华北电力大学':[0,162,147],'上海电力大学':[5,5,0],'西南交通大学':[50,92,108],'中国石油大学（华东）':[0,0,3],
   '长沙理工大学':[11,7,7],'南昌大学':[265,268,283],'南京理工大学':[0,0,21],'武汉理工大学':[0,0,77],'武汉大学':[12,6,7]});
});
it('shows ambiguous plans of a university offering both bachelor tracks as separate leads on both pages',()=>{
 const entries=[{code:'130502',name:'视觉传达设计',level:'bachelor'},{code:'350102',name:'视觉传达设计',level:'vocational-bachelor'}];
 const row={...sample,schoolName:'景德镇艺术职业大学',majorName:'视觉传达设计',educationLevel:'本科'};
 const lookup=majorCodeLookup(entries,[{name:row.schoolName,level:'本科'}]);
 expect(lookup(row)).toBeUndefined();
 expect(lookup({...row,educationLevel:'普通本科'})).toBe('130502');
 expect(lookup({...row,educationLevel:'职业本科'})).toBe('350102');
 // Reproduce the entire 47-line ambiguous set on an unverified publication.
 const env={window:{} as {GaojiuAdmissionsData:{majors:{name:string,level:string,code:string}[],schools:{name:string,level:string}[]}}};
 runInNewContext(readFileSync('dist/admissions-data.js','utf8'),env);
 const {majors,schools}=env.window.GaojiuAdmissionsData;
 const evidence=JSON.parse(readFileSync('tests/fixtures/sources/admissions/jdz-degree-plans.json','utf8'));
 const unknown=evidence.records.map((r:typeof row)=>({...r,type:'plan',level:'major',id:'new',sourceId:'new'}));
 const index=majorPlanIndex(majors,unknown,schools);
 for(const [a,b,count] of [['130507','350101',6],['130508','350103',6],['130502','350102',6],['130510TK','350113',6],
   ['130201','350201',6],['040203','370301',6],['080916T','310208',3],['130504','350104',3],
   ['050306T','360101',2],['020401','330501',1],['120202','330602',1],['120801','330701',1]] as const){
   for(const code of [a,b]){
     const leads=index.unresolved[code]!;
     expect(leads.filter(v=>v[3].includes(row.schoolName)).reduce((n,v)=>n+v[2],0)).toBe(count);
     expect((index.byCode[code]??[]).flatMap((v:[string,number,number,string[]])=>v[3])).not.toContain(row.schoolName);
   }
 }
});
// Nanchang Institute of Science and Technology's register (p.5, item 34)
// https://jwc.ncpu.edu.cn/uploadfile/2025/03/28/1743127366594225.pdf
it('separates the 2026 Fujian vocational VR degree from three earlier college groups',()=>{
 const entries=[{name:'虚拟现实技术',code:'080916T',level:'bachelor'},{name:'虚拟现实技术',code:'310208',level:'vocational-bachelor'},
   {name:'虚拟现实技术应用',code:'510208',level:'college'}];
 const db=(file:string)=>JSON.parse(readFileSync('dist/admissions-db/'+file,'utf8'));
 const rows=db('manifest.json').provinces.find((p:{province:string})=>p.province==='福建').files
   .filter((f:{type:string})=>f.type==='plan').flatMap((f:{file:string})=>db(f.file).records)
   .filter((r:{schoolName:string;majorName:string})=>r.schoolName==='南昌工学院'&&r.majorName?.startsWith('虚拟现实'));
 expect(rows).toHaveLength(4);
 const lookup=majorCodeLookup(entries);
 const row=rows.find((r:{year:number})=>r.year===2026);
 expect(row).toMatchObject({schoolCode:'3398',majorName:'虚拟现实技术',planCount:6});
 expect(lookup(row)).toBe('310208');
 expect(lookup({...row,schoolName:'另一学院'})).toBe('080916T');
 for(const other of rows)if(other.year<2026)expect(lookup(other)).toBe('510208');
});
it('uses the annual school table to disambiguate the split provincial bachelor plans',()=>{
 const env={window:{} as {GaojiuAdmissionsData:{majors:{name:string,level:string,code:string}[],schools:{name:string,level:string}[]}}};
 runInNewContext(readFileSync('dist/admissions-data.js','utf8'),env);
 const {majors,schools}=env.window.GaojiuAdmissionsData;
 const db=(file:string)=>JSON.parse(readFileSync('dist/admissions-db/'+file,'utf8'));
 const lookup=majorCodeLookup(majors,schools);
 const school='景德镇艺术职业大学';
 const evidence=JSON.parse(readFileSync('tests/fixtures/sources/admissions/jdz-degree-plans.json','utf8'));
 const found=new Map();
 for(const p of db('manifest.json').provinces)if(['福建','黑龙江'].includes(p.province)){
   for(const f of p.files)if(f.type==='plan')for(const r of db(f.file).records)
     if(r.schoolName===school&&r.educationLevel==='本科')found.set(r.id,r);
 }
 expect(found.size).toBe(99);
 const regular=new Set(majors.filter(m=>m.level==='bachelor').map(m=>m.name));
 const onlyVocational=[...found.values()].filter(r=>!regular.has(r.majorName));
 expect(onlyVocational).toHaveLength(43);
 for(const r of onlyVocational){
   expect(lookup(r)).toBe(majors.find(m=>m.level==='vocational-bachelor'&&m.name===r.majorName)?.code);
   expect(lookup(r)).toBeTruthy();
   found.delete(r.id);
 }
 expect(found.size).toBe(56);
 expect(new Set(evidence.records.map((r:{id:string})=>r.id))).toEqual(new Set(found.keys()));
 const hits:Record<string,number>={};
 const music:Record<string,number>={};
 for(const original of evidence.records){
   const r=found.get(original.id);
   const {year,schoolCode,province,category,majorName,planCount,sourceId,provinceMajorCode,code}=original;
   expect(r).toMatchObject({year,schoolCode,province,category,majorName,planCount,sourceId,majorCode:provinceMajorCode});
   expect(lookup(r),original.id).toBe(code);
   hits[code]=(hits[code]??0)+1;
   if(original.subtotal)music[year]=(music[year]??0)+planCount;
   if(majorName==='陶瓷艺术设计'){
     expect(code).toBe(province==='黑龙江'&&year===2026?'350113':'130510TK');
     for(const change of [{schoolCode:'0000'},{province:'湖南'},{sourceId:'other'},{year:2027},{id:'unverified'},{planCount:0},{majorCode:'XXX'},{category:'other'}])
       expect(lookup({...r,...change})).toBeUndefined();
   }
 }
 expect(music).toEqual({2024:4,2025:9});
 expect(hits).toEqual({'350101':6,'350102':6,'350103':6,'350201':6,'370301':6,'130510TK':5,'350104':3,'130402':3,'130403':3,
   '310208':3,'360101':2,'330501':1,'330602':1,'330701':1,'130503':1,'030101K':1,'130310':1,'350113':1});
});

it('未审的单校批次例外不能让学历与批次冲突的 6 张原表直接连接专业代码',()=>{
 const env={window:{} as {GaojiuAdmissionsData:{majors:{name:string,level:string,code:string}[],schools:{name:string,level:string}[]}}};
 runInNewContext(readFileSync('dist/admissions-data.js','utf8'),env);
 const {majors,schools}=env.window.GaojiuAdmissionsData;
 const lookup=majorCodeLookup(majors,schools);
 const db=(file:string)=>JSON.parse(readFileSync('dist/admissions-db/'+file,'utf8'));
 const target=db('manifest.json').provinces.find((p:{province:string})=>p.province==='黑龙江');
 const sizes:Record<string,number>={};
 const unverified:string[]=[];
 for(const f of target.files)if(f.type==='plan')for(const row of db(f.file).records){
   if(row.schoolName!=='黑龙江公安警官职业学院'||row.year<2024||row.year>2026)continue;
   const key=row.year+row.category;
   sizes[key]=(sizes[key]??0)+1;
   expect([row.educationLevel,row.batch,row.admissionType]).toEqual(['专科','普通类本科提前批','省内公安院校']);
   if(lookup(row)!==undefined)unverified.push(row.id);
 }
 expect(sizes).toEqual({'2024历史类':45,'2024物理类':110,'2025历史类':55,'2025物理类':111,'2026历史类':55,'2026物理类':111});
 expect(unverified.length,unverified.slice(0,3).join(' ')).toBe(0);
});
