import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';

type Row={sourceId:string;sourceLocator:string;admissionType?:string;subjectRequirements?:string;
  schoolName:string;majorName:string;year:number;province:string;educationLevel:string;
  duration?:string;tuition?:string;campus?:string;text?:string;planCount:number;type:string;level:string};
type File={type:string;file:string;year:number};
const dir='dist/admissions-db/';
const read=(file:string):unknown=>JSON.parse(readFileSync(dir+file,'utf8'));
const manifest=read('manifest.json') as {sources:{id:string;sha256:string;notes?:string}[];provinces:{province:string;files:File[]}[]};
function select(school:string,province:string,year:number,degree:string){
  return manifest.provinces.filter(p=>p.province===province).flatMap(p=>p.files)
    .filter(f=>f.type==='plan'&&f.year===year).flatMap(f=>(read(f.file) as {records:Row[]}).records)
    .filter(r=>r.type==='plan'&&r.level==='major'&&r.province===province&&r.year===year
      &&r.schoolName===school&&r.educationLevel===degree);
}
function total(rows:Row[]){return rows.reduce((n,r)=>n+r.planCount,0);}

// Manually read the published images, including footnotes and merged cells.
// Look up the original by its bytes only after selecting via the shipped manifest.
// Two different provinces can share an asset, and even the same source ID.
function verify(rows:Row[],sha:string,expected:Record<string,number>){
  expect(rows.map(r=>[r.majorName,r.planCount]).sort()).toEqual(Object.entries(expected).sort());
  const sources=manifest.sources.filter(s=>s.sha256===sha);
  for(const row of rows){
    expect(sources.some(s=>s.id===row.sourceId),row.majorName).toBe(true);
    expect(row.sourceLocator.trim(),row.majorName).not.toBe('');
  }
}
const degreeSheet='ba7a584e1025425b3d3281e06b53f35411d25f65746bbfa09007cb275cb39702';

// https://zs.guangshaxy.com/zsxxxl02/content_66931  图片正文 2025，序号 1–23、27、28。
// 784 中六个星号提前计划合计 113。24–26 行的体育列 150 不在 784 内。
it('广厦 2025 浙江专科仅取普高普通列，扣除星号提前招生和体育列',()=>{
  const rows=select('浙江广厦建设职业技术大学','浙江',2025,'专科');
  expect(rows).toHaveLength(25);
  expect(total(rows)).toBe(671);
  const jiangbei={建筑设计:13,建设工程监理:12,道路与桥梁工程技术:13,建筑经济信息化管理:25,
    金融科技应用:35,大数据与财务管理:37,护理:29,康复治疗技术:25,智慧健康养老服务与管理:60,
    民航安全技术管理:55,社会工作:37};
  const mudiao={计算机应用技术:8,虚拟现实技术应用:7,机械制造及自动化:26,机电一体化技术:16,
    药品生产技术:20,药品质量与安全:26,药学:29,环境监测技术:30,环境工程技术:40,
    新能源材料应用技术:35,国际经济与贸易:30,商务英语:30,视觉传达设计:19,摄影与摄像艺术:14};
  verify(rows,'95c8973c73241f0ded8eee77353c563944e908aba23f4804ba46d8732cb563bb',{...jiangbei,...mudiao});
  for(const r of rows){
    expect(r).toMatchObject({campus:r.majorName in jiangbei?'江北校区':'木雕小镇校区',
      tuition:'20000',subjectRequirements:'不提科目要求',admissionType:'普通计划'});
  }
});

// http://www.cstu.edu.cn/zsw/info/1211/3791.htm  专科第 1–15 行，浙江 80 中有体育教育 4。
it.each([['浙江',7,76],['山东',8,50]] as const)('长春科技学院专科 %s 2025 将文理合并格计一次，排除体育教育',(province,n,sum)=>{
  const rows=select('长春科技学院',province,2025,'专科');
  expect(rows).toHaveLength(n);
  expect(total(rows)).toBe(sum);
  verify(rows,'c325176bb5f96c43b237dac9de79d689cdeb1ebefe3c0d74c9cd72ca7c76d35c',province==='浙江'?
    {护理:6,口腔医学:34,药学:4,中药学:10,动物医学:10,学前教育:8,数字媒体技术:4}:
    {护理:6,口腔医学:28,医学影像技术:4,医学检验技术:4,药学:2,中药学:2,学前教育:2,大数据与会计:2});
  for(const r of rows){
    expect(r).toMatchObject({duration:'三年',tuition:r.majorName==='口腔医学'?'36000':'16000'});
    // “史/理”是原表科类栏，未写选科限制，不能推定不限。
    expect(r.subjectRequirements??'').toBe('');
  }
});

// http://www.cstu.edu.cn/zsw/info/1211/3801.htm  本科第 1–27 行，浙江艺术类 40、山东艺术类 22 另列。
it.each([['浙江',21,180],['山东',4,8]] as const)('长春科技学院 %s 2025 本科普通专业中仅中医学五年',(province,n,sum)=>{
  const rows=select('长春科技学院',province,2025,'本科');
  expect(rows).toHaveLength(n);
  expect(total(rows)).toBe(sum);
  verify(rows,degreeSheet,province==='浙江'?{
    电子信息科学与技术:3,机械设计制造及其自动化:2,机器人工程:2,
    '计算机类（计算机科学与技术、网络工程、数据科学与大数据技术）':9,新能源汽车工程:3,
    '食品科学与工程类（食品科学与工程、食品质量与安全）':16,应用化学:16,生物工程:8,
    中药学:10,眼视光学:10,康复治疗学:2,护理学:14,中医学:24,财务管理:12,工商管理:9,
    电子商务:8,金融学:12,网络与新媒体:2,英语:7,小学教育:6,汉语国际教育:5,
  }:{机器人工程:2,护理学:2,中医学:2,工商管理:2});
  const standard=['电子信息科学与技术','机械设计制造及其自动化','食品科学与工程类（食品科学与工程、食品质量与安全）',
    '应用化学','生物工程','眼视光学','康复治疗学','工商管理','电子商务','英语','汉语国际教育'];
  for(const r of rows){
    expect(r.duration,r.majorName).toBe(r.majorName==='中医学'?'五年':'四年');
    const tuition=r.majorName==='中医学'?'39000':standard.includes(r.majorName)?'26000':
      ['财务管理','小学教育','金融学'].includes(r.majorName)?'27000':'28000';
    expect(r.tuition,r.majorName).toBe(tuition);
  }
});

// https://zs.qzc.edu.cn/2026/0620/c117a83920/page.htm
// 普通类浙江列与注 2，另核同页本科选考要求图。选考表含艺术体育，不用于补计划。
it('衢州学院 2026 浙江普通类不混入全国合计',()=>{
  const rows=select('衢州学院','浙江',2026,'本科');
  expect(rows).toHaveLength(31);
  expect(total(rows)).toBe(812);
  const both={化学工程与工艺:27,环境工程:26,高分子材料与工程:27,新能源材料与器件:25,
    安全工程:20,机械设计制造及其自动化:28,材料成型及控制工程:8,机械电子工程:25,机器人工程:26,
    智能制造工程:28,储能科学与工程:20,土木工程:15,智能建造:27,电气工程及其自动化:41,自动化:37,
    数据科学与大数据技术:16,人工智能:30,'数学与应用数学（师范）':28};
  const physics={工程管理:13,互联网金融:36};
  const history={'汉语言文学（师范）':45};
  const free={建筑学:17,人力资源管理:31,电子商务:36,旅游管理与服务教育:19,城市管理:19,
    '小学教育（师范）':26,'学前教育（师范）':18,'英语（师范）':26,英语:24,商务英语:48};
  const sha='2bb5cc329379bde6fd4a325b1f21219779172785b379429d87973cd1eb05f131';
  verify(rows,sha,{...both,...physics,...history,...free});
  expect(manifest.sources.find(s=>s.sha256===sha)?.notes)
    .toContain('968ee7b21cea0fd1cbe75e16a754ea74ee156e9ac8469d708bb7c65cd02227aa');
  for(const row of rows){
    const name=row.majorName;
    const subject=name in both?'物理、化学（均须选考）':name in physics?'物理':name in history?'历史':'不限';
    expect(row.subjectRequirements,name).toBe(subject);
    const fee=['机械设计制造及其自动化','土木工程','建筑学','电气工程及其自动化'].includes(name)?6325:
      ['小学教育（师范）','学前教育（师范）','英语（师范）','英语'].includes(name)?5520:
        name in both&&name!=='数学与应用数学（师范）'?5500:4800;
    expect(row.tuition,name).toBe(String(fee)+'元/年');
    expect(row.duration,name).toBe(name==='建筑学'?'5年':'4年');
    const requiresEnglish=['英语','英语（师范）','商务英语'].includes(name);
    expect((row.text??'').includes('外语语种须为英语'),name).toBe(requiresEnglish);
    expect((row.text??'').includes('高考英语单科成绩不低于105分'),name).toBe(requiresEnglish);
  }
});
