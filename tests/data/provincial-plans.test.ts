import {readFileSync} from 'node:fs';
import {describe,expect,it} from 'vitest';
import type {PlanRow} from '../../scripts/test/business/admissions-screening';

const read=(file:string)=>JSON.parse(readFileSync('dist/admissions-db/'+file,'utf8'));
const manifest=read('manifest.json');
function plans(province:string,year:number){
  const p=manifest.provinces.find((p:{province:string})=>p.province===province);
  const rows:PlanRow[]=[];
  for(const f of p.files)if(f.type==='plan'&&f.year===year)rows.push(...read(f.file).records);
  return rows;
}
const seats=(rows:PlanRow[])=>rows.reduce((s,r)=>s+(r.planCount??0),0);

describe('省级计划核算，独立渠道和生源范围',()=>{
  it.each([
    [2024,35,1211,14854,99,3019],[2025,36,1182,16003,109,3539],[2026,36,1264,17368,116,3639]
  ])('上海 %i 各校各考生类型单独统计，已收春考不重复',(year,schools,count,total,springCount,springTotal)=>{
    const rows=plans('上海',year);
    const special=rows.filter(r=>r.admissionType==='专科自主招生');
    expect(new Set(special.map(r=>r.schoolName)).size).toBe(schools);
    expect(special).toHaveLength(count);
    expect(seats(special)).toBe(total);
    const spring=rows.filter(r=>r.admissionType==='春季高考');
    expect(spring).toHaveLength(springCount);
    expect(seats(spring)).toBe(springTotal);
  });
  it('上海杉达学院 2026 第1页电气自动化技术两类各2人，保留资格限制',()=>{
    const a=plans('上海',2026).filter(r=>r.schoolName==='上海杉达学院'&&r.admissionType==='专科自主招生'&&r.majorName==='电气自动化技术');
    expect(a).toHaveLength(2);
    expect(a.map(r=>r.category).sort()).toEqual(['齐全三校生计划','齐全高中生计划'].sort());
    for(const r of a){
      expect(r).toMatchObject({schoolCode:'A11',majorCode:'01',planCount:2,educationLevel:'专科'});
      expect(r.text).toContain('未通过学校材料审核');
    }
  });
  it('2024 三校生 PDF 第13页 871 音乐和美术考试要求不得串行',()=>{
    const rows=plans('上海',2024).filter(r=>r.schoolCode==='871'&&r.admissionType==='三校生高考');
    expect(rows.find(r=>r.majorCode==='01')?.text).toContain('声乐、器乐、舞蹈三选一）');
    expect(rows.find(r=>r.majorCode==='02')?.text).toContain('静物色彩写生');
    expect(rows.find(r=>r.majorCode==='02')?.text).toContain('美术素养考试');
  });
  it('上海三校生本科与其他考试分开，不能套用春考代码',()=>{
    const rows=plans('上海',2026).filter(r=>r.schoolName==='上海杉达学院'&&r.admissionType==='三校生高考'&&r.majorName==='英语');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({schoolCode:'811',majorCode:'01',educationLevel:'本科',planCount:40});
    expect(rows[0]?.text).toContain('英语听力');
  });
  it('南昌理工学院2026安徽分层，空白名额和同键歧义不自动计入',()=>{
    const rows=plans('安徽',2026).filter(r=>r.schoolName==='南昌理工学院');
    const bachelor=rows.filter(r=>r.educationLevel==='本科'),college=rows.filter(r=>r.educationLevel==='专科');
    expect([bachelor.length,seats(bachelor),college.length,seats(college)]).toEqual([48,135,29,110]);
    expect(bachelor).toContainEqual(expect.objectContaining({majorName:'数字人文',category:'历史',planCount:3}));
    expect(college).toContainEqual(expect.objectContaining({majorName:'电气自动化技术',category:'历史',planCount:2}));
    expect(plans('重庆',2026).some(r=>r.schoolName==='南昌理工学院'&&r.majorName==='数字媒体艺术'&&r.educationLevel==='本科')).toBe(false);
    expect(plans('新疆',2026).some(r=>r.schoolName==='南昌理工学院'&&r.majorName==='电子信息工程'&&r.category==='理工')).toBe(false);
  });
  it.each([[2025,38,56],[2026,35,60]])('辽宁石油化工大学 %i 江西和湖南不串列，不摊派其他计划',(year,jx,hn)=>{
    const school=(p:string)=>plans(p,year).filter(r=>r.schoolName==='辽宁石油化工大学');
    expect(school('江西').find(r=>r.category==='理工类')?.text).toContain('理工类对应物理学科类');
    expect(seats(school('江西'))).toBe(jx);
    expect(seats(school('湖南'))).toBe(hn);
  });
});
