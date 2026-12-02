import {describe,it,expect} from 'vitest';
import type {GrowthProfileV2,EvidenceItemV2} from '../../src/contracts/growth-v2';
import {GROWTH_CATALOG_V2,GROWTH_CATALOG_RELEASES_V2} from '../../src/modules/careers/domain/catalog-v2';
import {assessV2,validateProfileV2,validateEvidenceV2,catalogChangesV2} from '../../src/modules/learning/domain/engine-v2';
const now='2026-12-02T08:00:00Z';
export function profile():GrowthProfileV2{return {stage:'university',education:'bachelor',major:'软件工程',goals:[{careerId:'software-development',regionCodes:['430100']}],travel:'unknown',shifts:'unknown',phase:'foundation',admissionDate:'2025-09-01',expectedGraduationDate:'2029-06-30',claims:{}};}
function evidence(id='e1'):EvidenceItemV2{return {id,kind:'project',title:'合成待办程序',description:'实现待办记录与查询',contribution:'实现新增接口',verification:'用正常和空标题输入检验结果',url:'',occurredOn:'2026-11-01',links:[{careerId:'software-development',requirementId:'dev-code'}],origin:'student',verified:false,createdAt:now,updatedAt:now};}
function evidenceInput(){const {id:_id,origin:_origin,verified:_verified,createdAt:_created,updatedAt:_updated,...input}=evidence();return input;}
describe('FR-04 多成果与保守诊断',()=>{
  it('长说明没有个人贡献或验证方法仍是未知',()=>{
    const p=profile();p.claims['dev-code']='has';const e=evidence();e.description='字'.repeat(500);e.contribution='';e.verification='';
    expect(assessV2(p,[e],GROWTH_CATALOG_V2,now).items[0]?.state).toBe('unknown');
  });
  it('有结构化自报材料仅满足材料项，永不认证',()=>{
    const p=profile();p.claims['dev-code']='has';
    const item=assessV2(p,[evidence()],GROWTH_CATALOG_V2,now).items[0]!;
    expect(item.state).toBe('met');expect(item.verified).toBe(false);expect(item.explanation).toContain('材料');expect(item.evidenceIds).toEqual(['e1']);
  });
  it('同一能力可关联多成果，不覆盖；一条完整材料足够表明材料已提供',()=>{
    const p=profile();p.claims['dev-code']='has';const incomplete=evidence('e2');incomplete.verification='';
    const item=assessV2(p,[incomplete,evidence()],GROWTH_CATALOG_V2,now).items[0]!;
    expect(item.state).toBe('met');expect(item.evidenceIds).toEqual(['e1','e2']);
  });
  it('缺少自报与已有材料矛盾，保留缺口并提示核对',()=>{
    const p=profile();p.claims['dev-code']='lacks';const item=assessV2(p,[evidence()],GROWTH_CATALOG_V2,now).items[0]!;
    expect(item.state).toBe('gap');expect(item.conflict).toBe(true);
  });
  it('材料不能替代本人能力自报，unknown不默认为满足',()=>{
    expect(assessV2(profile(),[evidence()],GROWTH_CATALOG_V2,now).items[0]?.state).toBe('unknown');
  });
  it('高中工程实践由目录控制，不允许自报不适用绕过其它要求',()=>{
    const p=profile();p.stage='high-school';p.claims['dev-code']='not_applicable';
    const items=assessV2(p,[],GROWTH_CATALOG_V2,now).items;
    expect(items.find(x=>x.requirementId==='dev-code')?.state).toBe('unknown');
    expect(items.find(x=>x.requirementId==='dev-project')?.state).toBe('not_applicable');
  });
  it('成果关联按职业与要求共同匹配，不能串用另一职业的同名ID',()=>{
    const e=evidence();e.links=[{careerId:'software-testing',requirementId:'dev-code'}];const p=profile();p.claims['dev-code']='has';
    expect(assessV2(p,[e],GROWTH_CATALOG_V2,now).items[0]?.state).toBe('unknown');
    expect(()=>validateEvidenceV2({...evidenceInput(),links:e.links},GROWTH_CATALOG_V2,now.slice(0,10))).toThrow();
  });
  it('完整成果可保存，返回独立值防外部修改',()=>{
    const input=evidenceInput();const validated=validateEvidenceV2(input,GROWTH_CATALOG_V2,'2026-12-02');
    expect(validated).toEqual(input);expect(validated).not.toBe(input);validated.title='修改';expect(input.title).toBe('合成待办程序');
  });
  it.each([{url:'javascript:alert(1)'},{url:'https://a:secret@example.test'},{url:'https://exam\nple.test'},{url:'https:example.test'},{url:'https://example.test\\x'},{occurredOn:'2026-12-03'},{occurredOn:'2026-02-30'},{occurredOn:'0000-01-01'},{links:[]},{title:'　'}])('成果字段边界明确拒绝 %j',overrides=>{
    expect(()=>validateEvidenceV2({...evidenceInput(),...overrides},GROWTH_CATALOG_V2,'2026-12-02')).toThrow();
  });
  it('关联重复、伪造认证、数组枚举不能通过类型验证',()=>{
    const input=evidenceInput();expect(()=>validateEvidenceV2({...input,links:[...input.links,...input.links]},GROWTH_CATALOG_V2,'2026-12-02')).toThrow();
    expect(()=>validateEvidenceV2({...input,verified:true},GROWTH_CATALOG_V2,'2026-12-02')).toThrow();
    expect(()=>validateEvidenceV2({...input,kind:['project']},GROWTH_CATALOG_V2,'2026-12-02')).toThrow();
  });
});
describe('FR-05 实际学制与四阶段',()=>{
  it.each([['2025-09-01','2028-06-30'],['2025-09-01','2029-06-30'],['2025-09-01','2030-06-30'],['','']])('接受实际起止 %s %s，不自动重置阶段',(admissionDate,expectedGraduationDate)=>{
    const p={...profile(),admissionDate,expectedGraduationDate,phase:'project' as const};
    expect(validateProfileV2(p,GROWTH_CATALOG_V2,now.slice(0,10))).toEqual(p);
  });
  it.each([['2025-02-30','2029-06-30'],['2025-09-01','2025-09-01'],['2029-09-01','2028-06-30']])('拒绝非法日期或倒置学制 %s %s',(admissionDate,expectedGraduationDate)=>{
    expect(()=>validateProfileV2({...profile(),admissionDate,expectedGraduationDate},GROWTH_CATALOG_V2,now.slice(0,10))).toThrow();
  });
  it('旧日期不使阶段自动毕业；建议只属于所选阶段且最多5项',()=>{
    const p=profile();p.phase='internship';p.expectedGraduationDate='2026-06-30';p.goals.push({careerId:'software-testing',regionCodes:['420100']},{careerId:'electrical-automation',regionCodes:['360100']});
    const a=assessV2(p,[],GROWTH_CATALOG_V2,now);
    expect(a.suggestions).toHaveLength(5);expect(a.suggestions.every(t=>t.phase==='internship')).toBe(true);expect(p.stage).toBe('university');
  });
  it('拒绝未知字段、能力键和重复目标',()=>{
    expect(()=>validateProfileV2({...profile(),verified:true},GROWTH_CATALOG_V2,'2026-12-02')).toThrow();
    expect(()=>validateProfileV2({...profile(),claims:{'fake':'has'}},GROWTH_CATALOG_V2,'2026-12-02')).toThrow();
    const p=profile();p.goals.push(p.goals[0]!);expect(()=>validateProfileV2(p,GROWTH_CATALOG_V2,'2026-12-02')).toThrow();
  });
  it('JSON数组不能冒充阶段和自报枚举',()=>{
    expect(()=>validateProfileV2({...profile(),phase:['project']},GROWTH_CATALOG_V2,'2026-12-02')).toThrow();
    expect(()=>validateProfileV2({...profile(),claims:{'dev-code':['has']}},GROWTH_CATALOG_V2,'2026-12-02')).toThrow();
  });
});
describe('FR-06 模板差异',()=>{
  it('已有9项项目任务说明变化，不增加或移除任务身份',()=>{
    const changes=catalogChangesV2(GROWTH_CATALOG_RELEASES_V2[0]!,GROWTH_CATALOG_V2);
    expect(changes.added).toHaveLength(0);expect(changes.removed).toHaveLength(0);expect(changes.changed).toHaveLength(9);
  });
  it('同版无差异；不修改输入和已确认任务',()=>{
    expect(catalogChangesV2(GROWTH_CATALOG_V2,GROWTH_CATALOG_V2)).toEqual({added:[],removed:[],changed:[]});
  });
});
