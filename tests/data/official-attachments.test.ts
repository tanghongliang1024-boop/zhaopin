import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import type {PlanRow} from '../../scripts/test/business/admissions-screening';

const get=(name:string)=>JSON.parse(readFileSync('dist/admissions-db/'+name,'utf8'));
const m=get('manifest.json'), bySource=new Map<string,(PlanRow & {sourceLocator?:string})[]>();
for(const p of m.provinces)for(const f of p.files)if(f.type==='plan'){
  for(const row of get(f.file).records){
    const group=bySource.get(row.sourceId)??[];
    group.push(row);bySource.set(row.sourceId,group);
  }
}
const entries=(hash:string)=>{
  const sources=m.sources.filter((s:{sha256:string})=>s.sha256?.startsWith(hash));
  expect(sources).toHaveLength(1);
  return bySource.get(sources[0].id)??[];
};
const total=(rows:PlanRow[])=>rows.reduce((n,r)=>n+r.planCount!,0);

it.each([
 ['e92ed55d65599','华北理工大学',2026,1059,9231,'湖南','人工智能',2],
 ['cb894d4de54a1','华北理工大学',2025,1025,8736,'湖南','人工智能',4],
 ['9c1c3cd49cf86','上海海关学院',2026,158,658,'广东','海关管理',60],
 ['693de962f978d','上海海关学院',2025,162,638,'广东','海关管理',93],
 ['c2ce2967051b4','江西农业大学南昌商学院',2025,411,3672,'江西','计算机科学与技术',292],
 ['a02a58668ec4b','常州信息职业技术大学',2026,200,1129,'山东','国际经济与贸易',3],
 ['5e9fc37ff10a7','常州信息职业技术学院',2025,86,209,'山东','软件技术',1]
] as const)('%s %s %i 本科和专科分省原表增量',(sha,name,year,n,seats,province,major,quota)=>{
  const rows=entries(sha);
  expect(rows).toHaveLength(n);
  expect(total(rows)).toBe(seats);
  expect(rows.every(r=>r.schoolName===name&&r.year===year&&r.province&&r.category&&r.sourceLocator)).toBe(true);
  expect(rows.some(r=>r.majorName?.includes('预科')||r.majorName==='预留计划'||['福建','黑龙江','西藏'].includes(r.province))).toBe(false);
  const local=rows.filter(r=>r.majorName===major&&r.province===province);
  expect(total(local)).toBe(quota);
  if(name==='华北理工大学')expect(local[0]).toMatchObject({category:'物理类',batch:'本科批（普通）',admissionType:'非定向'});
  if(name==='上海海关学院'){
    expect(rows.some(r=>r.admissionType==='国家专项')).toBe(true);
    expect(local[0]?.category).toBe('不分文理');
  }
  if(name==='江西农业大学南昌商学院'){
    const art=rows.filter(r=>r.province==='江西'&&r.majorName==='环境设计');
    expect(art.map(r=>[r.category,r.planCount])).toEqual([['历史、物理合列',26]]);
  }
  if(name==='常州信息职业技术大学'){
    expect(rows.filter(r=>r.admissionType==='南疆单列')).toHaveLength(2);
    expect(rows.find(r=>r.province==='江西'&&r.majorName==='国际经济与贸易')).toMatchObject({category:'历史',planCount:2});
  }
});

it('常州信息专科计划的四川物理跨页，首个物理专业和下页同组不串成历史',()=>{
 const all=entries('a02a58668ec4b').filter(r=>r.province==='四川'&&r.category==='物理');
 expect(all).toHaveLength(17);
 expect(all.find(r=>r.majorName==='工业软件开发技术')?.planCount).toBe(10);
 expect(all.find(r=>r.majorName==='智能网联汽车技术')?.planCount).toBe(8);
});
it('沿用常州信息原表跨行学费，保留南疆单列原文',()=>{
 const all=entries('5e9fc37ff10a7') as (PlanRow & {tuition?:string})[];
 expect(all.filter(r=>r.tuition==='7000')).toHaveLength(8);
 expect(all.filter(r=>r.tuition==='5300')).toHaveLength(78);
 expect(all.find(r=>r.province==='新疆'&&r.majorName?.includes('南疆单列'))?.planCount).toBe(4);
});

it.each([
 ['49f14cc20bbc2',2025,196,4293,3983,80],
 ['09a3a8e36f5f6',2026,218,4970,4600,62]
] as const)('%s 江西现代 %i 扫描表纵横核对，福建原表不重复',(sha,year,n,seats,local,ai)=>{
 const a=entries(sha);
 expect(a).toHaveLength(n);
 expect(total(a)).toBe(seats);
 expect(total(a.filter(r=>r.province==='江西'))).toBe(local);
 expect(a.some(r=>r.province==='福建'||r.year!==year)).toBe(false);
 const major=a.filter(r=>r.majorName==='人工智能技术应用'&&r.category==='理工/物理类');
 expect(major.find(r=>r.province==='江西')?.planCount).toBe(ai);
 if(year===2026){
   expect(total(a.filter(r=>r.province==='新疆'&&r.admissionType==='普通民族班'))).toBe(30);
   expect(major.find(r=>r.province==='新疆')?.planCount).toBe(6);
 }
});

it('江西现代扫描表的专业代码和名称同格，按物理列定位',()=>{
 const network=entries('49f14cc20bbc2').filter(r=>r.majorCode==='510307');
 expect(network).toHaveLength(14);
 expect(network.every(r=>r.majorName==='智能互联网络技术')).toBe(true);
 expect(entries('49f14cc20bbc2').find(r=>r.majorName==='材料工程技术'&&r.planCount===70)?.sourceLocator).toBe('第1页 表内第3行 第10列');
 expect(entries('09a3a8e36f5f6').find(r=>r.majorName==='数控技术'&&r.province==='新疆')?.sourceLocator).toBe('第1页 表内第27行 第24列');
});

it.each([
 ['2aef7e6984c82','哈尔滨幼儿师范高等专科学校',2025,136,1282,'吉林','学前教育',10],
 ['e7e31004de9b0','沈阳城市建设学院',2025,501,3328,'辽宁','建筑学',50],
 ['eb6d5acf308b0','沈阳城市建设学院',2024,533,2908,'辽宁','建筑学',53],
 ['463db0b8e01b3','南京财经大学红山学院',2025,363,2489,'江苏','国际经济与贸易',96],
 ['ab47e0f7b2131','安康学院',2024,250,3114,'陕西','思想政治教育',93],
 ['410be322989b8','承德护理职业学院',2025,129,1680,'山东','临床医学',4],
 ['c8bd8e8063b3d','天津滨海汽车工程职业学院',2025,400,7515,'河北','汽车检测与维修技术',304],
 ['4206a7d450729','山东旅游职业学院',2025,72,1803,'山东','酒店管理与数字化运营',138],
 ['5f1371e13b92d','重庆资源与环境保护职业学院',2026,396,2825,'重庆','大数据与会计',11],
 ['9795d2edac5e5','云南商务职业学院',2026,286,1686,'云南','医学检验技术',25],
 ['ec477497d6705','皖江工学院',2025,188,4211,'安徽','水利水电工程',108],
 ['4738a8b30d63f','阜阳理工学院',2024,30,1935,'安徽','数学与应用数学',30],
 ['f7e42dd36980e','河北工艺美术职业学院',2026,77,359,'湖南','产品艺术设计',5],
 ['c7f27ebcfd7b4','广西科技大学',2026,596,7015,'广西','车辆工程',153],
 ['c168f7188f33d','南昌职业大学',2024,339,3200,'河北','建筑工程技术',5],
 ['909e07c8a1362','南昌职业大学',2026,44,800,'河北','旅游管理',2],
 ['7f55b9832c005','平顶山学院',2026,286,6945,'河南','汉语言文学',93],
 ['a16e4f354e932','平顶山学院',2025,285,6868,'河南','汉语言文学',177],
 ['c897a72da8709','兰州工商学院',2026,218,3574,'甘肃','经济与金融',43],
 ['2bdf4c61686cf','兰州工商学院',2025,176,3574,'甘肃','经济与金融',54],
 ['ddcdafc9853c9','曲靖师范学院',2024,370,3383,'山西','汉语言文学',4],
 ['4b3fb9213996e','曲靖师范学院',2026,423,4145,'湖北','经济学',2],
 ['c8e68cbd9f248','电子科技大学中山学院',2024,252,3699,'广东','电子信息工程',93],
 ['f9bcd3efc3759','北京工业大学',2024,22,90,'陕西','机械类',4],
 ['c1e39c78c00b1','北京工业大学',2024,51,137,'四川','机械类',2],
 ['48501949914ba','北京工业大学',2024,194,2686,'北京','机械类',102],
 ['b0cfba6ff2593','漯河医学高等专科学校',2024,90,6969,'河南','临床医学',425],
 ['38ba01acabad0','承德护理职业学院',2026,123,1480,'河北','临床医学',97]
] as const)('%s %s %i 官方附件逐来源核对',(sha,school,year,n,seats,province,major,quota)=>{
 const a=entries(sha);
 expect(a).toHaveLength(n);
 expect(total(a)).toBe(seats);
 expect(a.every(r=>r.schoolName===school&&r.year===year&&r.sourceLocator&&r.category&&r.majorName&&r.province&&r.planCount!>0)).toBe(true);
 expect(total(a.filter(r=>r.majorName===major&&r.province===province))).toBe(quota);
 if(school==='南昌职业大学'){
  const existing=entries(year===2026?'e66fd9fa3327a':'4919da5dbb5ac');
  const overlap=year===2024?'江西':'河北';
  expect(existing.filter(r=>r.province===overlap)).toHaveLength(year===2024?27:15);
  expect(a.filter(r=>r.province===overlap)).toHaveLength(year===2024?31:8);
  expect(existing.every(r=>r.educationLevel==='职业本科')).toBe(true);
  expect(a.every(r=>r.educationLevel==='专科')).toBe(true);
 }
 if(school==='重庆资源与环境保护职业学院')expect(a.some(r=>r.admissionType?.includes('已录取'))).toBe(false);
 if(school==='平顶山学院'&&year===2025)expect(a.some(r=>r.province==='新疆'&&r.majorName==='药学')).toBe(false);
});

it('合并只在原件注明时进行，保留专业层次与未分科类',()=>{
 const a=entries('e7e31004de9b0');
 expect(a.filter(r=>r.province==='天津'&&r.majorName==='建筑学')).toMatchObject([{category:'原表未分科类',planCount:4}]);
 const same=a.filter(r=>r.province==='辽宁'&&r.majorName==='工程造价');
 expect(same.map(r=>[r.educationLevel,r.planCount])).toEqual([['本科',60],['专科',56]]);
 expect(entries('410be322989b8').filter(r=>r.province==='山东'&&r.majorName==='临床医学')).toMatchObject([{planCount:4,sourceLocator:'第1表第8、24行第14列（按备注合计）'}]);
});

it('承德 2026 保留两处人数来源，北京工业大学国家专项和普通计划分列',()=>{
 expect(entries('38ba01acabad0').filter(r=>r.province==='山东'&&r.majorName==='临床医学')).toMatchObject([{planCount:4,sourceLocator:'PDF第1页提取表第7行第14列+PDF第1页提取表第24行第14列'}]);
 expect(entries('f9bcd3efc3759').every(r=>r.admissionType==='国家专项')).toBe(true);
 for(const id of ['c1e39c78c00b1','48501949914ba']){
  expect(entries(id).every(r=>['普通专业','中外合作办学专业','艺术类专业'].includes(r.admissionType??''))).toBe(true);
 }
});

it('保定电力跨页分省，浙江两行按实际普通类批次保留',()=>{
 const a=entries('6723f64a958a6');
 expect(a).toHaveLength(89);
 expect(total(a)).toBe(640);
 expect(a.every(r=>r.schoolName==='保定电力职业技术学院'&&r.year===2026)).toBe(true);
 const other=a.filter(r=>r.province!=='浙江');
 expect(other).toHaveLength(87);
 expect(total(other)).toBe(635);
 expect(other.every(r=>r.educationLevel==='专科')).toBe(true);
 expect(a.filter(r=>r.province==='浙江')).toMatchObject([
  {batch:'普通类',category:'综合改革',majorName:'发电厂及电力系统',planCount:3,sourceLocator:'PDF第2页提取表第11行第5列'},
  {batch:'普通类',category:'综合改革',majorName:'供用电技术',planCount:2,sourceLocator:'PDF第2页提取表第12行第5列'}
 ]);
 expect(a.find(r=>r.province==='河北'&&r.category==='历史类'&&r.majorName==='发电厂及电力系统')?.planCount).toBe(6);
 expect(a.find(r=>r.province==='云南'&&r.majorName==='发电运行技术')).toMatchObject({planCount:2,sourceLocator:'PDF第3页提取表第15行第5列'});
});

it('专业代码和专业代号按原表分别保留，不把校内代号当专业代码',()=>{
 const sd=entries('4206a7d450729'),he=entries('f7e42dd36980e');
 expect(sd.find(r=>r.sourceLocator==='第1表第4行第11列')).toMatchObject({majorCode:'540106',universityMajorCode:'A1',planCount:78});
 expect(he.find(r=>r.sourceLocator==='第1表第183行第6列')).toMatchObject({majorCode:'550106',universityMajorCode:'10',planCount:5});
 expect(sd.some(r=>r.majorCode==='540106H')).toBe(true);
 for(const r of [...sd,...he]){
  expect(r.majorCode).toMatch(/^\d{6}H?$/);
  expect(r.universityMajorCode).toMatch(/^[0-9A-Z]{2}$/);
  expect(r.text).toContain('专业代码'+r.majorCode+'，专业代号'+r.universityMajorCode);
 }
});

it('哈尔滨幼专黑龙江单列四类特殊渠道，不重复普通及艺体统招',()=>{
 const all=[...bySource.values()].flat().filter(r=>r.schoolName==='哈尔滨幼儿师范高等专科学校'&&r.province==='黑龙江'&&r.year===2025);
 const inc=entries('2aef7e6984c82').filter(r=>r.province==='黑龙江');
 expect(all).toHaveLength(56);
 expect(total(all)).toBe(2210);
 expect(inc).toHaveLength(10);
 expect(total(inc)).toBe(462);
 for(const [channel,n] of [['职教高考',106],['单招考试',285],['单独招生',55],['中高职贯通',16]] as const){
   const part=all.filter(r=>r.admissionType===channel);
   expect(total(part)).toBe(n);
   expect(part.every(r=>r.category==='原表未分科类')).toBe(true);
 }
 expect(inc.filter(r=>r.majorName==='音乐制作')).toMatchObject([{planCount:25,sourceLocator:'第1表第39至41行第7列（合并格）'}]);
});
it.each([
 ['b6bab5807ca5d',2026,398,3824,49],
 ['b127299e1b286',2025,367,3623,42]
] as const)('%s 北京工业大学 %i 分省计划，普通批与专项不混计',(hash,year,count,quota,local)=>{
 const a=entries(hash);
 expect(a).toHaveLength(count);
 expect(total(a)).toBe(quota);
 expect(a.every(r=>r.schoolName==='北京工业大学'&&r.year===year&&r.sourceLocator&&r.province&&r.category)).toBe(true);
 expect(a.some(r=>r.province==='北京'&&r.majorName==='社会学类'&&r.planCount===local)).toBe(true);
 expect(a.some(r=>r.admissionType?.includes('国家专项'))).toBe(true);
});

it.each([
 ['3960383ee2481',94,6417,'广东','新能源材料与器件',90],
 ['9e80caa668856',104,282,'山东','地理信息科学',2]
] as const)('%s 惠州学院分开核对广东和省外',(hash,n,quota,province,major,count)=>{
 const a=entries(hash);
 expect(a).toHaveLength(n);
 expect(total(a)).toBe(quota);
 expect(a.every(r=>r.schoolName==='惠州学院'&&r.year===2026&&(r.province==='广东')===(province==='广东'))).toBe(true);
 expect(a.some(r=>r.province===province&&r.majorName===major&&r.planCount===count)).toBe(true);
});

it.each([
 ['b406732d36181',2026,487,6023,'环境设计',30],
 ['51a2c9cef6000',2025,450,5973,'飞行技术',10]
] as const)('%s 内蒙古工业大学 %i 民族班和专项分别保留',(hash,year,n,quota,major,places)=>{
 const a=entries(hash);
 expect(a).toHaveLength(n);
 expect(total(a)).toBe(quota);
 expect(a.every(r=>r.schoolName==='内蒙古工业大学'&&r.year===year&&r.category&&r.sourceLocator)).toBe(true);
 expect(a.some(r=>r.majorName===major&&r.planCount===places&&r.province==='内蒙古')).toBe(true);
 expect(a.filter(r=>r.admissionType==='民族班')).toHaveLength(12);
 expect(a.filter(r=>r.admissionType==='地方专项')).toHaveLength(10);
 expect(a.filter(r=>r.admissionType==='国家专项')).toHaveLength(8);
});

it('保定电力 2025 供电服务定向地区分列，四川民族学院 2024 藏文单考与加试区分层次',()=>{
 const electric=entries('34f3230a02ced');
 expect(electric).toHaveLength(123);
 expect(total(electric)).toBe(532);
 const orders=electric.filter(r=>r.admissionType?.includes('供电服务工订单班'));
 expect(orders).toHaveLength(38);
 expect(electric.find(r=>r.sourceLocator==='PDF第1页提取表第2行第5列')).toMatchObject({year:2025,province:'河北',majorName:'发电厂及电力系统',planCount:7});
 const a=entries('c9793b3843451');
 expect(a).toHaveLength(107);
 expect(total(a)).toBe(3652);
 expect(a.find(r=>r.sourceLocator==='PDF第1页提取表第3行第9列')).toMatchObject({province:'四川',majorName:'中国少数民族语言文学（藏语言文学）',admissionType:'藏文单考',educationLevel:'本科',planCount:68});
 expect(a.find(r=>r.sourceLocator==='PDF第1页提取表第48行第10列')).toMatchObject({province:'四川',majorName:'电子商务',admissionType:'藏文加试',educationLevel:'专科',planCount:4});
});
