import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import type {PlanRow} from '../../scripts/test/business/admissions-screening';
const read=(file:string)=>JSON.parse(readFileSync('dist/admissions-db/'+file,'utf8'));
const manifest=read('manifest.json');

it.each([
  ['河北化工医药职业技术学院','湖南',2026,'中药制药','历史类','高职专科批',2],
  ['甘肃建筑职业技术学院','江西',2026,'水利工程','历史类','高职(专科)',1],
  ['河北软件职业技术学院','天津',2025,'软件技术','不分文理','天津高职分类中职高职批次',30],
  ['河北软件职业技术学院','天津',2025,'软件技术','不分文理','天津高职分类高中高职批次',8],
  ['保定幼儿师范高等专科学校','河北',2026,'早期教育','单独考试','专科单招批',10],
  ['河北工艺美术职业学院','湖南',2025,'产品艺术设计','艺术(不分科目类)','高职专科批',5],
  ['淄博师范高等专科学校','河北',2026,'学前教育','历史类','专科批',16],
  ['淄博师范高等专科学校','河北',2026,'人工智能技术应用','物理类','专科批',7]
] as const)('%s %s %i %s %s %s 区分单招与统招',(schoolName,province,year,majorName,category,batch,n)=>{
  const rows:PlanRow[]=[];
  for(const p of manifest.provinces)if(p.province===province){
    for(const f of p.files)if(f.type==='plan'&&f.year===year){
      for(const r of read(f.file).records)if(r.schoolName===schoolName&&r.majorName===majorName&&r.category===category&&r.batch===batch)rows.push(r);
    }
  }
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({planCount:n,educationLevel:'专科'});
  if(majorName==='早期教育')expect(rows[0]?.text).toContain('色觉异常');
  if(majorName==='软件技术')expect(rows[0]?.text).toContain('嵌入式系统开发');
});
