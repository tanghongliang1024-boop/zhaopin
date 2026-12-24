import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {hasFilingTable,publishedQuota} from '../../src/modules/admissions/domain/major-query';
import {schoolNameFilter} from '../../src/modules/admissions/domain/school-query';
import type {PlanRow} from '../../scripts/test/business/admissions-screening';

type Row=PlanRow & {resultKind?:string;batchCutoff?:number;rawRow?:number;rawPage?:number;filedCount?:number;sourceLocator?:string};
type Part={file:string;type:string;year:number;records:number};
type Source={id:string;url:string;sha256:string;type:string;imagePages?:{page:number;url:string;sha256:string}[]};
type Manifest={provinces:{province:string;files:Part[];notes:string[]}[];sources:Source[]};
const read=(name:string)=>JSON.parse(readFileSync('dist/admissions-db/'+name,'utf8'));
const manifest:Manifest=read('manifest.json');
const sources=new Map(manifest.sources.map(s=>[s.id,s]));
function records(province:string,year:number,type:string):Row[] {
  const area=manifest.provinces.find(p=>p.province===province);
  if(!area)throw Error('缺生源地 '+province);
  return area.files.filter(f=>f.type===type&&f.year===year).flatMap(f=>(read(f.file) as {records:Row[]}).records);
}

// Read from the first row of the university's public plan for all subject groups.
// The Guizhou 2024 control is NEFU's 统招/历史类 table with its original filters.
const controls=[
  ['湖南',2024,'f32d895836','会计学','物理类',2],
  ['湖南',2025,'f41b22afa0','动画','艺术(不分科目类)',2],
  ['湖北',2024,'c0bd29a2e0','统计学','物理类',2],
  ['湖北',2025,'e907df60ba','地理科学（师范）','物理类',2],
  ['江西',2024,'07ebd5a5b9','人力资源管理','物理类',3],
  ['江西',2025,'35c94cdadf','汉语言文学（师范）','历史类',5],
  ['广东',2024,'201d4f278a','生态学','物理类',2],
  ['广东',2025,'603a7cc3f3','生物制药','物理类',2],
  ['广西',2024,'11009f28d5','旅游管理','物理类',2],
  ['广西',2025,'dc21dfdacb','数字经济','物理类',2],
  ['贵州',2024,'08a00a81408e8b8ddfa3','风景园林','历史类',1],
  ['贵州',2025,'f85761b1cd','生态学','物理类',2]
] as const;
it.each(controls)('%s %i 有该年校方独立专业计划且可定位到原表', (province,year,sha,majorName,category,planCount)=>{
  const schoolName=sha==='08a00a81408e8b8ddfa3'?'东北林业大学':'安徽师范大学';
  const found=records(province,year,'plan').filter(r=>r.schoolName===schoolName&&r.majorName===majorName&&
    r.category===category&&sources.get(r.sourceId)?.sha256.startsWith(sha));
  expect(found).toHaveLength(1);
  expect(found[0]).toMatchObject({type:'plan',level:'major',province,year,schoolName,category,majorName,planCount});
  expect(found[0]?.sourceLocator).toBeTruthy();
  expect(sources.get(found[0]!.sourceId)?.type).toBe('plan');
});

const first={province:'贵州',year:2025,type:'admission',level:'major',category:'物理类',sourceId:'gz-2025-u-p',
  id:'gz-2025-u-p-r1',rawRow:1,schoolName:'阿坝师范学院',schoolCode:'0001',majorName:'数学与应用数学',
  majorCode:'501',batch:'普通类本科批',admissionType:'一般统考生',planCount:1,
  resultKind:'filing',quotaScope:'投档表列计划数（含调整）'};
it('贵州 2025 明列含调整数的专业计划只进入投档表查询',()=>{
  expect(hasFilingTable('贵州','')).toBe(true);
  expect(hasFilingTable('贵州','2025')).toBe(true);
  for(const [p,y] of [['贵州','2024'],['贵州','2026'],['广东','2025'],['湖南','2025']]as const)expect(hasFilingTable(p,y)).toBe(false);
  expect(publishedQuota(first)).toBe(true);
  const {resultKind,quotaScope,...withoutBoth}=first;
  expect(publishedQuota({...withoutBoth,quotaScope})).toBe(false);
  expect(publishedQuota({...withoutBoth,resultKind})).toBe(false);
  expect(publishedQuota(withoutBoth)).toBe(false);
  for(const diff of [{province:'广东'},{year:2024},{level:'group'},{type:'plan'},{category:'历史类'},{batch:'普通类高职（专科）批'},
    {sourceId:'other'},{schoolCode:''},{majorCode:''},{majorName:''},{rawRow:0},{rawRow:18326},{rawRow:1.5},{id:'gz-2025-u-p-r2'},
    {resultKind:'admitted'},{resultKind:null},{quotaScope:'校方计划'},{quotaScope:null},
    {groupCode:'101'},{admissionType:''},{round:'征集志愿'},{planCount:0},{planCount:-1},{planCount:null},{planCount:0.5}])expect(publishedQuota({...first,...diff})).toBe(false);
});
it('贵州 2024 表不含计划列，2025 高职表末行空投档不能调换或虚构人数',()=>{
  const prior=records('贵州',2024,'admission').find(r=>r.id==='gz-2024-u-p-r1');
  expect(prior).toMatchObject({schoolCode:'0001',majorCode:'501',majorName:'数学与应用数学',filedCount:1,minScore:579,minRank:14307});
  expect(prior).not.toHaveProperty('planCount');
  const current=records('贵州',2025,'admission');
  expect(current.find(r=>r.id===first.id)).toMatchObject({...first,filedCount:1,minScore:513,minRank:43548});
  const end=current.find(r=>r.id==='gz-2025-v-p-r6923');
  expect(end).toMatchObject({schoolCode:'3038',majorCode:'505',majorName:'信息安全技术应用',planCount:35});
  expect(end?.minScore??null).toBeNull();
  expect(end?.minRank??null).toBeNull();
  expect(end?.filedCount??null).toBeNull();
  expect(publishedQuota(end!)).toBe(true);
  expect(records('贵州',2025,'plan').some(r=>r.sourceId.startsWith('gz-2025-'))).toBe(false);
});
it('广东专业组人数、投档人数及最低排位独立保留，不能生成专业计划',()=>{
  const row=records('广东',2025,'admission').find(r=>r.sourceId==='gd-2025-u-p'&&r.schoolCode==='10001'&&r.groupCode==='206');
  expect(row).toMatchObject({schoolName:'北京大学',category:'物理类',level:'group',groupPlanCount:34,filedCount:35,minScore:689,minRank:99});
  expect(row).not.toHaveProperty('planCount');
  expect(publishedQuota(row!)).toBe(false);
});

it('贵州清华大学原表 11366 行列计划 29、投档 31，不能抹平或叠加',()=>{
  const records25=records('贵州',2025,'admission');
  const row=records25.find(r=>r.id==='gz-2025-u-p-r11366');
  expect(row).toMatchObject({schoolName:'清华大学',majorCode:'522',rawRow:11366,rawPage:249,planCount:29,filedCount:31,minScore:681,minRank:59});
  expect(publishedQuota(row!)).toBe(true);
});

it('贵州 2025 的四份原表具有独立序号和计划列，含投档人数为零及留白',()=>{
  // Independent PDF table totals and last printed serials, not the application summary.
  const all=records('贵州',2025,'admission').filter(publishedQuota);
  for(const [sourceId,n,total]of [['gz-2025-u-p',18325,129752],['gz-2025-u-h',6318,32012],
      ['gz-2025-v-p',6923,72902],['gz-2025-v-h',5397,45923]]as const){
    const part=all.filter(r=>r.sourceId===sourceId);
    expect(part).toHaveLength(n);
    expect(new Set(part.map(r=>r.rawRow)).size).toBe(n);
    expect(part.reduce((s,x)=>s+Number(x.planCount),0)).toBe(total);
  }
  expect(all.filter(x=>x.filedCount===0)).toHaveLength(235);
  expect(all.filter(x=>x.filedCount==null)).toHaveLength(1837);
  expect(all.filter(x=>x.filedCount===0||x.filedCount==null).every(x=>x.minScore==null&&x.minRank==null)).toBe(true);
});

it('各省原表有投档不足和特殊类别时保留原始口径',()=>{
  const hb=records('湖北',2024,'admission');
  const cutoff=hb.find(r=>r.sourceId==='hb-2024-u-h'&&r.groupCode==='A04303');
  expect(cutoff).toMatchObject({schoolName:'北京体育大学',level:'group',batchCutoff:432});
  expect(cutoff?.minScore??null).toBeNull();
  const hn=records('湖南',2024,'admission');
  expect(hn.find(t=>t.sourceId==='hn-2024-u'&&t.rawRow===4)).toMatchObject({schoolName:'北京大学',schoolCode:'1101',groupCode:'103',minScore:656});
  expect(hn.find(t=>t.sourceId==='hn-2024-v'&&t.rawRow===4)).toMatchObject({schoolName:'北京电子科技职业学院',groupCode:'102',minScore:456});
  expect(hn.filter(t=>t.sourceId==='hn-2024-u'&&t.minScore==null)).toHaveLength(136);
  const gx=records('广西',2024,'admission');
  expect(gx.find(t=>t.sourceId==='gx-2024-u-p'&&t.schoolCode==='10001'&&t.groupCode==='102')).toMatchObject({schoolName:'北京大学',minScore:682});
  const jx=records('江西',2024,'admission');
  expect(jx.filter(t=>t.sourceId==='jx-2024-u'&&t.category==='三校生类')).toHaveLength(6);
  expect(jx.filter(t=>t.sourceId==='jx-2024-v'&&t.category==='三校生类')).toHaveLength(72);
  expect(jx.find(t=>t.sourceId==='jx-2024-u'&&t.rawRow===1)).toMatchObject({schoolCode:'0003',groupCode:'102',schoolName:'中国人民公安大学',minScore:606,minRank:1544});
  const art=records('江西',2025,'admission').find(t=>t.id==='jmu2025-4135010390-jx-art-16dd49777b69bf67-r23');
  expect(art).toMatchObject({schoolName:'集美大学',majorName:'视觉传达设计',minScore:580.67});
  expect(art).not.toHaveProperty('admittedCount');
});

// Hubei 2025: count the image grid, excluding headings, footnotes and blank space.
// Last-page hashes and the absence of the minimum score are independent source controls.
it.each([
  ['hb-2025-u-h',31,1384,4,'c37360a23'],['hb-2025-u-p',71,3176,16,'c3d3e9c05'],
  ['hb-2025-v-h',21,908,33,'db1646f28'],['hb-2025-v-p',25,1061,26,'a7c0ab6b4']
] as const)('%s 逐页保留原图和无投档考生的空白分数',(id,pages,count,blanks,last)=>{
  const rows=records('湖北',2025,'admission').filter(r=>r.sourceId===id);
  expect(rows).toHaveLength(count);
  const images=sources.get(id)?.imagePages;
  expect(images).toHaveLength(pages);
  expect(images?.every((x,i)=>x.page===i+1&&new URL(x.url).hostname==='jyt.hubei.gov.cn'&&/^[0-9a-f]{64}$/.test(x.sha256))).toBe(true);
  expect(images?.at(-1)?.sha256.startsWith(last)).toBe(true);
  expect(new Set(rows.map(r=>r.groupCode)).size).toBe(count);
  expect(new Set(rows.map(r=>r.rawPage)).size).toBe(pages);
  expect(rows.every(r=>r.level==='group'&&r.resultKind==='filing'&&!r.majorName&&r.planCount==null&&
    r.batchCutoff==null&&r.sourceLocator?.startsWith('图片 第'+r.rawPage+'页，数据第'))).toBe(true);
  const empty=rows.filter(r=>r.minScore==null);
  expect(empty).toHaveLength(blanks);
  expect(empty.every(r=>r.text?.includes('无投档考生'))).toBe(true);
});
it('湖北图片中选科和组号按原页核实，水印不能成为科目或分数',()=>{
  const rows=records('湖北',2025,'admission');
  const group=(code:string)=>rows.find(r=>r.groupCode===code);
  expect(group('A00106')).toMatchObject({schoolName:'北京大学',minScore:668,rawPage:1});
  expect(group('A00107')).toMatchObject({schoolName:'北京大学',minScore:663,text:'国家专项计划'});
  expect(group('A08111')).toMatchObject({schoolName:'东北师范大学',minScore:597,rawPage:2});
  expect(group('F09501')).toMatchObject({schoolName:'天津医科大学',rawPage:10,text:expect.stringContaining('无投档考生')});
  expect(group('F09501')?.minScore).toBeUndefined();
  expect(group('A00108')).toMatchObject({category:'物理类',minScore:682});
  expect(group('A00607')).toMatchObject({schoolName:'北京航空航天大学',subjectRequirements:'首选物理；再选科目：化',minScore:630});
  expect(group('C15009')).toMatchObject({schoolName:'武汉商学院',minScore:431});
  expect(group('X48802')).toMatchObject({schoolName:'昆玉职业技术学院',minScore:311,rawPage:25});
});

it('各生源地覆盖说明区分省级投档和学校计划，不能继续说没有省级明细或漏掉已收录年份',()=>{
  for(const p of ['湖南','湖北','江西','广东','广西','贵州']){
    const notes=manifest.provinces.find(entry=>entry.province===p)!.notes.join(' ');
    expect(notes).not.toContain('尚未采集可核验的省级明细');
    expect(notes).toMatch(/2024、2025 年.*投档/);
    if(p==='江西'||p==='广西'){
      expect(notes).not.toContain('湖南大学2024/2025年计划尚未完成核验');
      expect(records(p,2025,'plan').filter(r=>r.schoolName==='湖南大学')).toHaveLength(p==='江西'?53:52);
    }
  }
});
it('广东同校不同招生渠道只按公示表、代码、层次与完整后缀查阅，原名与计划核对仍隔离',()=>{
  const name='深圳大学',directory=[{name,code:'4144010590'}];
  const lookup=schoolNameFilter(name,directory);
  const track='深圳大学(地方专项)';
  const row={year:2025,province:'广东',type:'admission',level:'group',resultKind:'filing',schoolCode:'10590',
    sourceId:'gd-2025-u-h',batch:'本科普通类',category:'历史类'};
  expect(lookup(track,row)).toBe(true);
  expect(lookup('深圳大学（中外合作办学）',row)).toBe(true);
  for(const change of [{year:2024},{type:'plan'},{province:'广西'},{level:'major'},{resultKind:'admission'},
    {sourceId:'other'},{schoolCode:'01590'},{batch:'专科普通类'},{category:'物理类'}])
    expect(lookup(track,{...row,...change})).toBe(false);
  for(const other of ['深圳大学城','深圳大学(珠海校区)','深圳大学(地方专项)附属','深圳大学(独立学院)','深圳大学(地方专项)(国际班)'])
    expect(lookup(other,row)).toBe(false);
  expect(schoolNameFilter(name,[...directory,...directory])(track,row)).toBe(false);
  expect(schoolNameFilter(name,directory,'printed')(track,row)).toBe(false);
  expect(schoolNameFilter(name,directory,'link')(track,row)).toBe(false);
  expect(schoolNameFilter(track,directory,'printed')(track,row)).toBe(true);
  for(const [year,groups] of [[2024,['211','243','251','252','253','254','255']],[2025,['211','243','251','252','253','254','255','256']]] as const){
    const recordsGD=records('广东',year,'admission').filter(r=>r.schoolName!==name&&lookup(r.schoolName,r));
    expect(recordsGD.map(r=>r.groupCode).sort()).toEqual(groups);
    expect(recordsGD.every(r=>r.planCount==null&&r.level==='group')).toBe(true);
  }
});

it('官网直达地址不保存访问时附带的临时参数，保留核验的原件和专业计划',()=>{
  const id='night33-468-ce03cb65ac7516-33';
  const source=sources.get(id)!;
  expect(new URL(source.url).search.length).toBe(0);
  expect(source.url).toBe('https://www.qgxy.cn/contents/201/7941.html');
  expect(source.sha256.startsWith('ce03cb65ac7516')).toBe(true);
  const plans=records('江西',2025,'plan').filter(t=>t.sourceId===id);
  expect(plans).toHaveLength(4);
  expect(plans.map(t=>[t.majorName,t.planCount])).toEqual([
    ['国际经济与贸易',5],['工商管理',4],['财务管理',6],['机械设计制造及其自动化',5]
  ]);
});
it.each([['江西',2024,'jx-2024-',7270],['广西',2024,'gx-2024-',6530],['广西',2025,'gx-2025-',1906]] as const)(
  '%s %i 只写投档情况或分数线的原表不推定投档轮次',(p,y,id,count)=>{
    const rows=records(p,y,'admission').filter(t=>t.sourceId.startsWith(id));
    expect(rows).toHaveLength(count);
    expect(rows.filter(t=>t.round!=null).length).toBe(0);
  });
