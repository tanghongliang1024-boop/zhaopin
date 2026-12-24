import {describe,expect,it} from 'vitest';
import {createPlanScreen, type PlanRow, type Reference} from '../../scripts/test/business/admissions-screening';

const school={name:'甲学院',code:'4100000001'};
const row:PlanRow={id:'p',schoolName:school.name,province:'湖南',year:2026,sourceId:'s',type:'plan',
  level:'major',category:'物理类',batch:'本科批',majorName:'法学',planCount:2};
const result:PlanRow={...row,id:'a',type:'admission'};
const reference:Reference={code:school.code,province:'湖南',year:2026,majorName:'法学',category:'物理类',
  batch:'本科批',planCount:2,url:'https://example.org/plan',locator:'表 1'};
function check(rows:PlanRow[],refs:Reference[]=[]){
  const provinces=['江西','湖南'];
  const audit=createPlanScreen([school],provinces,[2025,2026],refs);
  for(const p of provinces)audit.province(p,rows.filter(r=>r.province===p));
  return audit.finish();
}
describe('招生完整性初筛',()=>{
  it('外省、往年计划不能抵消组级线索，空白格保留待核',()=>{
    const s=check([{...row,province:'江西'},{...row,id:'p2',year:2025},
      {...result,level:'group',majorName:null,groupCode:'101'}]);
    expect(s.summary).toMatchObject({cells:4,withoutRecords:1,resultsWithoutPlan:1,partialSchools:1});
    expect(s.noPlanSchools).toEqual([]);
    expect(s.queue).toMatchObject([{...school,province:'湖南',year:2026,plans:0,admissions:1,
      unmatched:[{id:'a',level:'group',majorName:null,groupCode:'101'}]}]);
  });
  it('全国无计划院校与有其他计划的院校分别计数，专业组计划不当作专业计划',()=>{
    const s=check([result,{...row,level:'group',majorName:null}]);
    expect(s.noPlanSchools).toEqual([school]);
    expect(s.summary).toMatchObject({resultsWithoutPlan:1,partialSchools:0,nonMajorPlans:1});
    expect(s.queue[0]?.unmatched).toHaveLength(1);
  });
  it.each(['majorName','category','batch','groupCode','educationLevel','admissionType','majorCode','schoolCode'] as const)
  ('同格 %s 不一致不能用另一条计划顶替',key=>{
    const s=check([row,{...result,[key]:'另一口径'}]);
    expect(s.summary).toMatchObject({resultsWithoutPlan:0,partialCells:1});
    expect(s.queue[0]?.unmatched[0]?.id).toBe('a');
  });
  it('识别经核实的出版名，但不推断独立学院属于本部',()=>{
    const audit=createPlanScreen([{name:'深圳大学',code:'4144010590'}],['福建'],[2026],[]);
    audit.province('福建',[{...row,province:'福建',schoolName:'深圳大学(组1)',sourceId:'unknown'},
      {...result,province:'福建',schoolName:'深圳大学某独立学院'},
      {...row,id:'verified',province:'福建',schoolName:'深圳大学(组1)',sourceId:'pubfj-2026-0-document-004'}]);
    expect(audit.finish().summary.mappedPlans).toBe(1);
    expect(audit.finish().unlinked.map(r=>r.id)).toEqual(['p','a']);
  });
  it('无投档也核对官方样本，错误专业、人数、重复、组别不明均不可销项',()=>{
    for(const rows of [[],[{...row,majorName:'书法学'}],[{...row,planCount:1}],[row,{...row,id:'p2'}]]){
      expect(check(rows,[reference]).referenceGaps).toHaveLength(1);
    }
    expect(check([row],[{...reference,groupCode:'101'}]).referenceGaps).toHaveLength(1);
    const clean=check([row,result],[reference]);
    expect(clean.queue).toEqual([]);
    expect(clean.referenceGaps).toEqual([]);
    expect(clean.summary.status).toBe('待独立复核');
  });
  it('校方平台内部代号不能拿省填报代码代替',()=>{
    const ref={...reference,universityMajorCode:'C1'};
    expect(check([{...row,majorCode:'C1'}],[ref]).referenceGaps).toHaveLength(1);
    expect(check([{...row,universityMajorCode:'C1'}],[ref]).referenceGaps).toEqual([]);
  });
  it('范围外数据和未扫描省份不能生成干净报告',()=>{
    expect(()=>check([{...row,year:2024}])).toThrow(/范围/);
    expect(()=>createPlanScreen([school],['江西'],[2026],[]).finish()).toThrow(/江西/);
  });
});

it('初筛保留不同首字的原表曾用名、同首字冲突和全半角名称',()=>{
  const old={name:'山东医药大学',code:'4137010440'};
  const other={name:'山东医药大学（合成校区）',code:'4100009999'};
  const audit=createPlanScreen([old,other,school],['福建'],[2024],[]);
  const base={...row,province:'福建',year:2024};
  audit.province('福建',[
    {...base,schoolName:'滨州医学院',schoolCode:'2344',sourceId:'pubfj-2024-2-document-001'},
    {...base,id:'campus',schoolName:'山东医药大学(合成校区)'},
    {...base,id:'unknown',schoolName:'山东医药大学其他学校'},
  ]);
  const report=audit.finish();
  expect(report.observed.map(c=>[c.code,c.plans])).toEqual([[old.code,1],[other.code,1]]);
  expect(report.unlinked.map(r=>r.id)).toEqual(['unknown']);
});
