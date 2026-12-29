import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {recommend} from '../src/modules/admissions/domain/simulation.ts';
import {majorYear} from '../src/modules/admissions/domain/score-metrics.ts';
import {bnuHistory} from '../src/modules/admissions/adapters/bnu-history.ts';
const read=f=>JSON.parse(readFileSync(f,'utf8'));
const fixture=read('tests/data/bnu-452.json');
for(const province of ['湖南','湖北','江西']){
 test(province+' 北师大北京校区生物科学类分方向对照官网最低分与掌上位次',()=>{
  const rows=read('admissions-db/manifest.json').provinces.find(p=>p.province===province).files.filter(f=>[2025,2026].includes(f.year)&&['admission','plan','rank'].includes(f.type)).flatMap(f=>read('admissions-db/'+f.file).records);
  const plans=recommend({province,year:'2026',subjects:['物理','化学','生物'],track:'新高考选科',score:'600'},rows).items.map(x=>x.plan);
  const history=bnuHistory(plans,2025),subset=fixture.filter(x=>x.raw.local_province_name===province);
  assert.equal(subset.length,1);
  assert.equal(history.records.length,subset.length);
  assert.equal(bnuHistory(plans,2024).records.length,0);
  for(const {id,raw,school,line} of subset){
   const p=plans.find(x=>x.id===id);

   assert.equal(history.records[0].referencePlanId,id);
   assert.equal(history.sources[0].url,school);
   assert.equal(raw.min,({湖南:638,湖北:626,江西:617})[province]);
   assert.ok(rows.find(r=>r.id===line).minScore<=raw.min);
   const v=majorYear(p,2025,rows.filter(r=>r.year===2025).concat(history.records),[],null,null);
   assert.deepEqual([v.score,v.rank],[raw.min,raw.min_section]);
   assert.ok(v.comparisonNote.includes('北京校区'));
   for(const patch of [{majorName:'生物科学类'},{campus:'珠海校区'},{admissionType:'国家专项'},{category:'历史类'},{year:2025}])
    assert.equal(bnuHistory([{...p,...patch}],2025).records.length,0);
  }
 });
}
