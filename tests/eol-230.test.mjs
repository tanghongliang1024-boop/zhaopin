import {recommend} from '../src/modules/admissions/domain/simulation.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {majorYear} from '../src/modules/admissions/domain/score-metrics.ts';
import {eolHistory} from '../src/modules/admissions/adapters/eol-history.ts';
const read=f=>JSON.parse(readFileSync('admissions-db/'+f,'utf8'));
test('专业方向和历史组线逐项核对，禁止跨计划或年度复用',()=>{
 const expected=JSON.parse(readFileSync('tests/data/eol-230.json','utf8'));
 const rows=read('manifest.json').provinces.filter(p=>['湖南','湖北','江西'].includes(p.province)).flatMap(p=>p.files.filter(f=>f.type==='rank'||f.type==='plan'||f.type==='admission').flatMap(f=>read(f.file).records));
 assert.equal(expected.length,77);
 assert.equal(new Set(expected.map(x=>x.id)).size,55);
 assert.equal(new Set(expected.map(x=>x.raw.id)).size,77);
  const published=new Set();
 for(const {id,raw,url,groupId,major,accepted} of expected){
  const group=rows.find(r=>r.id===groupId);
  if(!groupId){
   assert.equal(accepted,false);
   assert.ok(!eolHistory(raw.local_province_name,raw.year).records.some(x=>x.id===raw.id));
   continue;
  }
  assert.equal(group.schoolName,raw.name);
  assert.ok(group && group.level==='group' && group.year===raw.year && group.province===raw.local_province_name);
  assert.equal(group.category,raw.local_type_name);
  assert.ok(group.groupCode.endsWith(raw.sg_name.slice(1,-1)));
  const source=rows.find(r=>r.id===id&&r.year===2026);
 const subjects=[source.category.slice(0,2),'化学','生物'];
 const p=recommend({province:source.province,year:'2026',subjects,track:'新高考选科',score:'600'},rows).items.find(item=>item.plan.id===id)?.plan;
 assert.ok(p,id);
  assert.deepEqual([p.schoolName,p.category,p.province,p.majorName],[raw.name,raw.local_type_name,raw.local_province_name,major]);
  const y=raw.year,extra=eolHistory(p.province,y);
  const h=rows.filter(r=>r.year===y&&r.province===p.province).concat(extra.records);
  const v=majorYear(p,y,h,[],null,null);
  const norm=s=>s.replaceAll('（','(').replaceAll('）',')').replaceAll(' ','');
  const label=norm(raw.spname).replace('(中外合作办学或国际项目)','');
  const direction=norm(major);
  assert.ok(label===direction||label.startsWith(direction+'(')||label.startsWith(direction.slice(0,-1)+'；'));
  assert.equal(raw.spname.includes('中外合作'),major.includes('中外合作'));
  assert.doesNotMatch(raw.spname+raw.zslx_name,/专项|工匠|定向|预科|民族班|公费/);
  assert.equal(majorYear(p,y,h.filter(r=>r.id!==raw.id),[],null,null).score,null);
  if(!group.minScore){
   assert.equal(group.id,'hn-2025-u-r4678');
   assert.equal(accepted,false);
   assert.equal(v.score,null);
   continue;
  }
  if(raw.min<group.minScore){
   assert.equal(raw.id,'gkspecialscore20241175569');assert.equal(accepted,false);
   assert.equal(v.score,null,'低于首投，轮次未核');
   continue;
  }
  assert.equal(accepted,true);published.add(id);
  assert.deepEqual([v.score,v.rank],[raw.min,raw.min_section],id);
  assert.match(v.comparisonNote,/掌上高考/);
  const record=extra.records.find(r=>r.id===raw.id);
  assert.equal(extra.sources.find(s=>s.id===record.sourceId).url,url);
  assert.ok(record.sourceLocator.includes(raw.local_batch_name+' '+raw.sg_name));
  assert.ok(record.sourceLocator.includes(raw.spname));
  assert.ok(!record.batch||record.batch===raw.local_batch_name);
  const before=majorYear(p,y,h.filter(r=>r!==record),[],null,null);
  assert.equal(v.seats,before.seats,id);
  assert.equal(majorYear({...p,id:'other'},y,extra.records,[],null,null).score,null);
  assert.equal(eolHistory(p.province,2026).records.length,0);
 }
 assert.equal(published.size,52);
});
