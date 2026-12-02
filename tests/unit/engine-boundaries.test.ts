import { describe, expect, test } from 'vitest';
import { assess, taskId, validateProfile } from '../../src/modules/learning/domain/engine';
import { CATALOG } from '../../src/modules/careers/domain/catalog';
import type { Evidence, Profile } from '../../src/contracts/growth';

const today='2026-12-02';
const base=():Profile=>({stage:'university',education:'unknown',major:'',term:'2026-秋',goals:[{careerId:'software-development',regionCodes:['430100']}],travel:'unknown',shifts:'unknown',evidence:[],taskStates:{},taskNotes:{}});
const evidence=(overrides:Partial<Evidence>={}):Evidence=>({requirementId:'dev-code',state:'has',title:'合成课程作品',note:'独立实现输入校验并设计正常与异常测试，记录实际结果与自己的贡献。',url:'',date:'2026-12-01',...overrides});

describe('independent QA: validation and rule boundaries',()=>{
  test.each(['stage','education','travel','shifts'] as const)('FR-003 rejects an array masquerading as %s enum',field=>{
    const p=base();const malformed={...p,[field]:[p[field]]};
    expect(()=>validateProfile(malformed,CATALOG,today)).toThrow();
  });
  test('FR-010 rejects an array masquerading as evidence state',()=>{
    const p=base();const malformed={...p,evidence:[{...evidence(),state:['has']}]};
    expect(()=>validateProfile(malformed,CATALOG,today)).toThrow();
  });
  test('FR-009 rejects an array masquerading as task state',()=>{
    const p=base(),key=taskId(p,'software-development','dev-code',CATALOG.version);
    expect(()=>validateProfile({...p,taskStates:{[key]:['done']}},CATALOG,today)).toThrow();
  });
  test('FR-003 enforces the PRD 100-character major boundary',()=>{
    const p=base();p.major='学'.repeat(100);expect(validateProfile(p,CATALOG,today).major).toHaveLength(100);
    p.major='学'.repeat(101);expect(()=>validateProfile(p,CATALOG,today)).toThrow();
  });
  test('FR-010 accepts a 100-code-point title without counting surrogate pairs twice',()=>{
    const p=base();p.evidence=[evidence({title:'🙂'.repeat(100)})];
    expect(validateProfile(p,CATALOG,today).evidence[0]?.title).toBe('🙂'.repeat(100));
    p.evidence=[evidence({title:'🙂'.repeat(101)})];expect(()=>validateProfile(p,CATALOG,today)).toThrow();
  });
  test('FR-007 ten emoji code points are not twenty characters of sufficient explanation',()=>{
    const p=base();p.evidence=[evidence({note:'🙂'.repeat(10)})];
    expect(assess(p,CATALOG,today).items.find(i=>i.requirementId==='dev-code')?.state).toBe('unknown');
  });
  test.each(['\u00a0','\u3000','\t\n'])('FR-010 rejects whitespace-only has evidence (%j)',space=>{
    const p=base();p.evidence=[evidence({title:space,note:space.repeat(30)})];
    expect(()=>validateProfile(p,CATALOG,today)).toThrow();
  });
  test.each(['2026-12-03','2026-02-30','2025-02-29'])('FR-010 rejects future or invalid occurrence date %s',date=>{
    const p=base();p.evidence=[evidence({date})];expect(()=>validateProfile(p,CATALOG,today)).toThrow();
  });
  test('FR-006 rejects a requirement key attached to the wrong career',()=>{
    const p=base();p.taskStates[`${CATALOG.version}|${p.term}|software-development|qa-design`]='done';
    expect(()=>validateProfile(p,CATALOG,today)).toThrow();
  });
  test('FR-009 retains prior-term task facts while generating the new term as todo',()=>{
    const p=base(),oldKey=taskId(p,'software-development','dev-code',CATALOG.version);p.taskStates[oldKey]='done';p.taskNotes[oldKey]='保留已完成事实';p.term='2027-春';
    const validated=validateProfile(p,CATALOG,today),a=assess(validated,CATALOG,today);
    expect(validated.taskStates[oldKey]).toBe('done');expect(validated.taskNotes[oldKey]).toBe('保留已完成事实');
    expect(a.tasks.every(t=>t.id.includes('|2027-春|')&&t.status==='todo')).toBe(true);
    expect(a.items.every(i=>i.state==='unknown')).toBe(true);
  });
  test('FR-008 caps tasks across all three goals and leaves complete diagnostics',()=>{
    const p=base();p.goals=[{careerId:'software-development',regionCodes:['430100']},{careerId:'software-testing',regionCodes:['420100']},{careerId:'electrical-automation',regionCodes:['360100']}];
    const a=assess(p,CATALOG,today);expect(a.tasks).toHaveLength(5);expect(a.items).toHaveLength(9);
    expect(new Set(a.tasks.map(t=>t.id)).size).toBe(5);expect(a.tasks.every(t=>t.kind==='clarify')).toBe(true);
  });
  test('FR-007 only template applicability can produce not_applicable, not a self-reported opt-out',()=>{
    const p=base();p.evidence=[evidence({state:'not_applicable'})];expect(assess(p,CATALOG,today).items[0]?.state).toBe('unknown');
    p.stage='high-school';expect(assess(p,CATALOG,today).items.find(i=>i.requirementId==='dev-project')?.state).toBe('not_applicable');
  });
});
