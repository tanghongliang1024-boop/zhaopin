// Merge the three verified national education catalogues. Preserve curated fields and stable IDs.
import {readFileSync, writeFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';
import {createHash} from 'node:crypto';

const path = 'dist/admissions-data.js';
const original = readFileSync(path, 'utf8');
const match = /^window\.GaojiuAdmissionsData = (\{.*\});$/m.exec(original);
assert(match, 'Unexpected admissions catalogue format');
const data = JSON.parse(match[1]);
const read = name => JSON.parse(readFileSync('src/modules/career-atlas-v4/data/' + name, 'utf8'));
const catalogues=read('education.json');
const {bachelor}=catalogues;
const pairs = bachelor.map(([code, name]) => [code, name]).sort();
assert.equal(createHash('sha256').update(JSON.stringify(pairs)).digest('hex'),
  'e99e1c127c27cea7ced77b08c88a79b192560caf63817adf768d26c60b32426f', 'Recheck MOE 2026 before importing');
const existing = new Map(data.majors.map(m => [m.code, m]));
assert.equal(existing.size, data.majors.length);
const sourcePdf = read('education-sources.json')['moe-majors.pdf'].url;
const updated = bachelor.map(([code, name, discipline, category, sourcePage]) => {
  const prior = existing.get(code);
  if (prior) {
    assert.equal(prior.name, name, code);
    existing.delete(code);
    return {...prior,level:'bachelor',levelLabel:'普通本科'};
  }
  return {
    code, name, category, discipline, sourcePage, level:'bachelor', levelLabel:'普通本科', id: 'major-' + code,
    description: '教育部本科专业目录收录专业。具体课程、培养方向和开设情况以院校公布的培养方案为准。',
    keywords: [name], sourceUrl: data.majorDirectorySource.url, sourcePdf,
    sourceTitle: '教育部《普通高等学校本科专业目录（2026年）》', sourceYear: 2026,
    verifiedAt: '2026-12-12', employmentNote: '相关岗位仅用于探索职业方向，能否报考须核对招聘原文。'
  };
});
const source=read('education-sources.json')['voc.docx'];
for(const [level,levelLabel,digest] of [
  ['vocational-bachelor','职业本科','fb942b19c11cac0477a223e1e58ecbad81e57e71ce6f66d9f30db36af4217dae'],
  ['college','高职专科','b649c02a91161388bbe7809e660cea0599b61749e462a9d9448ff1fedf960845']
]){
  const rows=catalogues[level];
  const pairs=rows.map(([code,name])=>[code,name]).sort();
  assert.equal(createHash('sha256').update(JSON.stringify(pairs)).digest('hex'),digest);
  for(const [code,name,discipline,category,ordinal] of rows){
    const prior=existing.get(code);
    if(prior){assert.equal(prior.name,name);assert.equal(prior.level,level);existing.delete(code);}
    updated.push({...prior,id:'major-'+code,name,code,category,discipline,level,levelLabel,
      sourceOrdinal:ordinal,description:prior?.description??(levelLabel+'专业。具体课程、培养方向和报考条件请查院校公布的培养方案与当年招生章程。'),
      keywords:prior?.keywords??[name],sourceTitle:'教育部职业教育专业目录（'+levelLabel+'）',
      sourceUrl:source.url,sourceYear:2026,verifiedAt:'2026-12-13'});
  }
}
assert.equal(new Set(updated.map(m=>m.code)).size,2033);
assert.equal(existing.size, 0, 'Refusing to drop local entries');
if (JSON.stringify(updated) !== JSON.stringify(data.majors)) {
  data.majors = updated;
  data.updatedAt = '2026-12-13';
  data.coverage='教育部全国普通高校目录、普通本科和职业教育专业目录。按生源地、年份查看已核验计划，未收录不代表不招生。';
  data.version = '20261213-national-3';
  const text = original.replace(match[1], () => JSON.stringify(data));
  writeFileSync(path, text);
}
