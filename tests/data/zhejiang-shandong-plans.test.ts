import {readFileSync,readdirSync} from 'node:fs';
import {describe,expect,it} from 'vitest';
import type {PlanRow} from '../../scripts/test/business/admissions-screening';
type Entry=PlanRow & {sourceLocator?:string};
const folder='dist/admissions-db/';
const files=readdirSync(folder);
const read=(name:string)=>JSON.parse(readFileSync(folder+name,'utf8'));
const plans=files.filter(f=>/^province-(33-plan-202[56]|37-plan-2025)-/.test(f)).flatMap(f=>read(f).records as Entry[]);
const find=(school:string,year:number,province='浙江')=>plans.filter(r=>r.schoolName===school&&r.year===year&&r.province===province);
describe('独立校方计划对照浙鲁首轮投档表',()=>{
  it('杭州师大校方两年普通计划PDF首行人数发生变化，不以新年数据覆盖历史',()=>{
    for(const [year,n,total,finance]of [[2025,46,2464,12],[2026,42,2738,10]] as const){
      const rows=find('杭州师范大学',year).filter(r=>r.admissionType==='普通类');
      expect(rows).toHaveLength(n);
      expect(rows.reduce((a,r)=>a+Number(r.planCount),0)).toBe(total);
      expect(rows.find(r=>r.majorName==='金融工程')).toMatchObject({planCount:finance,subjectRequirements:'物理(1门科目考生必须选考方可报考)'});
    }
  });
  it('浙江工业大学2025普通类专业行不加地方专项合计，次年序号不能当专业代码',()=>{
    const a=find('浙江工业大学',2025);
    expect(a).toHaveLength(45);
    expect(a.reduce((n,p)=>n+Number(p.planCount),0)).toBe(2517);
    expect(a.find(r=>r.majorCode==='001')).toMatchObject({majorName:'健行学院实验班(人文社科)',planCount:5});
    const b=find('浙江工业大学',2026);
    expect(b.length).toBeGreaterThan(0);
    expect(b.filter(r=>r.majorCode)).toHaveLength(0);
  });
  it('济南大学山东同名专业分为济南走读、地方专项与常规批',()=>{
    const a=find('济南大学',2025,'山东');
    expect(a).toHaveLength(136);
    expect(a.filter(r=>r.majorName==='土木工程').map(r=>[r.schoolCode,r.batch,r.planCount]).sort()).toEqual([
      ['Y016','济南走读',10],['A427','常规批（本科）',17],['A427','地方专项计划',16]
    ].sort());
  });
  it('湖南科技大学按省年筛选校方计划，不以艺体人数补普通类',()=>{
    for(const [province,year,count] of [['浙江',2025,56],['浙江',2026,57],['山东',2025,71]] as const){
      const rows=find('湖南科技大学',year,province).filter(r=>r.category==='综合改革');
      expect(rows).toHaveLength(count);
      if(province==='浙江')expect(rows.find(r=>r.majorName==='安全工程')).toMatchObject({planCount:3,batch:'普通类'});
      else expect(rows.find(r=>r.majorName==='采矿工程')).toMatchObject({planCount:4,batch:'常规批（本科）'});
    }
  });
  it('中央民族大学浙江录取专业不能跨年填选科或人数',()=>{
    expect(find('中央民族大学',2025).find(r=>r.majorName==='民族学')).toMatchObject({subjectRequirements:'历史必选',planCount:2});
    expect(find('中央民族大学',2026).find(r=>r.majorName==='历史学类')).toMatchObject({subjectRequirements:'历史必选',planCount:2});
  });
  it('原表坐标和代码可追溯，保留学院及方向',()=>{
    expect(find('武汉晴川学院',2026).find(r=>r.majorName==='机械电子工程')).toMatchObject({planCount:2,sourceLocator:expect.stringContaining('表2第5行第4列')});
    expect(find('广东工业大学',2025).find(r=>r.majorName==='能源动力类')).toMatchObject({planCount:2,category:'综合改革'});
  });
});
it('按原件审计清单复核新分片，没有将投档行改作计划或跨省年复制',()=>{
  const manifest=read('manifest.json');
  const refs=new Map<string,{url:string;years:number[];sha256:string;type:string;retrievedAt:string}>(manifest.sources.map((s:{id:string})=>[s.id,s]));
  const rows=plans.filter(p=>/^(?:zj-sd-school|invzjsd|zjpub49|sdpub49)-/.test(p.sourceId));
  expect(rows).toHaveLength(3446);
  expect(new Set(rows.map(r=>r.schoolName)).size).toBe(79);
  expect(new Set(rows.map(r=>[r.schoolName,r.year,r.province].join('/'))).size).toBe(129);
  expect(new Set(rows.map(r=>r.sourceId)).size).toBe(127);
  expect(new Set(rows.map(r=>r.id)).size).toBe(rows.length);
  expect(rows.reduce((n,r)=>n+Number(r.planCount),0)).toBe(95782);
  for(const [province,year,n]of [['浙江',2025,1034],['浙江',2026,915],['山东',2025,1497]] as const)
    expect(rows.filter(r=>r.province===province&&r.year===year)).toHaveLength(n);
  const invalid=rows.filter(r=>{
    const source=refs.get(r.sourceId);
    return !source||source.type!=='plan'||!source.years.includes(r.year)||!source.retrievedAt||
      !/^https?:\/\//.test(source.url)||!(/^[\da-f]{64}$/).test(source.sha256)||!r.sourceLocator?.trim()||
      r.level!=='major'||r.type!=='plan'||!r.majorName?.trim()||!Number.isSafeInteger(r.planCount)||!r.planCount||
      r.minScore!=null||r.minRank!=null;
  });
  expect(invalid.map(r=>r.id)).toEqual([]);
});
it('青科高密法学独立计划90，不能由另一阶段的92替换',()=>{
  const campus=find('青岛科技大学',2025,'山东').filter(r=>r.majorName==='法学'&&('campus'in r)&&r.campus==='高密校区');
  expect(campus.map(r=>r.planCount)).toEqual([90]);
  const filed=files.filter(f=>f.startsWith('province-37-admission-2025-')).flatMap(f=>read(f).records as Entry[]);
  expect(filed.filter(r=>r.sourceId==='national-sd2025'&&r.schoolCode==='Y003'&&r.majorName?.startsWith('法学')).map(r=>r.planCount)).toEqual([92]);
});
it('校方未分科类时显式标明，不能把专业要求猜成科类',()=>{
  const rows=plans.filter(r=>/^(?:zj-sd-school|invzjsd|zjpub49|sdpub49)-/.test(r.sourceId));
  expect(rows.filter(r=>!r.category)).toHaveLength(0);
  expect(find('浙江工业大学',2025).find(r=>r.majorCode==='001')?.category).toBe('原表未分科类');
});
it('广东工业大学2026年浙江原图第10行保留院系原名',()=>{
  expect(find('广东工业大学',2026).find(r=>r.majorName==='法学')).toMatchObject({text:'法学院',planCount:1});
});
it('校表艺考与备注中明示的艺体科类单列，未核清的招生渠道不与普通计划混用',()=>{
  const batch=plans.filter(r=>r.sourceId.startsWith('invzjsd-'));
  expect(batch.filter(r=>r.admissionType?.includes('艺考类')).map(r=>r.id)).toEqual([]);
  for(const id of ['invzjsd-a9a3e2f301276f2d-t1-r60-c21','invzjsd-a5b55965a252e4d5-t1-r4-c2','invzjsd-21e856c8d9f10c9e-t12-r61-c11','invzjsd-2e100c3a5cd56005-t1-r45-c12','invzjsd-c3c58e35be693dd2-t1-r34-c13'])
    expect(batch.some(r=>r.id===id)).toBe(false);
  expect(batch.filter(r=>r.schoolName==='江苏大学'&&r.majorName==='产品设计')).toHaveLength(0);
});
it('校表注明普通类时保留专业名含体育、设计的校方计划',()=>{
  expect(find('江西科技学院',2025).find(r=>r.majorName==='休闲体育')).toMatchObject({batch:'普通类',planCount:2});
  expect(plans.find(r=>r.schoolName==='温州商学院'&&r.majorName==='视觉传达设计'&&r.admissionType==='普通类')).toMatchObject({planCount:80});
});
it('浙江外国语学院校表分年保留方向差异，2026三位一体25人与普通12人分开',()=>{
  const joint=(year:number)=>find('浙江外国语学院',year).filter(r=>r.majorName?.startsWith('西班牙语（中外合作办学）')).map(r=>[r.majorName,r.planCount]);
  expect(joint(2025)).toEqual([['西班牙语（中外合作办学）（旅游方向）',15]]);
  expect(joint(2026)).toEqual([['西班牙语（中外合作办学）',12]]);
  const filed=files.filter(f=>f.startsWith('province-33-admission-2026-')).flatMap(f=>read(f).records as Entry[]);
  expect(filed.find(r=>r.id==='national-zj2026-18903')).toMatchObject({majorName:'西班牙语(中外合作办学)(旅游方向)',planCount:12});
});
it('浙江越秀外国语学院翻译专业的建设点标记与外语限制同时存在',()=>{
  const rows=find('浙江越秀外国语学院',2026);
  expect(rows.find(r=>r.majorName==='翻译')).toMatchObject({planCount:95,text:'外语语种要求为英语。国家一流专业建设点'});
  expect(rows.find(r=>r.majorName==='日语')).toMatchObject({text:'国家一流专业建设点'});
});
it('哈医大独立校区入口和校本部区分年份、选科与护理学双学士项目',()=>{
  for(const [province,year,n,quota,nursing]of [['浙江',2025,3,7,3],['浙江',2026,5,11,3],['山东',2025,14,38,8]] as const){
    const entry=find('哈尔滨医科大学',year,province);
    const rows=entry.filter(r=>'campus'in r&&r.campus==='大庆校区');
    expect(rows).toHaveLength(n);
    expect(rows.reduce((a,r)=>a+Number(r.planCount),0)).toBe(quota);
    expect(rows.find(r=>r.majorName==='护理学')).toMatchObject({planCount:nursing,subjectRequirements:expect.stringContaining('生物'),text:expect.stringContaining('不招色盲、色弱')});
    expect(entry.filter(r=>r.majorName?.startsWith('护理学'))).toHaveLength(2);
  }
  const main=find('哈尔滨医科大学',2026).filter(r=>'campus'in r&&r.campus==='校本部');
  expect(main).toHaveLength(20);
  expect(main.reduce((a,r)=>a+Number(r.planCount),0)).toBe(35);
  expect(main.find(r=>r.majorName==='护理学（双学士学位培养项目）')).toMatchObject({planCount:1,text:expect.stringContaining('公共事业管理')});
});
it('哈医大2025校本部保留静态校表与同年查询的双来源，不为补充选科重复计数',()=>{
  const rows=['浙江','山东'].flatMap(p=>find('哈尔滨医科大学',2025,p)).filter(r=>'campus'in r&&r.campus==='校本部');
  expect(rows).toHaveLength(43);
  expect(rows.filter(r=>r.subjectRequirements&&r.category==='综合改革'&&r.sourceLocator?.includes('data.zsjhList['))).toHaveLength(43);
  expect(rows.filter(r=>'text'in r&&String(r.text).includes('不招色盲、色弱'))).toHaveLength(41);
  const sd=rows.filter(r=>r.province==='山东');
  expect(sd.find(r=>r.majorName==='护理学（护理学与公共事业管理双学位）')).toMatchObject({planCount:3,subjectRequirements:'生物(1门科目考生必须选考方可报考)',universityMajorCode:'01'});
  expect(sd.filter(r=>r.majorName==='公共事业管理'||r.majorName==='法学').filter(r=>r.subjectRequirements?.includes('历史')&&!('text'in r&&String(r.text).includes('色盲')))).toHaveLength(2);
  const sources=read('manifest.json').sources as {id:string;url:string;assetUrl?:string;assetSha256?:string}[];
  for(const id of new Set(rows.map(r=>r.sourceId))){
    const source=sources.find(s=>s.id===id);
    expect(source?.url).toContain('hrbmu.edu.cn/zhaosheng/');
    expect(source?.assetUrl).toContain('zscx.hrbmu.edu.cn/');
    expect(source?.assetSha256).toMatch(/^[a-f0-9]{64}$/);
  }
});
it('浙江外国语学院山东计划取首发分省表，独立于录取统计中不同的金融与波兰语列',()=>{
  const rows=find('浙江外国语学院',2025,'山东');
  expect(rows).toHaveLength(12);
  expect(rows.reduce((a,r)=>a+Number(r.planCount),0)).toBe(36);
  expect(rows.find(r=>r.majorName==='金融工程')).toMatchObject({planCount:4,category:'综合改革',sourceLocator:expect.stringContaining('第30行')});
  expect(rows.find(r=>r.majorName==='波兰语')).toMatchObject({planCount:2});
  expect(rows.some(r=>r.majorName==='音乐学（师范）'||r.majorName==='艺术与科技'||r.majorName==='美术学（师范）')).toBe(false);
  expect(rows.find(r=>r.majorName==='数学与应用数学（师范）')?.planCount).toBe(6);
});
