import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {recommend} from '../src/modules/admissions/domain/simulation.ts';
const read=f=>JSON.parse(readFileSync(f,'utf8'));
const evidence=read('tests/data/jxnu-448.json');
assert.equal(evidence.length,56);
assert.equal(evidence.reduce((n,r)=>n+r[4],0),231);
const physics=read('tests/data/jxnu-physics.json');
assert.equal(physics.length,18);
assert.equal(physics.reduce((n,r)=>n+r[4],0),142);
assert.equal(physics.filter(r=>r[7]==='首选物理，再选化学').length,15);
for(const province of ['湖南','湖北','江西']){
 test(province+' 江西师大普通计划只展示已核对的专业与当年人数',()=>{
  const rows=read('admissions-db/manifest.json').provinces.find(p=>p.province===province).files.filter(f=>f.year===2026&&['admission','plan','rank'].includes(f.type)).flatMap(f=>read('admissions-db/'+f.file).records);
  for(const first of ['物理','历史']){
   const category=first+'类';
   const expected=evidence.filter(r=>r[1]===province&&r[2]===category);
   for(const [, , ,major,,ref,title,subject] of expected){
    assert.equal(major,title);
    assert.ok(ref.includes('2025-plan'));
    assert.equal(subject,'首选'+first+'，再选不限');
   }
   const run=(data,other)=>recommend({province,year:'2026',subjects:[first,...other],track:'新高考选科',score:'610'},data).items.filter(i=>i.plan.schoolName==='江西师范大学'&&i.plan.admissionType==='普通');
   for(const pair of [['化学','生物'],['地理','思想政治']]){
    const extra=physics.filter(r=>r[1]===province&&r[2]===category&&(pair.includes('化学')||r[7]==='首选物理，再选不限'));
    for(const [, , ,major,,ref,title] of extra){
     assert.equal(major,title);
     assert.ok(ref.includes('2025-plan'));
    }
    const items=run(rows,pair);
    assert.deepEqual(items.map(i=>[i.plan.id,i.plan.majorName,i.plan.planCount]).sort(),expected.concat(extra).map(r=>[r[0],r[3],r[4]]).sort());
    for(const i of items){
     assert.equal(i.kind,'普通类');
     assert.ok(!i.line&&i.delta===null&&!i.plan.groupCode);
    }
   }
   const p=rows.find(x=>x.id===expected[0][0]);
   for(const patch of [{campus:'其他校区'},{batch:'本科提前批'},{majorName:'法学（国家专项）'},{sourceId:'other'},{subjectRequirements:'化学必选'}])
    assert.equal(run([{...p,...patch}],['地理','生物']).length,0);
  }
 });
}
