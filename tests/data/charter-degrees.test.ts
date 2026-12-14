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
