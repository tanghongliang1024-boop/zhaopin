// Add missing 2026 bachelor entries from the common MOE extraction. Preserve curated fields.
import {readFileSync, writeFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';
import {createHash} from 'node:crypto';

const path = 'dist/admissions-data.js';
const original = readFileSync(path, 'utf8');
const match = /^window\.GaojiuAdmissionsData = (\{.*\});$/m.exec(original);
assert(match, 'Unexpected admissions catalogue format');
const data = JSON.parse(match[1]);
const read = name => JSON.parse(readFileSync('src/modules/career-atlas-v4/data/' + name, 'utf8'));
const {bachelor} = read('education.json');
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
    return prior;
  }
  return {
    code, name, category, discipline, sourcePage, id: 'major-' + code,
    description: '教育部本科专业目录收录专业。具体课程、培养方向和开设情况以院校公布的培养方案为准。',
    keywords: [name], sourceUrl: data.majorDirectorySource.url, sourcePdf,
    sourceTitle: '教育部《普通高等学校本科专业目录（2026年）》', sourceYear: 2026,
    verifiedAt: '2026-12-12', employmentNote: '相关岗位仅用于探索职业方向，能否报考须核对招聘原文。'
  };
});
assert.equal(existing.size, 0, 'Refusing to drop local entries');
if (updated.length !== data.majors.length) {
  data.majors = updated;
  data.updatedAt = '2026-12-12';
  data.version = '20261212-national-2';
  const text = original.replace(match[1], () => JSON.stringify(data));
  writeFileSync(path, text);
}
