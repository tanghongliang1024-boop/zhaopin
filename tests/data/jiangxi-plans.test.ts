import {readFileSync} from 'node:fs';
import {describe,expect,it} from 'vitest';
import {schoolPlanFilter} from '../../src/modules/admissions/school-plans';
import type {PlanRow} from '../../scripts/test/business/admissions-screening';

type Plan=PlanRow & {sourceLocator:string};
const read=(name:string)=>JSON.parse(readFileSync('dist/admissions-db/'+name,'utf8'));
const px=schoolPlanFilter('萍乡学院'),yc=schoolPlanFilter('宜春学院');
const all:Plan[]=[];
for(const p of read('manifest.json').provinces){
  for(const file of p.files){
    if(file.type!=='plan')continue;
    const rows:Plan[]=read(file.file).records;
    all.push(...rows.filter(r=>yc(r.schoolName,r)||px(r.schoolName,r)));
  }
}
const plans=(name:string,province:string,year:number)=>all.filter(r=>r.schoolName===name&&r.province===province&&r.year===year);
describe('萍乡和宜春两校官网反查',()=>{
  // Independently filtered provincial queries, not the output of the importer.
  it.each([
    ['萍乡学院','湖南',2024,17,28],['萍乡学院','湖南',2025,19,28],['萍乡学院','湖南',2026,20,28],
    ['萍乡学院','江西',2024,33,2378],['萍乡学院','江西',2025,48,2768],['萍乡学院','江西',2026,43,2783],
    ['宜春学院','湖南',2024,45,128],['宜春学院','湖南',2025,42,128],['宜春学院','湖南',2026,53,132],
    ['宜春学院','江西',2024,79,3826],['宜春学院','江西',2025,68,3468],['宜春学院','江西',2026,71,3646]
  ] as const)('%s %s %i 对照可确认的专业行和人数',(name,province,year,count,seats)=>{
    const rows=plans(name,province,year);
    expect(rows).toHaveLength(count);
    expect(rows.reduce((n,p)=>n+p.planCount!,0)).toBe(seats);
    for(const r of rows){
      expect(r.planCount).toBeGreaterThan(0);
      expect(r.sourceLocator).toBeTruthy();
      expect(r.level).toBe('major');
    }
  });
  it('校方不同版本批次或外语限制冲突的行待核，不能静默采用动态版本',()=>{
    for(const p of ['江西','浙江'])expect(plans('萍乡学院',p,2024).some(r=>r.majorName==='知识产权')).toBe(false);
    expect(plans('萍乡学院','江西',2024).some(r=>r.category==='体育类')).toBe(false);
  });
  it('历史、物理不能合并，江西省填报代码与校方查询代号各有含义',()=>{
    const law=plans('宜春学院','江西',2025).filter(r=>r.majorName==='法学');
    expect(law).toHaveLength(2);
    expect(law).toEqual(expect.arrayContaining([
      expect.objectContaining({category:'历史类',groupCode:'101',majorCode:'04',planCount:85,schoolCode:'8213'}),
      expect.objectContaining({category:'物理类',groupCode:'501',majorCode:'A2',planCount:33,schoolCode:'8213'})
    ]));
    const digital=plans('宜春学院','湖南',2026).find(r=>r.majorName==='数字经济');
    expect(digital).toMatchObject({category:'物理类',educationLevel:'本科',universityMajorCode:'C1',planCount:2,subjectRequirements:'物理(1门科目考生必须选考方可报考)'});
    expect(digital?.admissionType).toContain('非定向');
    expect(digital?.majorCode).toBeUndefined();
    expect(digital?.text).toContain('不招单色识别不全者');
  });
  it('校方单招与已发布统招分开列，不能被既有计划掩盖',()=>{
    const single=plans('宜春学院','福建',2026).filter(r=>r.admissionType?.includes('运动训练单招'));
    expect(single.map(r=>r.planCount).sort()).toEqual([3,8]);
    expect(single.every(r=>r.majorName==='运动训练')).toBe(true);
  });
  it('萍乡按省区分选科和名额，冲突不静默采信，已收录省份不重复',()=>{
    for(const [province,planCount] of [['江西',92],['湖南',1]] as const){
      const rows=plans('萍乡学院',province,2026).filter(p=>p.majorName==='智能科学与技术');
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({planCount,subjectRequirements:'物理+化学',category:'物理组'});
    }
    expect(plans('萍乡学院','江西',2024).some(p=>p.category==='物理组'&&p.majorName==='电子商务')).toBe(false);
    expect(plans('宜春学院','江西',2025).some(p=>p.category==='历史类'&&p.majorName==='广告学')).toBe(false);
    expect(all.filter(r=>r.province==='福建'&&px(r.schoolName,r))).toHaveLength(32);
    expect(all.filter(r=>r.province==='福建'&&yc(r.schoolName,r)&&!r.admissionType?.includes('运动训练单招'))).toHaveLength(133);
    expect(all.filter(r=>r.province==='黑龙江'&&yc(r.schoolName,r)&&!r.admissionType?.includes('运动训练单招'))).toHaveLength(29);
  });
});
