import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {recommend} from '../src/modules/admissions/domain/simulation.ts';
const read=f=>JSON.parse(readFileSync(f,'utf8'));
const sample=read('tests/data/ordinary-109.json');
assert.equal(new Set(sample.map(r=>r[0])).size,109);
assert.equal(sample.reduce((n,r)=>n+r[4],0),230);
for(const province of ['湖南','湖北','江西']){
 test(province+' 普通本科计划按专业、校区、选科与校方人数核对',()=>{
  const rows=read('admissions-db/manifest.json').provinces.find(p=>p.province===province).files.filter(f=>f.year===2026&&['admission','plan','rank'].includes(f.type)).flatMap(f=>read('admissions-db/'+f.file).records);
  for(const first of ['历史','物理']){
   const run=data=>recommend({province,year:'2026',subjects:[first,'生物','地理'],track:'新高考选科',score:'610'},data).items;
   const items=run(rows);
   for(const [id,pv,cat,major,n,ref,title,subject,school,campus,type,batch] of sample){
    if(pv!==province)continue;
    const hits=items.filter(i=>i.plan.id===id);
    if(cat!==first+'类'){assert.equal(hits.length,0);continue}
    assert.equal(major,title);
    assert.ok(ref.includes('2025-plan'));
    assert.equal(subject,'首选'+first+'，再选不限');
    assert.equal(hits.length,1,id);
    const {plan,line,delta,kind}=hits[0];
    assert.deepEqual([plan.schoolName,plan.majorName,plan.planCount,plan.campus||'',plan.admissionType,plan.batch],[school,major,n,campus,type,batch]);
    assert.equal(kind,'普通类');
    assert.ok(!line&&!plan.groupCode&&delta===null);
    for(const patch of [{batch:'本科提前批'},{majorName:'其他专业'},{campus:'异地'},{admissionType:'国家专项'},{sourceId:'other'},{subjectRequirements:'化学必选'}])
     assert.equal(run([{...plan,...patch}]).length,0,id);
   }
  }
 });
}
