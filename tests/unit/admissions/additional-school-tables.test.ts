import {readFileSync} from 'node:fs';
import {it,expect} from 'vitest';
import {directMajorName} from '../../../src/modules/admissions/domain/major-query';

type Row={id:string;sourceId:string;sourceLocator:string;schoolName:string;majorName:string;majorCode?:string;province:string;
  category:string;educationLevel:string;planCount:number;batch:string;year:number;level:string;text?:string};
const db=(name:string)=>JSON.parse(readFileSync('dist/admissions-db/'+name,'utf8'));
const manifest=db('manifest.json');
const rows:Row[]=[];
for(const p of manifest.provinces)for(const f of p.files)if(f.type==='plan')
  for(const r of db(f.file).records)if(r.sourceId?.startsWith('table-'))rows.push(r);

const publications=new Map<string,{url:string;sha256:string}>(manifest.sources.map((s:{id:string})=>[s.id,s]));
const find=(school:string,year:number)=>rows.filter(r=>r.schoolName===school&&r.year===year);

// Totals and selected cells transcribed separately from the school publications.
const controls=[
  ['长沙电力职业技术学院',2026,960+40,12],
  ['山西华澳商贸职业学院',2026,2144+20+20+20+10+10,6],
  ['山西同文职业技术学院',2026,8,1],
  ['辽宁农业职业技术学院',2024,845,18],
  ['辽宁农业职业技术学院',2025,1612,19],
  ['内蒙古鸿德文理学院',2026,2910+600,10],
  ['湖北工程职业学院',2024,1446+901+1118+600+654+585,16],
  ['聊城大学东昌学院',2024,2780,19],
  ['聊城大学东昌学院',2025,2933,19],
  ['聊城大学东昌学院',2026,3010,19],
  ['阜阳职业技术学院',2026,832],['阜阳职业技术学院',2025,1031],
  ['黄山学院',2024,3384,1],['黄山学院',2026,3448,1],['黄山学院',2025,2832,1],
  ['聊城职业技术学院',2024,3798+354],['聊城职业技术学院',2025,3690+354,10],['聊城职业技术学院',2026,4255,10],
  ['山东外贸职业学院',2024,3015+335],['山东外贸职业学院',2025,3732+235],
  ['山东外贸职业学院',2026,4237+235,12],
  ['珠海城市职业技术学院',2026,849+408],
] as const;

for(const [school,year,total,places] of controls)it(school+' '+year+' 分省专业计划和学校原表一致',()=>{
  const actual=find(school,year);
  expect(actual.reduce((a,r)=>a+r.planCount,0)).toBe(total);
  if(places)expect(new Set(actual.map(r=>r.province)).size).toBe(places);
  expect(new Set(actual.map(r=>r.id)).size).toBe(actual.length);
  for(const r of actual){
    expect(r.planCount).toBeGreaterThan(0);
    expect([r.majorName,r.sourceLocator,r.category,r.educationLevel].every(Boolean)).toBe(true);
    expect(r.majorName).not.toMatch(/合计|小计|总计/);
    expect(publications.get(r.sourceId)?.sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(publications.get(r.sourceId)?.url).toMatch(/^https?:\/\//);
    if(r.educationLevel.includes('专科'))expect(directMajorName(r)).toBe('');
  }
});
it('不混入单招、仅限特定考生的名额或相邻学校的记录',()=>{
  const power=find('长沙电力职业技术学院',2026).filter(r=>r.province==='湖南'&&r.majorName==='热能动力工程技术');
  expect(power.map(r=>[r.category,r.planCount])).toEqual([['文科/历史类',9],['理科/物理类',29],['单招',40]]);
  expect(find('长沙电力职业技术学院',2026).filter(r=>r.majorName==='输配电工程技术'&&!r.text?.includes('只招男生'))).toEqual([]);
  expect(find('湖北工程职业学院',2024)).toContainEqual(expect.objectContaining({province:'内蒙古',category:'文史',majorName:'护理',planCount:5}));
  expect(find('山西同文职业技术学院',2026).filter(r=>r.majorName==='机电设备技术').map(r=>r.planCount)).toEqual([2,2]);
  expect(find('辽宁农业职业技术学院',2024)).toContainEqual(expect.objectContaining({province:'吉林',majorName:'动物医学',planCount:3}));
  expect(find('内蒙古鸿德文理学院',2026).filter(r=>r.majorName==='学前教育'&&r.province==='内蒙古'&&r.category==='历史类').map(r=>r.planCount).sort()).toEqual([60,65]);
  expect(find('聊城大学东昌学院',2026)).toContainEqual(expect.objectContaining({province:'山东',majorName:'音乐表演',planCount:23}));
  expect(find('阜阳职业技术学院',2026).filter(r=>r.province==='安徽'&&r.majorName==='食品检验检测技术').map(r=>r.planCount).sort()).toEqual([2,5]);
  expect(find('山东外贸职业学院',2026).filter(r=>r.province==='河北'&&r.majorName==='国际经济与贸易').map(r=>r.planCount).sort()).toEqual([5,6]);
  expect(find('黄山学院',2026)).toContainEqual(expect.objectContaining({province:'安徽',majorName:'学前教育(师范)',planCount:30}));
  expect(find('珠海城市职业技术学院',2026)).toContainEqual(expect.objectContaining({province:'河南',majorName:'计算机应用技术',planCount:2}));
  expect(find('珠海城市职业技术学院',2026).filter(r=>!r.text?.includes('参考'))).toEqual([]);
});

for(const [school,lines,total,major,seats] of [
  ['盐城幼儿师范高等专科学校',370,617,'学前教育',3],
  ['江西农业大学南昌商学院',394,3226,'国际经济与贸易',3],
  ['重庆航天职业技术学院',155,494,'应用电子技术',5],
] as const)it(school+' 缺失省份取原表，避免与已收录省表重复',()=>{
  const actual=find(school,2026);
  expect(actual).toHaveLength(lines);
  expect(actual.reduce((sum,r)=>sum+r.planCount,0)).toBe(total);
  expect(actual).toContainEqual(expect.objectContaining({province:'安徽',majorName:major,planCount:seats}));
  expect(actual.filter(r=>['福建','黑龙江'].includes(r.province))).toEqual([]);
  if(school==='重庆航天职业技术学院')expect(actual.every(r=>r.text?.includes('参考'))).toBe(true);
});

it('聊城职业技术学院图片分春夏考，盐城中外合作专业代码保留字母',()=>{
  const lc=find('聊城职业技术学院',2026);
  expect(lc).toContainEqual(expect.objectContaining({majorName:'数智营销',province:'山东',planCount:55}));
  expect(lc.some(r=>r.majorName==='数字营销')).toBe(false);
  expect(lc.filter(r=>r.province==='山东'&&r.majorName==='护理').map(r=>[r.batch,r.planCount])).toEqual([['春考',17],['夏考',106]]);
  expect(lc.filter(r=>r.province==='河南'&&r.majorName==='机电一体化技术').map(r=>r.planCount).sort((a,b)=>a-b)).toEqual([8,10]);
  expect(find('盐城幼儿师范高等专科学校',2026).filter(r=>r.majorCode==='550102H')).toHaveLength(3);
});

it('保留聊职 2025 省外原表，将省内合并单元格只计一次',()=>{
  const rows=find('聊城职业技术学院',2025);
  const shared=rows.filter(r=>r.province==='山东'&&r.majorName==='护理'&&r.majorCode==='2A');
  expect(shared.map(r=>r.planCount).sort()).toEqual([32,52]);
  expect(shared.every(r=>r.text?.includes('共用计划'))).toBe(true);
  const out=rows.filter(r=>r.province!=='山东');
  expect(new Set(out.map(r=>r.province)).size).toBe(9);
  expect(out.reduce((n,r)=>n+r.planCount,0)).toBe(354);
  expect(rows.filter(r=>r.province==='山东').reduce((n,r)=>n+r.planCount,0)).toBe(3690);
});
