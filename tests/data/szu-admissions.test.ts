import {readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';
import {inspectSzuSources} from '../../scripts/test/business/szu-sources';
import {makeAdmissionOptions, type AdmissionRecord, type AdmissionSource} from '../../src/modules/journey-match-v4/domain/admissions';

interface Row extends AdmissionRecord {
  planCount?: number;
  admittedCount?: number;
  sourceLocator?: string;
  groupPlanCount?: number;
  filedCount?: number;
  resultKind?: string;
}
interface FileEntry {file:string; type:string; year:number}
const read=(name:string)=>JSON.parse(readFileSync('dist/admissions-db/'+name,'utf8'));
const manifest:{sources:AdmissionSource[];provinces:{province:string;files:FileEntry[]}[]}=read('manifest.json');
function records(province:string, year:number, type:string):Row[]{
  const files=manifest.provinces.find(p=>p.province===province)!.files;
  return files.filter(f=>f.type===type && f.year===year).flatMap(f=>read(f.file).records as Row[])
    .filter(r=>r.schoolName==='深圳大学');
}

// Counts, codes and examples are transcribed from SZU's tables independently of the published shards.
describe('深圳大学分省计划与分专业录取',()=>{
  it('广东 2026 培养模式备注止于西班牙语 128，不能串到英语 129',()=>{
    const plans=records('广东',2026,'plan');
    const codesWith=(note:string)=>plans.filter(r=>r.text?.includes(note)).map(r=>Number(r.majorCode)).sort((a,b)=>a-b);
    expect(codesWith('培养模式详见学校网站')).toEqual([104,115,116,128,203,218,219,230,231,237,238,252]);
    expect(codesWith('仅招英语语种')).toEqual([129,130,131,132,275,307]);
    expect(plans.find(r=>r.majorCode==='129')).toMatchObject({majorName:'英语（国别与区域）',text:'仅招英语语种考生'});
  });
  it('广东 2026 集成电路学院历史排位说明合并覆盖 227 和 228 两个专业',()=>{
    const plans=records('广东',2026,'plan');
    const shared=plans.filter(r=>r.text?.includes('首年按专业招生，往年录取排位为大类录取排位'));
    expect(shared.map(r=>[r.majorCode,r.majorName])).toEqual([['227','电子科学与技术'],['228','微电子科学与工程']]);
  });
  it('广东 2026 专业代码、类别、选科依据与缺省列独立核对，保留大小类区别',()=>{
    const plans=records('广东',2026,'plan');
    const byCode=(code:string)=>plans.find(r=>r.majorCode===code);
    expect(byCode('101')?.subjectRequirements).toBeUndefined();
    expect(byCode('245')).toMatchObject({majorName:'计算机类',planCount:214,groupCode:'231',subjectRequirements:'物理+化学'});
    expect(byCode('253')).toMatchObject({majorName:'人工智能',planCount:94,groupCode:'234',subjectRequirements:'物理+化学'});
    expect(byCode('358')).toMatchObject({majorName:'教育技术学（智能教育）',planCount:16,admissionType:'地方专项',groupCode:'252'});
    expect(byCode('361')).toMatchObject({majorName:'心理学',planCount:14,admissionType:'地方专项',subjectRequirements:'物理+生物'});
    expect(byCode('157')).toMatchObject({majorName:'音乐表演（器乐演奏）',groupCode:'277',planCount:4});
    expect(byCode('157')?.text).toContain('古筝');
    expect(byCode('192')).toMatchObject({category:'体育类',groupCode:'292',planCount:34});
    const options=makeAdmissionOptions({province:'广东',school:'深圳大学',year:2026,subjectGroup:'物理类',
      majorQuery:'人工智能',studentRank:12345,subjects:['物理','生物']},plans,manifest.sources);
    expect(options).toHaveLength(2);
    expect(options.every(o=>o.qualification==='ineligible')).toBe(true);
  });
  it('独立分表校验能捕获整省删除、错省、同总人数但专业替换或错链',()=>{
    const rows=[
      ...records('湖南',2026,'plan'),
      ...[2024,2025,2026].flatMap(y=>records('广东',y,'plan')),
      ...[2024,2025,2026].flatMap(y=>records('广东',y,'admission')),
    ];
    const inspect=(values:Row[],sources=manifest.sources)=>inspectSzuSources(values,sources).join(' ');
    expect(inspect(rows.filter(r=>r.province!=='湖南'))).toContain('湖南 2026');
    expect(inspect(rows.map(r=>r.majorCode==='253' && r.year===2026?{...r, province:'湖南'}:r))).toContain('广东 2026');
    expect(inspect(rows.map(r=>r.majorCode==='253' && r.year===2026?{...r, majorName:'人工智能教育'}:r))).toContain('人工智能');
    expect(inspect(rows,manifest.sources.map(s=>s.url.endsWith('/gdjh.pdf')?{...s,url:'https://example.org/'}:s))).toContain('广东 2026');
    expect(inspect(rows)).toBe('');
    const filing=rows.find(r=>r.id==='gd-2025-u-p-r1547')!;
    expect(filing).toMatchObject({schoolCode:'10590',groupCode:'221',level:'group',resultKind:'filing',
      groupPlanCount:160,filedCount:160,minScore:608,minRank:20755});
    const bad=(changes:Partial<Row>)=>inspect(rows.map(r=>r===filing?{...r,...changes}:r));
    for(const change of [{filedCount:161},{groupPlanCount:159},{resultKind:'admission'},{sourceId:'gd-2024-u-p'},
      {level:'major'},{groupCode:'222'},{schoolCode:'99999'},{planCount:160},{admittedCount:160},
      {majorName:'人工智能'},{sourceLocator:''},{minScore:607},{minRank:20754}])
      expect(bad(change)).toContain('广东 2025 专业组投档');
    expect(inspect(rows.filter(r=>r!==filing))).toContain('广东 2025 专业组投档');
    expect(inspect([...rows,{...filing,id:'duplicate'}])).toContain('广东 2025 专业组投档');
    expect(inspect([...rows,{...filing,id:'unexpected',sourceId:'unknown'}])).toContain('广东 2025');
    expect(inspect(rows,manifest.sources.map(s=>s.id===filing.sourceId?{...s,url:'https://example.org/'}:s))).toContain('广东 2025 专业组投档');
    expect(inspect(rows.filter(r=>r.id!=='gd-2024-u-h-r648'))).toContain('广东 2024 专业组投档');
    expect(inspect(rows.filter(r=>!(r.year===2025&&r.type==='admission'&&r.majorName==='人工智能')))).toContain('人工智能');
  });
  it('湖南 2026 招生计划 70 人，历史、物理和艺术分列，专业组投档不变',()=>{
    const plans=records('湖南',2026,'plan');
    expect(plans).toHaveLength(37);
    for(const [category,total] of [['历史类',14],['物理类',44],['艺术类',12]] as const){
      expect(plans.filter(r=>r.category===category).reduce((sum,r)=>sum+r.planCount!,0)).toBe(total);
    }
    expect(plans).toEqual(expect.arrayContaining([
      expect.objectContaining({majorName:'法学',planCount:2,category:'历史类'}),
      expect.objectContaining({majorName:'人工智能（IEEE荣誉班）',planCount:1,subjectRequirements:'物理+化学'}),
      expect.objectContaining({majorName:'舞蹈编导',planCount:5,category:'艺术类'}),
    ]));
    expect(plans.every(r=>r.level==='major' && !r.minRank && !r.minScore)).toBe(true);
    // 校方仅列物理中外组，湖南首投 5149 行与分专业辅助表的两项相符。
    expect(plans.filter(r=>r.groupCode)).toEqual([
      expect.objectContaining({majorName:'金融科技（中外合作办学）',planCount:2,category:'物理类',groupCode:'209',
        groupLineId:'hn-2026-undergraduate-first-r5149',groupSource:expect.stringContaining('第26行（含表头）')}),
      expect.objectContaining({majorName:'电子商务（中外合作办学）',planCount:2,category:'物理类',groupCode:'209',
        groupLineId:'hn-2026-undergraduate-first-r5149',groupSource:expect.stringContaining('第27行（含表头）')}),
    ]);
    expect(plans.filter(r=>!r.groupCode)).toHaveLength(35);
    const results=records('湖南',2026,'admission');
    expect(results.map(r=>r.groupCode).sort()).toEqual(['105','108','110','111','209']);
    expect(results.every(r=>!r.majorName)).toBe(true);
    const options=makeAdmissionOptions({province:'湖南',school:'深圳大学',year:2026,subjectGroup:'物理类',
      majorQuery:'人工智能',studentRank:null,subjects:['物理','化学']},[...plans,...results,...records('广东',2026,'plan')],manifest.sources);
    expect(options).toMatchObject([{majorName:'人工智能（IEEE荣誉班）',history:[],qualification:'eligible',sourceUrl:'https://zs.szu.edu.cn/info/1022/6412.htm'}]);
  });
  it.each([
    [2024,137,5214,129,5,'法学'],[2025,147,5288,116,8,'工商管理类'],[2026,165,5249,92,7,'工商管理类（数智管理）'],
  ] as const)('广东 %i 普通、体艺、地方专项分开，核对人数与代码', (year,size,total,news,local,localMajor)=>{
    const plans=records('广东',year,'plan');
    expect(plans).toHaveLength(size);
    expect(new Set(plans.map(r=>r.majorCode)).size).toBe(size);
    expect(plans.reduce((sum,r)=>sum+r.planCount!,0)).toBe(total);
    expect(plans.find(r=>r.majorCode==='101')).toMatchObject({groupCode:'201',majorName:'新闻传播学类',planCount:news});
    expect(plans.find(r=>r.majorCode==='301')).toMatchObject({groupCode:'211',majorName:localMajor,planCount:local,admissionType:'地方专项'});
    expect(plans.every(r=>r.sourceLocator && r.groupCode && r.level==='major' && !r.minScore)).toBe(true);
  });
  it.each([[2025,111,68,625,11801],[2026,145,96,623,14189]] as const)('广东 %i 录取表按年份取列，不能将当年组号转给往年', (year,size,admittedCount,minScore,minRank)=>{
    const all=records('广东',year,'admission');
    const results=all.filter(r=>r.level==='major');
    expect(all).toHaveLength(size+(year===2025?28:0));
    expect(all.filter(r=>r.level==='group')).toHaveLength(year===2025?28:0);
    expect(results).toHaveLength(size);
    const ai=results.find(r=>r.majorName==='人工智能');
    expect(ai).toMatchObject({category:'物理类',admittedCount,minScore,minRank});
    expect(ai?.groupCode).toBe(year===2026?'234':undefined);
    expect(results.every(r=>r.sourceLocator && r.level==='major' && !r.planCount)).toBe(true);
  });
});
