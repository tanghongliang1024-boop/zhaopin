import {expect,it} from 'vitest';
import type {PlanRow} from '../../scripts/test/business/admissions-screening';
import {readFileSync} from 'node:fs';

const read=(name:string)=>JSON.parse(readFileSync('dist/admissions-db/'+name,'utf8'));
const manifest=read('manifest.json');
function published(name:string,province:string,year:number):PlanRow[]{
  const rows:PlanRow[]=[];
  for(const p of manifest.provinces)if(p.province===province){
    for(const part of p.files)if(part.year===year&&part.type==='plan'){
      for(const r of read(part.file).records)if(r.schoolName===name)rows.push(r);
    }
  }
  return rows;
}
it.each([
  ['烟台大学','江西',2025,40,149],['烟台大学','湖南',2026,26,71],['伊春职业学院','江西',2025,6,20],
  ['天津农学院','湖南',2026,16,24],['太原理工大学','江西',2025,53,179]
] as const)('%s %s %i 校方分专业表与概览同时一致',(name,province,year,count,seats)=>{
  const rows=published(name,province,year);
  expect(rows).toHaveLength(count);
  expect(rows.reduce((sum,r)=>sum+r.planCount!,0)).toBe(seats);
});
it('不同平台的选科、科类、口试和专业代号不串列',()=>{
  const a=published('天津农学院','湖南',2026).find(r=>r.majorName==='应用化学');
  expect(a).toMatchObject({category:'物理类',batch:'本科批（普通）',planCount:1,universityMajorCode:'K1',
    subjectRequirements:'物理,化学(2门科目考生均须选考方可报考)',campus:'天津农学院东校区'});
  expect(a?.majorCode).toBeUndefined();
  expect(a?.text).toContain('是否口试 否');
  expect(published('烟台大学','江西',2025)).toContainEqual(expect.objectContaining({majorName:'法学',category:'历史类',planCount:2}));
  expect(published('伊春职业学院','江西',2025)).toContainEqual(expect.objectContaining({majorName:'药学',category:'历史类',educationLevel:'专科',planCount:2}));
});
it('按章程补层次，未注明的批次和未取证层次仍留空，同名音乐学待核',()=>{
  const a=published('长沙学院','湖南',2026).find(r=>r.majorName==='思想政治教育'&&r.category==='历史类');
  expect(a?.planCount).toBe(41);
  expect(a?.educationLevel).toBe('本科');
  const other=published('北京航空航天大学','北京',2026).find(r=>r.majorName==='计算机科学与技术（拔尖学生培养计划）');
  expect(other?.planCount).toBe(3);
  expect(other?.educationLevel).toBeUndefined();
  expect(a?.batch).toBeUndefined();
  const b=published('广西大学','湖南',2026);
  expect(b).toContainEqual(expect.objectContaining({majorName:'汉语言文学',category:'历史类',planCount:5}));
  expect(b.some(r=>r.majorName==='音乐学'&&r.planCount===2&&r.category==='艺术(不分科目类)')).toBe(false);
});
