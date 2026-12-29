import {recommend} from '../src/modules/admissions/domain/simulation.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {majorYear} from '../src/modules/admissions/domain/score-metrics.ts';
import {eolHistory} from '../src/modules/admissions/adapters/eol-history.ts';
const read=f=>JSON.parse(readFileSync('admissions-db/'+f,'utf8'));
test('掌上高考历史参考逐项核对，禁止跨计划或年度复用',()=>{
 const expected=JSON.parse(readFileSync('tests/data/eol-686.json','utf8'));
 const rows=read('manifest.json').provinces.filter(p=>['湖南','湖北'].includes(p.province)).flatMap(p=>p.files.filter(f=>f.type==='rank'||f.type==='plan'||f.type==='admission').flatMap(f=>read(f.file).records));
 assert.equal(expected.length,48);
 assert.equal(new Set(expected.map(x=>x.raw.id)).size,48);
 for(const {id,raw,url} of expected){
  const source=rows.find(r=>r.id===id);
 const subjects=[source.category.slice(0,2),'化学','思想政治'];
 const p=recommend({province:source.province,year:'2026',subjects,track:'新高考选科',score:'600'},rows).items.find(item=>item.plan.id===id)?.plan;
 assert.ok(p,id);
  assert.deepEqual([p.schoolName,p.category,p.province,p.majorName],[raw.name,raw.local_type_name,raw.local_province_name,raw.spname]);
  const y=raw.year,extra=eolHistory(p.province,y);
  const h=rows.filter(r=>r.year===y&&r.province===p.province).concat(extra.records);
  const v=majorYear(p,y,h,[],null,null);
  if(raw.id==='gkspecialscore20241416107'){
    assert.equal(raw.min,439);
    assert.equal(v.score,null,'低于湖北03组首投459分，轮次未明，隔离');
    continue;
  }
  assert.deepEqual([v.score,v.rank],[raw.min,raw.min_section],id);
  assert.match(v.comparisonNote,/掌上高考/);
  if(id==='cnu-2026-3d49500391-43-10'&&y===2025)assert.equal(v.scopeChanged,undefined,'来源附注不改变口径');
  const record=extra.records.find(r=>r.id===raw.id);
  assert.equal(extra.sources.find(s=>s.id===record.sourceId).url,url);
  assert.ok(record.sourceLocator.includes(raw.local_batch_name+' '+raw.sg_name));
  assert.ok(!record.batch||record.batch===raw.local_batch_name);
  const before=majorYear(p,y,h.filter(r=>r!==record),[],null,null);
  assert.equal(v.seats,before.seats,id);
  assert.equal(majorYear({...p,id:'other'},y,extra.records,[],null,null).score,null);
  assert.equal(eolHistory(p.province,2026).records.length,0);
 }
});
