import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import type {PlanRow} from '../../scripts/test/business/admissions-screening';
const read=(file:string)=>JSON.parse(readFileSync('dist/admissions-db/'+file,'utf8'));
const manifest=read('manifest.json');

it.each([
  ['黑龙江东方学院','江西',2026,'电气工程及其自动化','普通类',5],
  ['北京外国语大学','北京',2025,'国际经济与贸易','统招一批',3],
  ['中国民航大学','天津',2026,'工科试验班（中外合作办学，中欧航空工程师）','普通类',10],
  ['北京印刷学院','北京',2026,'编辑出版学（韬奋班）','普通类文理科',65],
  ['宁夏理工学院','宁夏',2026,'汽车服务工程（中升本）','招收中职毕业生',19]
] as const)('%s %s %i 官网筛选条件限定招生渠道',(school,province,year,majorName,admissionType,n)=>{
  const rows:PlanRow[]=[];
  for(const p of manifest.provinces)if(p.province===province){
    for(const f of p.files)if(f.type==='plan'&&f.year===year){
      for(const r of read(f.file).records)if(r.schoolName===school)rows.push(r);
    }
  }
  expect(rows.filter(r=>r.majorName===majorName&&r.admissionType===admissionType).map(r=>r.planCount)).toEqual([n]);
  if(school==='宁夏理工学院')expect(rows.some(r=>r.majorName==='音乐学'&&r.category==='艺术(历史类)'&&r.admissionType==='艺术类')).toBe(false);
});

it.each([
  ['中国科学技术大学','北京','工科试验班（力学及航天、人形机器人、未来能源及安全）','普通本科','综合改革',2],
  ['北京航空航天大学','山西','数学与应用数学（拔尖学生培养计划）','统招','物理类',2],
  ['北京印刷学院','湖南','编辑出版学（韬奋班）','普通类文理科','历史类',2],
  ['台州科技职业学院','安徽','大数据与会计','普通类','物理类',5],
  ['宁夏职业技术大学','宁夏','园艺技术','高职对口招生（有职业技能测试）','单独考试',45],
  ['台州科技职业学院','浙江','现代物流管理','普通类','综合改革',33],
  ['内蒙古化工职业学院','内蒙古','分析检验技术','普通类（专科）','物理类',21],
  ['湖北三峡职业技术大学','湖北','应用化工技术','技能高考（本科-机械类）','文理综合',15],
  ['中国科学技术大学','安徽','核工程类','普通本科','物理类',6],
  ['北京航空航天大学','北京','计算机科学与技术（拔尖学生培养计划）','统招（限选物理、化学）','综合改革',3],
  ['山东航空学院','山东','飞行技术（公费，山东航空公司和中国邮政航空公司送培）','提前批','综合改革',15]
] as const)('从 %s 官网反查 2026 年 %s %s',(school,province,majorName,admissionType,category,n)=>{
  const rows:PlanRow[]=[];
  for(const p of manifest.provinces)if(p.province===province){
    for(const f of p.files)if(f.type==='plan'&&f.year===2026){
      for(const r of read(f.file).records)if(r.schoolName===school&&r.majorName===majorName&&r.category===category&&r.admissionType===admissionType)rows.push(r);
    }
  }
  expect(rows).toHaveLength(1);
  expect(rows[0]?.planCount).toBe(n);
  if(school==='内蒙古化工职业学院')expect(rows[0]).toMatchObject({majorCode:'01',groupCode:'005'});
  if(school==='北京航空航天大学')expect(rows[0]?.subjectRequirements).toContain('物理,化学');
});

it.each([
  ['兰州工业学院',2025,237,2251,'甘肃','车辆工程',[54]],
  ['兰州工业学院',2026,300,3061,'甘肃','人工智能',[46]],
  ['廊坊燕京职业技术学院',2026,106,2011,'河北','人工智能数据工程技术',[10,14,14]],
  ['安徽汽车职业技术学院',2026,54,1476,'安徽','人工智能应用技术',[100]],
  ['毕节工业职业技术学院',2026,160,3133,'湖南','电气自动化技术',[8,12]],
  ['保定职业技术学院',2026,135,3300,'河北','园艺技术',[10,18,20]],
  ['集宁师范学院',2024,105,2134,'内蒙古','汉语言文学',[3,48]],
  ['安徽卫生健康职业学院',2024,88,2752,'浙江','临床医学',[15]],
  ['济宁汽车工程职业学院',2026,19,1210,'山东','机械制造及自动化',[100]]
] as const)('%s %i 分省原表不重复计入跨列、合计及其他招生渠道',(name,year,count,total,province,major,expected)=>{
  const all:PlanRow[]=[];
  for(const p of manifest.provinces)for(const f of p.files)if(f.type==='plan'&&f.year===year){
    for(const r of read(f.file).records)if(r.schoolName===name)all.push(r);
  }
  const records=name==='济宁汽车工程职业学院'?all.filter(r=>r.category==='夏季高考'):all;
  if(name==='济宁汽车工程职业学院'){
    const spring=all.filter(r=>r.category==='春季高考');
    expect(spring).toHaveLength(34);
    expect(spring.reduce((n,r)=>n+r.planCount!,0)).toBe(990);
    expect(all).toHaveLength(53);
  }
  expect(records).toHaveLength(count);
  expect(records.reduce((s,r)=>s+r.planCount!,0)).toBe(total);
  const subset=(p:string)=>records.filter(r=>r.province===p&&r.majorName===major);
  expect(subset(province).map(r=>r.planCount).sort((a,b)=>a!-b!)).toEqual(expected);
  if(name==='兰州工业学院'&&year===2025){
    expect(records.every(r=>r.text?.includes('合计差异'))).toBe(true);
  }
  if(name==='兰州工业学院'&&year===2026){
    const local=records.filter(r=>r.province==='甘肃');
    for(const [kind,total] of Object.entries({'普通类':1919,'地方专项':360,'建档立卡':150,'老区专项':90,'民族专项':41,'中职对口':80})){
      expect(local.filter(r=>r.admissionType===kind).reduce((n,r)=>n+r.planCount!,0)).toBe(total);
    }
    expect(records.filter(r=>r.educationLevel==='职业本科')).toHaveLength(4);
    expect(subset('江西').map(r=>r.planCount)).toEqual([2]);
    expect(subset('山东').map(r=>r.planCount)).toEqual([2]);
    expect(records.find(r=>r.province==='新疆'&&r.majorName==='车辆工程')?.admissionType).toBe('南疆计划');
    expect(records.find(r=>r.province==='河北'&&r.majorName==='土木工程')?.admissionType).toBe('八协计划');
  }
  if(name==='廊坊燕京职业技术学院'){
    expect(records.filter(r=>r.batch==='专科单招批').reduce((n,r)=>n+r.planCount!,0)).toBe(1400);
    expect(records.some(r=>r.majorName?.includes('3+2'))).toBe(false);
    expect(records.filter(r=>r.province==='山西'&&r.majorName==='书画艺术（书法方向）').map(r=>r.planCount)).toEqual([15]);
  }
  if(name==='集宁师范学院')expect(subset(province).filter(r=>r.admissionType==='内蒙专项').map(r=>r.planCount)).toEqual([3]);
  if(name==='安徽卫生健康职业学院')expect(subset('湖南').map(r=>r.planCount).sort()).toEqual([3,5]);
  if(name==='济宁汽车工程职业学院')expect(subset(province)[0]).toMatchObject({majorCode:'01',subjectRequirements:'不限'});
});

it('长沙科技分科、对口和单招分列，省级已收黑龙江六行不重复',()=>{
  const all:PlanRow[]=[];
  for(const p of manifest.provinces)for(const f of p.files)if(f.type==='plan'&&f.year===2026){
    for(const r of read(f.file).records)if(r.schoolName==='长沙科技职业学院')all.push(r);
  }
  const totals=(p:string)=>{
    const set=all.filter(r=>r.province===p);
    return [set.length,set.reduce((n,r)=>n+r.planCount!,0)];
  };
  expect(totals('黑龙江')).toEqual([6,20]);
  expect(totals('湖南')).toEqual([86,1918]);
  expect(totals('江西')).toEqual([5,15]);
  expect(all).toHaveLength(148);
  expect(all.reduce((n,r)=>n+r.planCount!,0)).toBe(2105);
  const h=all.filter(r=>r.province==='湖南'&&r.majorName==='网络直播与运营');
  expect(h.filter(r=>r.category==='高职单招').map(r=>r.planCount)).toEqual([98]);
});

it.each([
  ['华北理工大学',2024,1015,8748,'河北','人工智能',[3,75]],
  ['常州工学院',2026,69,4032,'江苏','机械设计制造及其自动化',[208]]
] as const)('%s %i 官网普通高考原表增补，按省份扣除既有计划',(name,year,count,total,province,major,sizes)=>{
  const fresh:PlanRow[]=[];
  for(const p of manifest.provinces)for(const f of p.files)if(f.type==='plan'&&f.year===year){
    for(const r of read(f.file).records)if(r.schoolName===name&&/^invschool-(92a924|173d57)/.test(r.sourceId))fresh.push(r);
  }
  expect(fresh).toHaveLength(count);
  expect(fresh.reduce((n,r)=>n+r.planCount!,0)).toBe(total);
  expect(fresh.some(r=>['福建','黑龙江','西藏'].includes(r.province))).toBe(false);
  expect(fresh.filter(r=>r.province===province&&r.majorName===major).map(r=>r.planCount).sort((a,b)=>a!-b!)).toEqual(sizes);
  if(name==='华北理工大学'){
    expect(fresh.find(r=>r.province==='河北'&&r.majorName===major&&r.planCount===3)?.admissionType).toBe('地方专项');
    expect(fresh.find(r=>r.province==='湖南'&&r.majorName===major)?.planCount).toBe(4);
  }else{
    expect(fresh.every(r=>r.province==='江苏')).toBe(true);
    expect(fresh.find(r=>r.province==='江苏'&&r.majorName==='人工智能(中外合作办学)')?.planCount).toBe(80);
  }
});
