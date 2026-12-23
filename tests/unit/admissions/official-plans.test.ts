import {directMajorName} from '../../../src/modules/admissions/domain/major-query';
import {expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
type Plan={category?:string;batch?:string;educationLevel?:string;admissionType?:string;id:string;province:string;schoolName:string;year:number;sourceId:string;sourceLocator:string;majorName:string;planCount:number;subjectRequirements?:string};
const db=(name:string)=>JSON.parse(readFileSync('dist/admissions-db/'+name,'utf8'));
const manifest=db('manifest.json');
const all:Plan[]=[];
for(const p of manifest.provinces)for(const f of p.files)if(f.type==='plan')for(const r of db(f.file).records)
  if(['湖南大学','深圳大学','齐齐哈尔大学','北京师范大学','湘潭大学','首都师范大学'].includes(r.schoolName))all.push(r);
const sources=new Map<string,{url:string;sha256:string}>(manifest.sources.map((s:{id:string})=>[s.id,s]));
function check(name:string,year:number,domain:string,count:number,total:number,regions:number){
  const rows=all.filter(r=>r.schoolName===name&&r.year===year&&new URL(sources.get(r.sourceId)!.url).hostname===domain&&!(name==='齐齐哈尔大学'&&r.province==='黑龙江'&&r.category==='春季高考'));
  expect(rows.length).toBe(count);
  expect(rows.reduce((n,r)=>n+r.planCount,0)).toBe(total);
  expect(new Set(rows.map(r=>r.province)).size).toBe(regions);
  expect(new Set(rows.map(r=>r.id)).size).toBe(rows.length);
  expect(rows.filter(r=>!r.majorName?.trim()||!r.sourceLocator||!Number.isSafeInteger(r.planCount)||r.planCount<1||
    !/^[0-9a-f]{64}$/.test(sources.get(r.sourceId)!.sha256))).toEqual([]);
  return rows;
}
it('checks published SZU Guangdong, provincial HTML, Hunan and separate provincial images without double counting',()=>{
  check('深圳大学',2024,'zs.szu.edu.cn',137+645,5214+1339,28);
  check('深圳大学',2025,'zs.szu.edu.cn',147+679,5288+1373,28);
  check('深圳大学',2026,'zs.szu.edu.cn',165+37+696,5249+70+1355,28);
});
it('compares each missing university matrix against the original annual controls, leaving three existing provincial publications alone',()=>{
  for(const [year,count,total] of [[2024,646,2336],[2025,565,2254],[2026,753,2445]] as const)
    check('齐齐哈尔大学',year,'zs.qqhru.edu.cn',count,total,28);
  check('湘潭大学',2026,'zsb.xtu.edu.cn',918,7057,16);
});
it('checks all six independently listed BNU plans, including pre-existing Fujian, excluding broad enrolment groups',()=>{
  // 原 28 地北京校区校表之外，另有西藏班和新疆班单列表。不能混入珠海校区或按原表重复加总。
  const allBnu=check('北京师范大学',2026,'admission.bnu.edu.cn',750+6,1941+10,29);
  const old=allBnu.filter(r=>!r.sourceId.startsWith('bnu-classes-'));
  expect([old.length,old.reduce((n,r)=>n+r.planCount,0),new Set(old.map(r=>r.province)).size]).toEqual([750,1941,28]);
  expect(allBnu.filter(r=>r.sourceId.startsWith('bnu-classes-')).map(r=>r.province+'/'+r.majorName+'/'+r.planCount).sort()).toEqual([
    '西藏/心理学/2','西藏/计算机科学与技术/1','新疆/汉语言文学/2','新疆/历史学类(含历史学、考古学)/1','新疆/物理学类（含物理学、天文学）/2','新疆/化学/2'
  ].sort());
  const index=db('../major-coverage.json').byCode['040117TK'];
  for(const p of ['北京','天津','吉林','福建','河南','四川']){
    const rows=all.filter(r=>r.province===p&&r.schoolName==='北京师范大学'&&r.year===2026&&r.majorName.startsWith('人工智能教育'));
    expect(rows.map(r=>r.planCount)).toEqual([2]);
    expect(index.some(([place,y]:[string,number])=>place===p&&y===2026)).toBe(true);
  }
});
it('keeps each Hunan University major and seat count on its own source line',()=>{
  const rows=check('湖南大学',2026,'admi.hnu.edu.cn',1105,6205,30);
  const counts=(p:string,name:string)=>rows.filter(r=>r.province===p&&r.majorName===name).map(r=>r.planCount);
  for(const [name,n] of [['大数据管理与应用',3],['精算学',1],['智能制造工程',9],['量子信息科学',3],['集成电路设计与集成系统',2]] as const)
    expect(counts('河北',name)).toEqual([n]);
  for(const name of ['集成电路设计与集成系统','微电子科学与工程'])expect(counts('云南',name)).toEqual([1]);
  expect(rows.filter(r=>r.province==='河南').reduce((n,r)=>n+r.planCount,0)).toBe(417);
  expect(rows.some(r=>r.subjectRequirements?.includes('不法学'))).toBe(false);
});

it('has original plan rows for every SZU origin and year, kept apart from provincial admission lines',()=>{
  const provinces='北京 天津 河北 山西 内蒙古 辽宁 吉林 黑龙江 上海 江苏 浙江 安徽 福建 江西 山东 河南 湖北 湖南 广东 广西 海南 重庆 四川 贵州 云南 西藏 陕西 甘肃 青海 宁夏 新疆'.split(' ');
  for(const p of provinces)for(const y of [2024,2025,2026]){
    const rows=all.filter(r=>r.schoolName==='深圳大学'&&r.province===p&&r.year===y);
    expect(rows.some(r=>r.majorName&&r.planCount>0&&r.sourceLocator),p+'/'+y).toBe(true);
    const schoolPublication=rows.filter(r=>new URL(sources.get(r.sourceId)!.url).hostname==='zs.szu.edu.cn');
    expect(schoolPublication.length).toBe(['黑龙江','福建','西藏'].includes(p)?0:rows.length);
    if(p==='湖南')expect([rows.length,rows.reduce((n,r)=>n+r.planCount,0)]).toEqual(y===2025?[35,70]:[37,y===2024?72:70]);
  }
});
it('does not replace a named CNU individual plan by an entire major group',()=>{
  const rows=check('首都师范大学',2026,'bkzs.cnu.edu.cn',513,3494,27);
  expect(rows.filter(r=>r.majorName==='人工智能教育').map(r=>r.province+r.planCount).sort()).toEqual(['北京15','河北2','贵州2','青海1'].sort());
});

it('finds BNU instrument plans on the musicology page only for documented 2026 forms',()=>{
  const rows=all.filter(r=>r.schoolName==='北京师范大学'&&r.year===2026&&r.majorName.startsWith('音乐学（器乐）<'));
  expect(rows).toHaveLength(7);
  for(const r of rows){
    const actual={...r,level:'major',type:'plan'};
    expect(directMajorName(actual)).toBe('音乐学');
    expect(directMajorName({...actual,sourceId:'other'})).toBe(r.majorName);
    expect(directMajorName({...actual,majorName:'音乐学（器乐）<待核>'})).toBe('音乐学（器乐）<待核>');
  }
});

it('separates the Hunan University preparatory year from direct undergraduate enrolment',()=>{
  const rows=all.filter(r=>r.sourceId.startsWith('pubuni-hnu2026-'));
  const prep=rows.filter(r=>r.majorName==='少数民族预科班'||r.majorName==='少数民族预科');
  expect(prep).toHaveLength(24);
  expect(prep.filter(r=>r.educationLevel==='预科'&&r.admissionType?.startsWith('少数民族预科'))).toHaveLength(24);
  expect(rows.filter(r=>r.educationLevel==='普通本科')).toHaveLength(1081);
});

it('preserves all nine historical-track majors of the ordinary Shanxi batch across the merged PDF cells',()=>{
  const rows=all.filter(r=>r.sourceId==='bnu-beijing-2026-14');
  const names=['法学','人文科学试验班','教育学','教育学类','国际经济与贸易','历史学类','汉语言文学','哲学','公共管理类'];
  expect(rows.slice(0,9).map(r=>r.majorName.split('（')[0])).toEqual(names);
  expect(rows.slice(0,9).filter(r=>r.category==='历史类'&&r.subjectRequirements==='不限'&&
    r.admissionType==='普通类'&&r.batch==='普通本科批'&&r.planCount===2)).toHaveLength(9);
  expect(rows[9]?.category).toBe('物理类');
});

it('keeps the HNU early batch and art filter when the original artwork has no separate subject column',()=>{
  const rows=all.filter(r=>r.sourceId.startsWith('pubuni-hnu2026-'));
  const early=rows.filter(r=>r.subjectRequirements?.startsWith('提前批：'));
  expect(early).toHaveLength(11);
  expect(early.filter(r=>r.majorName==='马克思主义理论'&&r.batch==='提前批')).toHaveLength(11);
  const art=rows.filter(r=>r.admissionType==='艺术类');
  expect(art.filter(r=>r.category==='艺术类'&&!r.subjectRequirements)).toHaveLength(24);
  expect(art.filter(r=>r.category==='历史类'&&r.subjectRequirements==='首选历史，再选不限')).toHaveLength(2);
});

it('checks QQH spring applications separately from the provincial regular publication and prior scores',()=>{
  const spring=all.filter(r=>r.schoolName==='齐齐哈尔大学'&&r.province==='黑龙江'&&r.category==='春季高考');
  for(const [year,count,seats] of [[2024,4,146],[2025,4,146],[2026,3,116]] as const){
    const rows=spring.filter(r=>r.year===year);
    expect(rows.length).toBe(count);
    expect(rows.reduce((n,r)=>n+r.planCount,0)).toBe(seats);
    expect(rows.every(r=>r.batch==='春季高考'&&r.sourceLocator&&sources.get(r.sourceId)?.url.startsWith('https://zs.qqhru.edu.cn/'))).toBe(true);
  }
  expect(spring.filter(r=>r.year===2026).map(r=>r.majorName+r.planCount).sort()).toEqual(['计算机科学与技术60','市场营销28','财务管理28'].sort());
});
