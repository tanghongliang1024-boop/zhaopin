import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {recommend} from '../src/modules/admissions/domain/simulation.ts';
const read=f=>JSON.parse(readFileSync(f,'utf8'));
test('湖南第一师范学院非定向普通计划不得合计专项',()=>{
 const sample=read('tests/data/hnfnu-ordinary.json');
 assert.equal(sample.length,10);
 assert.equal(sample.reduce((n,r)=>n+r[4],0),313);
 const province='湖南';
 const rows=read('admissions-db/manifest.json').provinces.find(p=>p.province===province).files.filter(f=>f.year===2026&&['admission','plan','rank'].includes(f.type)).flatMap(f=>read('admissions-db/'+f.file).records);
 for(const first of ['物理','历史']){
  const run=data=>recommend({province,year:'2026',subjects:[first,'生物','地理'],track:'新高考选科',score:'610'},data).items;
  const items=run(rows);
  for(const [id,,cat,major,n,ref,title,subject] of sample){
   if(cat!==first+'类')continue;
   assert.equal(major,title);
   assert.ok(ref.includes('2025-plan'));
   assert.equal(subject,'首选'+first+'，再选不限');
   const hits=items.filter(i=>i.plan.id===id);
   assert.equal(hits.length,1,id);
   const {plan,line,delta}=hits[0];
   assert.deepEqual([plan.majorName,plan.planCount,plan.category],[major,n,cat]);
   assert.ok(!line&&!plan.groupCode&&delta===null);
   for(const patch of [{batch:'本科提前批'},{majorName:'会计学（专项）'},{admissionType:'国家专项'},{sourceId:'other'},{subjectRequirements:'化学必选'}])
    assert.equal(run([{...plan,...patch}]).length,0);
  }
 }
});
