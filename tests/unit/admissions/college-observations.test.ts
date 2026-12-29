import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {majorYear} from '../../../src/modules/admissions/domain/score-metrics';
import type {Fact} from '../../../src/modules/admissions/domain/simulation';
import {collegeObservations} from '../../../src/modules/admissions/adapters/college-observations';

const p:Fact={type:'plan',level:'major',year:2026,province:'湖南',category:'物理类',schoolName:'中国地质大学（北京）',
  id:'univ-4111011415-2026-18-53',sourceId:'univ-4111011415-2026-18',majorName:'数字经济(中外合作办学)',
  admissionType:'中外合作办学',majorCode:'56',campus:'海南校区',batch:'本科批（普通）',planCount:5};
const ranks:Fact[]=JSON.parse(readFileSync('dist/admissions-db/province-43-rank-2026-01.json','utf8')).records;
it('地大北京校方物理2仅属校内标签，不冒充湖南省组号，绝不跨校区或跨版本串取',()=>{
  const raw=collegeObservations([p]);
  const rows=raw.records(2026);
  expect(rows).toHaveLength(1);
  expect(rows[0]?.groupCode).toBeUndefined();
  expect(rows[0]?.sourceLocator).toMatch(/2026.*中外合作办学.*第 2 条.*数字经济.*020109H/);
  expect(raw.sources.find(v=>v.id===rows[0]?.sourceId)?.url).toBe('https://zhsh.cugb.edu.cn/zsw/lnfs.html');
  expect(majorYear(p,2026,rows,ranks,18876,600)).toEqual({year:2026,seats:5,score:561,rank:43122,gap:24246,equivalent:561,delta:-39});
  expect(raw.records(2025)).toEqual([]);
  expect(collegeObservations([p,p]).records(2026)).toEqual([]);
  for(const patch of [{id:'other'},{year:2027},{sourceId:'other'},{type:'admission'},{level:'group'},
    {majorName:'数字经济'},{schoolName:'中国地质大学（武汉）'},{category:'历史类'},{campus:'本部'},
    {batch:'本科提前批'},{admissionType:'普通类'},{majorCode:'57'},{schoolCode:'10290'},{groupCode:'205'},{province:'江西'}])
    expect(collegeObservations([{...p,...patch}]).records(2026)).toEqual([]);
});
it('青岛农大 2026 年在湘园艺只给 472 分，以一分段取末位，不抄 468 分的组线',()=>{
  const a:Fact={...p,id:'univ-4137010435-2026-18-1',sourceId:'univ-4137010435-2026-18',
    schoolName:'青岛农业大学',majorName:'园艺（含创新实验班）',admissionType:'普通类',majorCode:'02',campus:'园艺学院',groupCode:'101',planCount:2};
  const data=collegeObservations([a]).records(2026);
  expect(data).toHaveLength(1);
  expect(data[0]?.minRank).toBeUndefined();
  expect(majorYear(a,2026,data,ranks,18876,600)).toMatchObject({score:472,rank:138685,gap:119809,equivalent:472,delta:-128});
  expect(majorYear(a,2026,[...data,...data],ranks,18876,600).score).toBeNull();
});
it('长理 208 专业校方给出 25681，位于省属 575 分段，保留校方值而不是组线的同分末位 25798',()=>{
  const a:Fact={...p,schoolName:'长沙理工大学',schoolCode:'10536',id:'pubuni-csust-plan-70d583c73fdb6ae0d9-1',
    sourceId:'pubuni-csust-plan',majorName:'电气工程及其自动化(中外合作办学)',campus:'',majorCode:'080601H',groupCode:'208',planCount:91};
  const data=collegeObservations([a]);
  const old:Fact[]=JSON.parse(readFileSync('dist/admissions-db/province-43-rank-2024-01.json','utf8')).records;
  expect(majorYear(a,2024,[...data.records(2024),...old],ranks,18876,600)).toMatchObject({score:575,rank:25681,gap:6805,equivalent:587,delta:-13});
});
