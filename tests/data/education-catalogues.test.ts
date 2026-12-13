import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {expect, it} from 'vitest';
import {majors} from '../../src/modules/career-atlas-v4';

interface Entry {code: string; name: string}
interface AdmissionMajor extends Entry {level:string; id: string; category: string; discipline: string; sourcePage: number}
const context = {window: {} as {GaojiuAdmissionsData: {schools: Entry[]; majors: AdmissionMajor[]}}};
runInNewContext(readFileSync('dist/admissions-data.js', 'utf8'), context);
const admissions = context.window.GaojiuAdmissionsData;

// Pairs were extracted directly from the original MOE tables, independently of the app.
// Compare identities, not just totals. See tests/fixtures/sources/education/README.md.
function checkDirectory(rows: readonly Entry[], count: number, expectedDigest: string) {
  const pairs = rows.map(({code, name}) => [code, name]).sort();
  expect(pairs).toHaveLength(count);
  expect(new Set(rows.map(row => row.code)).size).toBe(count);
  expect(createHash('sha256').update(JSON.stringify(pairs)).digest('hex')).toBe(expectedDigest);
}

it('matches every school code and name to the June 2026 national school list', () => {
  checkDirectory(admissions.schools, 2952, 'b534d02915ae9d88db5ad25059a2a0fc930159edd80590a1cf0ea9991514c8e9');
});

it.each([
  ['bachelor', 883, 'e99e1c127c27cea7ced77b08c88a79b192560caf63817adf768d26c60b32426f'],
  ['college', 811, 'b649c02a91161388bbe7809e660cea0599b61749e462a9d9448ff1fedf960845'],
  ['vocational-bachelor', 339, 'fb942b19c11cac0477a223e1e58ecbad81e57e71ce6f66d9f30db36af4217dae']
] as const)('matches the original 2026 %s table by level, code and name', (level, count, digest) => {
  checkDirectory(majors.filter(m => m.level === level), count, digest);
});

it.each([['bachelor',883],['college',811],['vocational-bachelor',339]] as const)('offers every %s with verified identity and subject grouping in admissions and planning', (level,count) => {
  expect(admissions.majors.filter(m=>m.level===level)).toHaveLength(count);
  expect(new Set(admissions.majors.map(m=>m.id)).size).toBe(2033);
  const actual = new Map(admissions.majors.map(m => [m.code, m]));
  const expected = majors.filter(m => m.level === level);
  expect(expected.filter(m => !actual.has(m.code)).map(m => m.name)).toEqual([]);
  expect(admissions.majors.length).toBe(2033);
  for (const major of expected) {
    expect(actual.get(major.code), major.code).toMatchObject({
      id: 'major-' + major.code, level, name: major.name, category: major.category, discipline: major.group
    });
  }
});

it('retains all eight seven-digit codes with their suffixes from page 10', () => {
  const page = admissions.majors.filter(m => m.sourcePage === 10 && /^\d{7}/.test(m.code));
  expect(page.map(m => [m.code, m.name])).toEqual([
    ['0502100T', '语言学'], ['0502101T', '塔玛齐格特语'], ['0502102T', '爪哇语'],
    ['0502103T', '旁遮普语'], ['0502104TK', '区域国别学'], ['0502105T', '法律英语'],
    ['0502106TK', '计算语言学'], ['0502107TK', '语言智能']
  ]);
});
