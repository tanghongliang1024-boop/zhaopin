import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
type Row={schoolName:string;province:string;year:number;id:string;sourceId:string;sourceLocator:string;category:string;
  groupCode?:string;schoolCode?:string;majorName:string;majorCode:string;educationLevel:string;planCount:number;text?:string};
type Source={id:string;title:string;url:string;years:number[];sha256:string};
const load=(file:string)=>JSON.parse(readFileSync('dist/admissions-db/'+file,'utf8'));
const manifest=load('manifest.json');
const sources=new Map<string,Source>(manifest.sources.map((s:Source)=>[s.id,s]));
const added:Row[]=[];
for(const p of manifest.provinces)for(const part of p.files)if(part.type==='plan'){
  for(const row of load(part.file).records)if(row.sourceId.startsWith('sheet-'))added.push(row);
}
const select=(school:string,year:number)=>added.filter(r=>r.schoolName===school&&r.year===year);
const sum=(rows:Row[])=>rows.reduce((s,r)=>s+r.planCount,0);
it('核对陕西青年2025附件的15个生源地，单招与艺术分列，不填空白专业代码',()=>{
  const rows=select('陕西青年职业学院',2025);
  expect(rows).toHaveLength(332);
  expect(sum(rows)).toBe(1546);
  expect(sum(rows.filter(r=>r.province==='陕西'))).toBe(695);
  expect(new Set(rows.map(r=>r.province)).size).toBe(15);
  expect(['历史类','物理类','艺术(历史)','艺术(物理)','单招'].map(c=>sum(rows.filter(r=>r.category===c)))).toEqual([618,675,117,6,130]);
  expect(rows.filter(r=>r.category==='单招').every(r=>r.text?.includes('单招'))).toBe(true);
  expect(rows.find(r=>r.sourceLocator.endsWith('Sheet1!T4'))).toMatchObject({majorName:'广告艺术设计',majorCode:'01',province:'湖南',category:'历史类',planCount:2});
  expect(rows.find(r=>r.majorCode==='11')).toBeUndefined();
  expect(new Set(rows.map(r=>sources.get(r.sourceId)?.sha256))).toEqual(new Set(['0cbe8fe7aa7b5ab2ea82ecac8d4af3fee896200ecf0390854c837cd623f2c497']));
});
it('渭南职院内蒙古原图分开科类和临床医学空白，保留院校代码前导零',()=>{
  const rows=select('渭南职业技术学院',2026).filter(r=>r.province==='内蒙古');
  expect(rows.map(r=>[r.schoolCode,r.majorCode,r.majorName,r.category,r.planCount]).sort()).toEqual([
    ['0D85','02','康复治疗技术','历史类',2],['0D85','02','康复治疗技术','物理类',2],
    ['0D85','03','临床医学','物理类',2],['0D85','11','中医学','历史类',2],['0D85','11','中医学','物理类',2]
  ].sort());
});
it('每条专科记录都能定位到对应年度原件，不用合计重复计算',()=>{
  expect(added.length).toBeGreaterThan(0);
  expect(new Set(added.map(r=>r.id)).size).toBe(added.length);
  for(const r of added){
    const s=sources.get(r.sourceId);
    expect(s?.url).toMatch(/^https?:\/\//);
    expect(s?.years).toContain(r.year);
    expect(s?.sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(s?.title).toContain(r.schoolName);
    expect(r.sourceLocator).toBeTruthy();
    expect(r.educationLevel).toBe('专科');
    expect(r.majorName).not.toMatch(/小计|合计|总计/);
    expect(r.planCount).toBeGreaterThan(0);
  }
});
it('常州工业原表分省分年并保留合作专业组的异样印刷代码和核对提示',()=>{
  const y25=select('常州工业职业技术学院',2025).filter(r=>r.province==='江苏');
  const y26=select('常州工业职业技术学院',2026);
  expect([y25.length,sum(y25)]).toEqual([73,921]);
  expect(y25.find(r=>r.majorCode==='63'&&r.groupCode==='25304')).toMatchObject({majorName:'软件技术(中外合作办学)',planCount:40,text:expect.stringContaining('核对')});
  expect([sum(y26.filter(r=>r.province==='江苏')),sum(y26.filter(r=>r.province!=='江苏'))]).toEqual([1252,350]);
  expect(new Set(y26.map(r=>r.province)).size).toBe(16);
  expect(y26.find(r=>r.majorName==='市场营销'&&r.province==='广西'&&r.category==='历史类')).toMatchObject({planCount:3});
});
it('渭南18张图有17个生源地，职教单招单列，陕西临床医学只计物理',()=>{
  const rows=select('渭南职业技术学院',2026);
  expect(new Set(rows.map(r=>r.sourceId)).size).toBe(18);
  expect(new Set(rows.map(r=>r.province)).size).toBe(17);
  expect(['物理类','历史类','职教单招'].map(c=>sum(rows.filter(r=>r.category===c||r.category==='艺术（'+c+'）')))).toEqual([1022,557,280]);
  const local=rows.filter(r=>r.province==='陕西'&&r.category!=='职教单招');
  expect(local.filter(r=>r.majorName==='临床医学').map(r=>[r.category,r.planCount])).toEqual([['物理类',49]]);
  expect(['历史类','物理类'].map(c=>sum(local.filter(r=>r.majorName==='人工智能技术应用'&&r.category===c)))).toEqual([10,18]);
});
it('陕西青年2026原图仅按专业明细计数，不把表头差额分配给考生',()=>{
  const rows=select('陕西青年职业学院',2026);
  expect([sum(rows.filter(r=>r.province==='陕西')),sum(rows.filter(r=>r.province!=='陕西'))]).toEqual([1199,872]);
  expect(rows.filter(r=>r.province==='陕西').every(r=>r.text?.includes('1579'))).toBe(true);
  expect(sum(rows.filter(r=>r.category==='职教单招'))).toBe(130);
  expect(sum(rows.filter(r=>r.category.startsWith('艺术')))).toBe(123);
  const ai=rows.filter(r=>r.category==='物理类'&&r.majorName==='人工智能技术应用');
  expect(sum(ai)).toBe(76);
  expect(ai.every(r=>r.text?.includes('原表科类为物理。'))).toBe(true);
  expect(['陕西','广东','湖南'].map(p=>sum(ai.filter(r=>r.province===p)))).toEqual([22,3,0]);
});
it('常州工业外省2025未分科和2026按科目的同省同专业分年保留',()=>{
  const external=select('常州工业职业技术学院',2025).filter(r=>r.province!=='江苏');
  expect(sum(external)).toBe(350);
  expect(new Set(external.map(r=>r.category))).toEqual(new Set(['原表未分科类']));
  const ai=(y:number)=>select('常州工业职业技术学院',y).filter(r=>r.province==='安徽'&&r.majorName==='人工智能技术应用');
  expect(ai(2025).map(r=>r.planCount)).toEqual([5]);
  expect(['物理类','历史类'].map(c=>sum(ai(2026).filter(r=>r.category===c)))).toEqual([1,2]);
});
it('许昌2026按普通高招章程仅列河南，合作办学单独核查',()=>{
  const rows=select('许昌职业技术学院',2026);
  expect(new Set(rows.map(r=>[r.province,r.schoolCode].join('/')))).toEqual(new Set(['河南/6276']));
  expect(rows.every(r=>sources.get(r.sourceId)?.title.includes('许昌职业技术学院'))).toBe(true);
  expect(['物理类','历史类','艺术类（历史类）'].map(c=>sum(rows.filter(r=>r.category===c)))).toEqual([1120,741,159]);
  const joint=rows.filter(r=>r.majorName.includes('中外合作'));
  expect(['物理类','历史类'].map(c=>sum(joint.filter(r=>r.category===c)))).toEqual([40,80]);
  expect(rows.find(r=>r.majorCode==='06'&&r.category==='物理类')).toMatchObject({majorName:'电力系统自动化技术',planCount:30});
});
it('渭南2025原图合计不重复加定向，不把上一年的录取表当计划',()=>{
  const rows=select('渭南职业技术学院',2025);
  expect(new Set(rows.map(r=>r.sourceId)).size).toBe(17);
  expect(new Set(rows.map(r=>r.province)).size).toBe(17);
  const sx=rows.filter(r=>r.province==='陕西');
  expect([sum(sx),sum(rows.filter(r=>r.province!=='陕西'))]).toEqual([1242,476]);
  expect(sum(sx.filter(r=>r.category==='职业教育'))).toBe(280);
  expect(sum(sx.filter(r=>r.category.startsWith('艺术')))).toBe(55);
  expect(sx.filter(r=>r.majorName==='临床医学')).toMatchObject([{category:'物理类',planCount:59,text:expect.stringContaining('31')}]);
  expect(['历史类','物理类'].map(c=>sum(sx.filter(r=>r.majorName==='中医学'&&r.category===c)))).toEqual([30,69]);
  expect(select('渭南职业技术学院',2024)).toHaveLength(0);
});
it('渭南章程限制书画艺术，临床医学和中医学原表未拆出的定向名额不推算',()=>{
  const local=select('渭南职业技术学院',2026).filter(r=>r.province==='陕西');
  const art=local.filter(r=>r.majorCode==='0A');
  expect(art.map(r=>[r.category,r.planCount]).sort()).toEqual([['艺术（历史类）',35],['艺术（物理类）',20]].sort());
  expect(art.every(r=>r.text?.includes('省统考')&&r.text.includes('文化课'))).toBe(true);
  expect(['物理类','历史类'].map(c=>sum(local.filter(r=>r.category===c)))).toEqual([719,336]);
  const medical=local.filter(r=>r.category!=='职教单招'&&['中医学','临床医学'].includes(r.majorName));
  expect(medical).toHaveLength(3);
  expect(sum(medical)).toBe(127);
  expect(medical.every(r=>r.text?.includes('农村订单定向')&&r.text.includes('提前批'))).toBe(true);
  for(const row of [...medical,...art])expect(row.text).toContain('https://zsb.wnzy.net/info/1098/2595.htm');
  expect(local.find(r=>r.majorName==='中医学'&&r.category==='职教单招')?.text).not.toContain('农村订单定向');
});
