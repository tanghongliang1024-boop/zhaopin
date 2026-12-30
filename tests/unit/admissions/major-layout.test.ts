import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import type {Fact} from '../../../src/modules/admissions/domain/simulation.ts';
import {layoutEntry,measureYear,type NoteLayout} from '../../../src/modules/admissions/adapters/major-layout.ts';

const load=(year:number)=>JSON.parse(readFileSync('dist/admissions-db/province-43-plan-'+year+'-01.json','utf8')).records as Fact[];
const seed=load(2026).find(p=>p.id==='univ-4146010589-2026-18-45')!;
const old=load(2025).find(p=>p.id==='univ-4146010589-2025-18-41')!;
const prior:Fact={...old,id:'2024-seed',year:2024};
const data:NoteLayout={version:'v1',notes:{}};

it('跨校区长说明仅留下换行用的形状，不包含校名、年份、位次或分数',()=>{
  const result={...data,notes:measureYear([seed],[old],2025)};
  const note='同名专业参考。校区标注为 2025 年一年级在海甸校区，二、三、四年级在三亚崖州湾科教园，2026 年一年级在儋州校区，二、三、四年级在三亚崖州校区。';
  const shape=layoutEntry(result,'v1',seed,2025);
  expect(Object.keys(result.notes)).toHaveLength(1);
  expect(shape).toHaveLength(note.length);
  expect(shape).toMatch(/^文+。文+ 0000 文+，文、文、文+，0000 文+，文、文、文+。$/);
  expect(JSON.stringify(Object.values(result.notes))).not.toMatch(/海甸|儋州|26282|579|2025/);
  expect(layoutEntry(result,'v1',seed,2024)).toBeUndefined();
  expect(layoutEntry(result,'v0',seed,2025)).toBeUndefined();
  for(const change of [{id:'elsewhere'},{province:'湖北'},{year:2027}])
    expect(layoutEntry(result,'v1',{...seed,...change},2025)).toBeUndefined();
});
it('缺失或多条同名历史计划不能推测校区，年度互不污染',()=>{
  expect(measureYear([seed],[],2025)).toEqual({});
  expect(measureYear([seed],[old,{...old,id:'ambiguous'}],2025)).toEqual({});
  expect(measureYear([seed,seed],[old],2025)).toEqual({});
  const result={...data,notes:measureYear([seed],[prior],2024)};
  expect(layoutEntry(result,'v1',seed,2024)).toMatch(/^文+。文+ 0000 /);
  expect(layoutEntry(result,'v1',seed,2025)).toBeUndefined();
  expect(data.notes).toEqual({});
});
it('同一年度无说明的正常分数不产生空白行',()=>{
  const drug=load(2026).find(p=>p.id==='univ-4146010589-2026-18-40')!;
  const priorDrug=load(2025).find(p=>p.id==='univ-4146010589-2025-18-21')!;
  expect(drug.majorName).toBe('药学');
  expect(priorDrug.campus).toBe(drug.campus);
  expect(measureYear([drug],[priorDrug],2025)).toEqual({});
});
