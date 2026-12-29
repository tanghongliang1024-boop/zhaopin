import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {majorHistory,recommend} from '../src/modules/admissions/domain/simulation.ts';
import {majorYear} from '../src/modules/admissions/domain/score-metrics.ts';
const read=f=>JSON.parse(readFileSync(f,'utf8'));
const fixture=read('tests/data/whu-482.json');
const db=f=>read('admissions-db/'+f);
for(const province of ['湖南','湖北','江西']){
 const rows=db('manifest.json').provinces.find(p=>p.province===province).files.filter(f=>[2025,2026].includes(f.year)&&['admission','plan','rank'].includes(f.type)).flatMap(f=>db(f.file).records);
 const h=rows.filter(r=>r.year===2025);
 const plans=recommend({province,year:'2026',subjects:['物理','化学','生物'],track:'新高考选科',score:'600'},rows).items.map(x=>x.plan);
 test(province+' 武大分方向核对，保留校方位次和掌上高考位次',()=>{
  const subset=fixture.filter(x=>x.score.sf===province);
  assert.equal(subset.length,province==='江西'?3:2);
  for(const x of subset){
   const p=plans.find(r=>r.id===x.id),old=h.find(r=>r.id===x.prior),score=h.find(r=>r.id===x.record);
   assert.deepEqual([p.majorName,p.majorCode,p.planCount],[x.current.zymc,x.current.zydm,x.current.jhrs]);
   assert.deepEqual([old.majorName,old.majorCode,old.planCount],[x.previous.zymc,p.majorCode,x.previous.jhrs]);
   assert.deepEqual([score.majorName,score.minScore,score.minRank],[old.majorName,+x.score.zdf,+x.score.zdfwc]);
   const v=majorYear(p,2025,h,[],null,null);
   assert.deepEqual([v.score,v.rank,v.seats],[x.raw.min,x.raw.min_section,old.planCount]);
   assert.ok(v.comparisonNote.includes(old.majorName));
   assert.ok(v.comparisonNote.includes(String(score.minRank)));
   // The 2025 standalone intake is useful history, but not a comparable 2026 priority.
   const changed=x.id==='whu-whu-plan-14-2026-da39a3-72';
   assert.equal(x.current.zslb!==x.previous.zslb,changed);
   assert.equal(Boolean(v.scopeChanged),changed,'招生类别变化不参与同位次排序 '+x.id);
   if(changed)assert.match(v.comparisonNote,/单设投档.*招生类型不同.*不参与上年同位次排序/);
   assert.deepEqual(majorHistory(h,p,2025).map(r=>r.id),[score.id]);
   for(const different of [{majorName:'机器人工程(具身机器人自强班)'},{majorName:'遥感科学与技术'},{majorCode:'000000'},{category:'历史类'},{admissionType:'国家专项计划'}])
    assert.ok(!majorHistory(h,{...p,...different},2025).some(r=>r.id===score.id));
   for(const bad of [h.filter(r=>r!==old),[...h,{...score,id:'duplicate'}],h.map(r=>r===old?{...r,majorCode:'999999'}:r)])
    assert.equal(majorYear(p,2025,bad,[],null,null).score,null);
  }
 });
}
