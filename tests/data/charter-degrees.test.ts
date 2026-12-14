import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {expect,it} from 'vitest';
import {majorCodeLookup} from '../../src/modules/admissions/domain/major-query';
import type {PlanRow} from '../../scripts/test/business/admissions-screening';

const read=(file:string)=>JSON.parse(readFileSync('dist/admissions-db/'+file,'utf8'));
const m=read('manifest.json');
const env={window:{} as {GaojiuAdmissionsData:{majors:{name:string,level:string,code:string}[],schools:{name:string,level:string}[]}}};
runInNewContext(readFileSync('dist/admissions-data.js','utf8'),env);
const {majors,schools}=env.window.GaojiuAdmissionsData;
const lookup=majorCodeLookup(majors,schools);
function withoutDegree(r:PlanRow){
  const copy={...r};
  delete copy.educationLevel;
  return copy;
}
const plan:(PlanRow & {educationLevelSource?:string})[]=[];
for(const p of m.provinces)for(const f of p.files)if(f.type==='plan'){
  for(const r of read(f.file).records)if(r.sourceId.startsWith('invschool-'))plan.push(r);
}

it.each([
 ['鄂州职业大学','药学','520301'],
 ['鄂州职业大学','计算机应用技术','510201'],
 ['四川职业技术学院','数控技术','460103']
] as const)('按当年招生章程区分 %s 湖南生源 %s 的层次',(schoolName,majorName,code)=>{
  const rows=plan.filter(r=>r.schoolName===schoolName&&r.majorName===majorName&&r.year===2026&&r.province==='湖南');
  expect(rows.length).toBeGreaterThan(0);
  for(const r of rows){
    expect(r.educationLevel).toBe('专科');
    expect(lookup(r)).toBe(code);
    expect(lookup(withoutDegree(r))).not.toBe(code);
  }
});
it('逐条核验 19 校层次证明，存量专业不串到另一层次，招生大类仍不等同单个专业',()=>{
  type Proof={year:number;schoolName:string;educationLevel:string;sha256:string;url:string;locator:string};
  const ids=new Set(plan.filter(r=>r.educationLevelSource==='charter').map(r=>r.sourceId));
  const ref=new Map<string,Proof>(m.sources.filter((s:{levelEvidence?:Proof;id:string})=>s.levelEvidence&&ids.has(s.id)).map((s:{id:string;levelEvidence:Proof})=>[s.id,s.levelEvidence]));
  expect(ref.size).toBe(72);
  const audited=plan.filter(r=>ref.has(r.sourceId)&&r.educationLevelSource==='charter');
  expect(audited).toHaveLength(2122);
  expect(new Set(audited.map(r=>r.schoolName)).size).toBe(19);
  expect(new Set([...ref.values()].map(r=>r.sha256)).size).toBe(25);
  expect(audited.filter(r=>r.educationLevel==='专科')).toHaveLength(1074);
  expect(audited.filter(r=>r.educationLevel==='本科')).toHaveLength(1048);
  let newLinks=0;
  for(const r of audited){
    const proof=ref.get(r.sourceId)!;
    expect(proof.year).toBe(r.year);
    expect(proof.schoolName).toBe(r.schoolName);
    expect(proof.educationLevel).toBe(r.educationLevel);
    expect(proof.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(proof.url).toMatch(/^https?:\/\//);
    expect(proof.locator).toBeTruthy();
    const prior=lookup(withoutDegree(r));
    if(prior)expect(lookup(r)).toBe(prior);
    else if(lookup(r))newLinks++;
  }
  expect(newLinks).toBe(1234);
  const grouped=audited.filter(r=>r.schoolName==='河南大学'&&!lookup(r));
  expect(grouped).toHaveLength(23);
});

it('第二批按 14 份章程恢复五校专业查询，预科、混合层次和统招试验班不套用',()=>{
  const selected=plan.filter(r=>r.educationLevelSource==='portal-charter');
  const scopes=new Map(m.sources.map((s:{id:string;levelEvidence?:{sha256:string}})=>[s.id,s.levelEvidence?.sha256]));
  expect(new Set(selected.map(r=>scopes.get(r.sourceId))).size).toBe(14);
  expect(selected).toHaveLength(415);
  for(const [schoolName,n,level] of [['台州科技职业学院',191,'专科'],['内蒙古化工职业学院',163,'专科'],['北京外国语大学',54,'本科'],['北京印刷学院',5,'本科'],['黑龙江东方学院',2,'本科']] as const){
    const rows=selected.filter(r=>r.schoolName===schoolName);
    expect(rows).toHaveLength(n);
    for(const r of rows){
      expect(r.educationLevel).toBe(level);
      expect(scopes.get(r.sourceId)).toMatch(/^[0-9a-f]{64}$/);
      expect(r.batch??'').not.toContain('预科');
      expect(lookup(withoutDegree(r))).toBeFalsy();
      expect(lookup(r)).toBeTruthy();
    }
  }
});

it('曲靖师范学院单独考试原件专业代码单列，酒店管理与普通本科不得串查',()=>{
 const a=plan.filter(r=>r.year===2026&&r.province==='云南'&&r.schoolName==='曲靖师范学院');
 for(const [code,name,seats] of [['340102','酒店管理',59],['240302','智能建造工程',51]] as const){
  const group=a.filter(r=>r.majorCode===code);
  expect(group).toMatchObject([{majorName:name,planCount:seats,category:'单独考试',educationLevel:'职业本科'}]);
  expect(lookup(group[0]!)).toBe(code);
 }
 const normal=a.filter(r=>r.majorCode==='120902');
 expect(normal).toHaveLength(2);
 expect(a.filter(r=>lookup(r)==='120902')).toEqual(normal);
});

it.each([
 ['天津滨海汽车工程职业学院',2025,'49b5d503347c8f',310,'专科','汽车检测与维修技术','500211'],
 ['重庆资源与环境保护职业学院',2026,'2145072f594911',396,'专科','大数据与会计','530302'],
 ['哈尔滨幼儿师范高等专科学校',2025,'0651bc949ad85e',126,'专科','学前教育','570102K'],
 ['河北工艺美术职业学院',2026,'b7e6c249399bbe',77,'专科','视觉传达设计','550102'],
 ['山东旅游职业学院',2025,'b1a2be22b810e2',72,'专科','酒店管理与数字化运营','540106'],
 ['保定电力职业技术学院',2026,'da93441f179d65',2,'专科','供用电技术','430108'],
 ['安康学院',2024,'85736c650d6176',247,'本科','思想政治教育','030503']
] as const)('%s %i 以当年章程补证招生层次，仅覆盖有依据的渠道',(name,year,hash,n,level,major,code)=>{
 const a=plan.filter(r=>r.schoolName===name&&r.year===year&&r.educationLevelSource==='attachment-charter');
 expect(a).toHaveLength(n);
 const sources=new Set(a.map(r=>r.sourceId));
 expect(sources.size).toBe(1);
 const proof=m.sources.find((r:{id:string})=>sources.has(r.id))?.levelEvidence;
 expect(proof).toMatchObject({schoolName:name,year,educationLevel:level,type:'章程'});
 expect(proof.sha256.startsWith(hash)).toBe(true);
 expect(proof.url).toMatch(/^https?:\/\//);
 expect(proof.locator).toBeTruthy();
 expect(proof.levelQuote).toBeTruthy();
 expect(a.every(r=>r.educationLevel===level&&(!r.admissionType||['秋季','夏季高考'].includes(r.admissionType)))).toBe(true);
 const sample=a.find(r=>r.majorName===major);
 expect(sample).toBeDefined();
 expect(lookup(sample!)).toBe(code);
 if(name==='山东旅游职业学院'){
   const bridge=a.find(r=>r.universityMajorCode==='S1');
   expect(bridge?.text).toContain('3+2专本贯通，衔接山东女子学院');
   expect(lookup(bridge!)).toBe('540101');
 }
});

it('河北单招、天津高中与安康三校生限定适用范围，专门依据不外推',()=>{
 const t=plan.filter(r=>r.sourceId==='invschool-c8bd8e8063b3d683');
 const a=plan.filter(r=>r.sourceId==='invschool-ab47e0f7b2131273'&&r.admissionType==='三校生');
 expect(a).toHaveLength(3);
 expect(a.map(r=>[r.majorName,r.planCount,r.educationLevel])).toEqual([['学前教育',50,'本科'],['旅游管理',50,'本科'],['电子商务',80,'本科']]);
 const high=t.filter(r=>r.province==='天津'&&r.admissionType==='春季'&&r.category==='高中');
 const single=t.filter(r=>r.province==='河北'&&r.admissionType==='单招');
 expect(high).toHaveLength(8);
 expect(single).toHaveLength(32);
 for(const [group,hash] of [[a,'8e126b612aa175c'],[high,'d4eed3e6235ef0b'],[single,'cbfff91a58907de']] as const){
  const ref=m.sources.find((s:{id:string})=>s.id===group[0]!.sourceId).channelEvidence.find((p:{sha256:string})=>p.sha256.startsWith(hash));
  expect(ref.url).toMatch(/^https:\/\//);
  expect(ref.locator).toBeTruthy();
  for(const r of group){
   expect(r.educationLevelSource).toBe('scope-'+ref.sha256.slice(0,16));
   expect(r.educationLevel).toBe(r.admissionType==='三校生'?'本科':'专科');
  }
 }
 const disputed=t.filter(r=>r.admissionType==='春季'&&['工程类','管理类'].includes(r.category??''));
 expect(disputed).toHaveLength(50);
 expect(disputed.every(r=>!r.educationLevel&&!r.educationLevelSource)).toBe(true);
});
