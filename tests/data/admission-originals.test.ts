import {readFileSync, readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {expect,it} from 'vitest';
import type {PlanRow} from '../../scripts/test/business/admissions-screening';

type Row=PlanRow & {rawPage?:number;rawRow?:number};
function original(prefix:string,source:string):Row[]{
  const dir='dist/admissions-db/';
  return readdirSync(dir).filter(x=>x.startsWith('province-'+prefix+'-admission-2025-'))
    .flatMap(f=>(JSON.parse(readFileSync(dir+f,'utf8')).records as Row[])).filter(r=>r.sourceId===source);
}
// Fixtures from the original PDF/XLSX cells. Include source positions, preserve leading zeroes.
// See docs/testing/投档计划对应复核.md for extraction order and tab/LF encoding.
function digest(rows:unknown[][]){
  return createHash('sha256').update(rows.map(row=>row.join('\t')).sort().join('\n')).digest('hex');
}
const nx=original('64','national-nx2025');
it('宁夏本科B段第1页为历史，第21页才换物理，非标题页沿用上个标题',()=>{
  expect(nx.filter(r=>r.schoolCode==='4429'&&r.groupCode==='001').map(r=>[r.rawPage,r.category,r.minScore]).sort())
    .toEqual([[13,'历史类',555],[50,'物理类',551]]);
  expect(nx.filter(r=>r.category==='历史类')).toHaveLength(767);
  expect(nx.filter(r=>r.category==='物理类')).toHaveLength(1724);
  expect(nx.filter(r=>r.category!==(r.rawPage!<=20?'历史类':'物理类'))).toHaveLength(0);
});
it('宁夏第64页校名紧贴组号的三行也保留，不把克拉玛依并入北京校本部',()=>{
  const extra=nx.filter(r=>r.rawPage===64&&r.schoolCode==='6513');
  expect(extra.map(r=>[r.schoolName,r.groupCode,r.minScore]).sort()).toEqual([
    ['中国石油大学(北京)克拉玛依','0A1',408],['中国石油大学(北京)克拉玛依','502',501],['中国石油大学(北京)克拉玛依','5A3',478]]);
  expect(new Set(nx.map(r=>[r.category,r.schoolCode,r.groupCode].join('/'))).size).toBe(2491);
  expect(digest(nx.map(r=>[r.rawPage,r.category,r.schoolCode,r.schoolName,r.groupCode,r.text?.replaceAll(' ',''),r.minScore])))
    .toBe('90f71f05943f4cd9fb0d9882aa93019067f21b776db17fb6707caa01253ae586');
});
for(const [track,line,subject,score,count,hash] of [
  ['h',535,'思想政治',560,1257,'fc5d0cb4bbe6391b12f47e61fddcfbf106f0af159476ff3d9880db2851c92a97'],
  ['p',1936,'化学',640,2790,'4342280c484e597fc8571d4501f1501417bd876eac05fd11db38d4985cd7405c']
] as const)it('黑龙江专业组名称里只取组号后的选科，不取校区 '+track,()=>{
  const rows=original('23','national-hlj2025-'+track);
  expect(rows).toHaveLength(count);
  expect(rows.find(r=>r.rawRow===line)).toMatchObject({subjectRequirements:subject,minScore:score});
  expect(digest(rows.map(r=>[r.rawRow,r.category,r.schoolCode,r.schoolName,r.groupCode,r.text,r.minScore,r.subjectRequirements]))).toBe(hash);
});
it('山东普通类常规批首次投档D28的区间原文不转成精确名次或分数',()=>{
  const row=original('37','national-sd2025').find(r=>r.rawRow===28);
  expect(row).toMatchObject({schoolCode:'A003',majorCode:'1C',planCount:3,text:'原表最低位次：前50名（非精确位次）'});
  expect(row?.minRank).toBeUndefined();
  expect(row?.minScore).toBeUndefined();
});

it('上海普通批保留平行志愿标题和高分段说明，不推算精确最低分',()=>{
  const rows=original('31','national-sh2025');
  expect(rows).toHaveLength(1379);
  expect(rows.filter(r=>r.round==='平行志愿'&&r.batch==='本科普通批')).toHaveLength(1379);
  expect(rows.filter(r=>r.minScore==null&&r.text==='580分及以上，未公开精确最低分')).toHaveLength(48);
  expect(rows.some(r=>r.minScore!=null&&r.minScore>=580)).toBe(false);
});
