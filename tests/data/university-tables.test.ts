import {expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import type {PlanRow} from '../../scripts/test/business/admissions-screening';

const read=(file:string)=>JSON.parse(readFileSync('dist/admissions-db/'+file,'utf8'));
const manifest=read('manifest.json');
it('湖北商贸学院同名本专科按原表独立区分',()=>{
  const records:PlanRow[]=[];
  for(const f of manifest.provinces.find((p:{province:string})=>p.province==='河北').files){
    if(f.type!=='plan'||f.year!==2026)continue;
    for(const r of read(f.file).records)if(r.schoolName==='湖北商贸学院'&&r.majorName==='电子商务（中软信创班）'&&r.category==='历史')records.push(r);
  }
  expect(records).toHaveLength(2);
  expect(records).toEqual(expect.arrayContaining([expect.objectContaining({educationLevel:'本科',planCount:2}),expect.objectContaining({educationLevel:'专科',planCount:10})]));
});
it.each([
  ['常州工学院',2026,'北京','电子商务','综合改革',2],
  ['商丘工学院',2026,'安徽','车辆工程','物理类',10],
  ['长春职业技术大学',2026,'吉林','计算机应用工程','物理类',54],
  ['长春职业技术大学',2026,'河北','机械设计与制造','物理类',10],
  ['长春职业技术大学',2025,'吉林','食品工程技术','物理类',69],
  ['广西工程职业学院',2026,'广西','广告艺术设计','艺术(历史类)',100],
  ['广西工程职业学院',2026,'广东','电气自动化技术','历史类',60],
  ['河南经贸职业学院',2024,'山东','大数据与会计','综合改革',15],
  ['山东青年政治学院',2026,'河北','人力资源管理','历史类',5],
  ['山东青年政治学院',2025,'河北','人力资源管理','历史类',5],
  ['江西飞行学院',2024,'江西','飞行器制造工程','物理化学组',209],
  ['铜陵学院',2026,'河南','税收学','历史类',5],
  ['陕西国际商贸学院',2026,'陕西','健康服务与管理','历史类',7],
  ['安徽城市管理职业学院',2026,'河北','老年保健与管理','历史类',3],
  ['济宁汽车工程职业学院',2026,'山东','机械制造及自动化','春季高考',108],
  ['湖州学院',2026,'浙江','电气工程及其自动化','综合改革',30],
  ['湖州学院',2026,'上海','国际经济与贸易','综合改革',2],
  ['河南大学',2025,'浙江','会计学（大数据会计）','综合改革',5],
  ['河南大学',2025,'云南','会计学（大数据会计）','历史类',2],
  ['河南大学',2025,'新疆','中国语言文学类（汉语言文学、汉语国际教育）','文史',2],
  ['河南大学',2025,'天津','视觉传达设计（中俄）','艺术(不分文理)',3],
  ['河南财经政法大学',2025,'安徽','外国语言文学类','历史类',2],
  ['鄂州职业大学',2026,'安徽','空中乘务','历史类',3],
  ['黎明职业大学',2025,'安徽','市政工程技术','历史',2],
  ['海南工商职业学院',2025,'安徽','现代物流管理','物理类',3],
  ['江苏建筑职业技术大学',2026,'河北','工程造价','物理类',7],
  ['四川职业技术学院',2026,'安徽','智慧旅游技术应用','历史类',5],
  ['曹妃甸职业技术学院',2026,'天津','机电设备技术','综合改革',10],
  ['随州职业技术学院',2026,'山东','临床医学','综合改革',10],
  ['张家界学院',2026,'湖南','医学影像技术','历史类',34],
  ['张家界学院',2026,'湖南','会计学','历史类',60],
  ['珠海城市职业技术学院',2025,'安徽','市场营销','历史类',2],
  ['武昌理工学院',2026,'北京','智能科学与技术(华为精英班)','普通类',1],
  ['九江学院',2024,'北京','金融工程','综合',2],
  ['九江学院',2025,'北京','会计学','综合',2],
  ['九江学院',2026,'北京','会计学','综合',2],
  ['江西科技学院',2026,'安徽','会计学','历史类',3],
  ['江西科技学院',2026,'海南','计算机网络技术','综合改革',3],
  ['河北工程技术学院',2026,'安徽','人工智能','物理类',3],
  ['河北工程技术学院',2025,'安徽','人工智能','物理类',5],
  ['河北工程技术学院',2024,'安徽','智能科学与技术','理工',5],
  ['德州科技职业学院',2025,'安徽','宠物医疗技术','历史类',1],
  ['泉州信息工程学院',2026,'浙江','电子信息工程','物理+化学',5]
] as const)('%s %i %s %s 原件对照',(school,year,province,major,category,n)=>{
  const rows:PlanRow[]=[];
  for(const p of manifest.provinces)if(p.province===province){
    for(const f of p.files)if(f.type==='plan'&&f.year===year){
      for(const r of read(f.file).records)if(r.schoolName===school&&r.majorName===major&&r.category===category)rows.push(r);
    }
  }
  if(school==='济宁汽车工程职业学院'){
    expect(rows).toHaveLength(2);
    expect(rows.find(r=>r.majorCode==='21')).toMatchObject({text:'机械制造',planCount:n});
    expect(rows.find(r=>r.majorCode==='22')).toMatchObject({text:'机电技术',planCount:20});
    return;
  }
  if(school==='张家界学院'&&major==='医学影像技术'){
    // Separate published tracks in the same category, on distinct rows of the college table.
    expect(rows).toHaveLength(2);
    expect(rows.find(r=>!r.text)).toMatchObject({educationLevel:'专科',planCount:n});
    expect(rows.find(r=>r.text==='智慧影像方向')).toMatchObject({educationLevel:'专科',planCount:37});
    return;
  }
  expect(rows).toHaveLength(1);
  expect(rows[0]?.planCount).toBe(n);
  if(major==='宠物医疗技术'||school==='泉州信息工程学院')expect(rows[0]?.majorCode).toBe('01');
});
