import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {recommend} from '../src/modules/admissions/domain/simulation.ts';
const read=f=>JSON.parse(readFileSync(f,'utf8'));
const sample=read('tests/data/physics-20.json');
// Same school and major as the 27-seat ordinary plan, but separate quotas.
const excluded=new Map([
  ['invschool-9c71155ee63b787f-1',['国家专项计划',9]],
  ['invschool-9c71155ee63b787f-15',['地方专项计划',18]]
]);
assert.equal(new Set(sample.map(r=>r[0])).size,20);
assert.equal(sample.reduce((n,r)=>n+r[4],0),917);
assert.equal(sample.filter(r=>r[7]==='首选物理，再选化学').length,19);
for(const province of ['湖南']){
 test(province+' 物理普通计划按原专业代号、校区及再选化学要求展示',()=>{
  const rows=read('admissions-db/manifest.json').provinces.find(p=>p.province===province).files.filter(f=>f.year===2026&&['admission','plan','rank'].includes(f.type)).flatMap(f=>read('admissions-db/'+f.file).records);
  assert.equal(excluded.size,2);
  for(const [id,[kind,seats]] of excluded){
   const matches=rows.filter(row=>row.id===id);
   assert.equal(matches.length,1,id);
   const [special]=matches;
   assert.deepEqual([special.schoolName,special.majorName,special.category,special.admissionType.split(' / ')[0],special.planCount],
    ['湖南第一师范学院','金融科技','物理类',kind,seats],id);
  }
  const run=(data,subjects)=>recommend({province,year:'2026',subjects,track:'新高考选科',score:'610'},data).items;
  for(const subjects of [['物理','化学','生物'],['物理','地理','生物'],['历史','化学','生物'],['化学','物理','生物'],['生物','化学','历史']]){
   const items=run(rows,subjects);
   for(const id of excluded.keys()){
    assert.equal(items.some(i=>i.plan.id===id),false,id+' 专项不能加入普通计划');
   }
   for(const [id,pv,cat,major,n,ref,title,subject,school,campus,type,batch,code,raw] of sample){
    if(pv!==province)continue;
    const hits=items.filter(i=>i.plan.id===id);
    assert.equal(major,title);
    assert.ok(ref.includes('2025-plan'));
    const ok=subjects.includes('物理')&&(subject==='首选物理，再选不限'||subjects.includes('化学'));
    assert.equal(hits.length,Number(ok),id);
    if(!ok)continue;
    const {plan,line,delta,kind}=hits[0];
    assert.deepEqual([plan.schoolName,plan.majorName,plan.planCount,plan.campus||'',plan.admissionType,plan.batch,plan.universityMajorCode||'',plan.subjectRequirements],[school,major,n,campus,type,batch,code,raw]);
    assert.equal(kind,'普通类');
    assert.ok(!line&&!plan.groupCode&&delta===null);
    for(const patch of [{universityMajorCode:'S5'},{batch:'本科提前批'},{campus:'异地'},{admissionType:'国家专项'},{subjectRequirements:'思想政治必选'}])
     assert.equal(run([{...plan,...patch}],subjects).length,0,id);
   }
  }
 });
}
