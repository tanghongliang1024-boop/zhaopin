import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {recommend} from '../src/modules/admissions/domain/simulation.ts';
import {majorYear} from '../src/modules/admissions/domain/score-metrics.ts';
import {hrbeuHistory} from '../src/modules/admissions/adapters/hrbeu-history.ts';
const read=f=>JSON.parse(readFileSync(f,'utf8'));
const fixture=read('tests/data/hrbeu-475.json');
for(const province of ['湖南','湖北','江西']){
 test(province+' 哈工程兴海领军分方向对照官网最低分与掌上位次',()=>{
  const rows=read('admissions-db/manifest.json').provinces.find(p=>p.province===province).files.filter(f=>[2025,2026].includes(f.year)&&['admission','plan','rank'].includes(f.type)).flatMap(f=>read('admissions-db/'+f.file).records);
  const plans=recommend({province,year:'2026',subjects:['物理','化学','生物'],track:'新高考选科',score:'600'},rows).items.map(x=>x.plan);
  const history=hrbeuHistory(plans,2025),subset=fixture.filter(x=>x.raw.local_province_name===province);
  assert.equal(subset.length,province==='湖南'?7:8);
  assert.equal(history.records.length,subset.length);
  assert.equal(hrbeuHistory(plans,2024).records.length,0);
  for(const {id,raw,official} of subset){
   const p=plans.find(x=>x.id===id);
   assert.deepEqual(official.slice(0,5),['2025',province,'物理类','普通类',p.majorName.replace('兴海领军班','兴海领军')]);
   assert.equal(+official[5],raw.min);
   assert.ok(raw.spname.startsWith(official[4].slice(0,-1)));
   const h=rows.filter(r=>r.year===2025).concat(history.records);
   const v=majorYear(p,2025,h,[],null,null);
   assert.deepEqual([v.score,v.rank],[raw.min,raw.min_section]);
   assert.ok(v.comparisonNote.includes(official[4])&&v.comparisonNote.includes(official[6]));
   for(const patch of [{majorName:p.majorName.replace('兴海领军班','未来领军')},{campus:'异地校区'},{admissionType:'专项'},{category:'历史类'}])
    assert.equal(hrbeuHistory([{...p,...patch}],2025).records.length,0);
  }
 });
}
