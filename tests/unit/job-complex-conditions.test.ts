import { describe, expect, test } from 'vitest';
import { compareJobs } from '../../src/modules/careers/domain/jobs';
import { CATALOG } from '../../src/modules/careers/domain/catalog';
import { assess } from '../../src/modules/learning/domain/engine';
import type { Profile, PublicJob } from '../../src/contracts/growth';

const p=():Profile=>({stage:'graduate',education:'bachelor',major:'软件工程',term:'2026-秋',goals:[{careerId:'software-development',regionCodes:['430100']}],travel:'yes',shifts:'yes',evidence:[],taskStates:{},taskNotes:{}});
const job=(patch:Partial<PublicJob>={}):PublicJob=>({id:'independent-complex-fixture',title:'软件开发',company:'合成测试单位',location:'长沙',education:'本科及以上',major:'软件工程',requirements:'',deadline:'',sourceUrl:'https://example.test/job',publishedAt:'2026-12-01',careerIds:['software-development'],...patch});
const result=(profile:Profile,posting:PublicJob)=>compareJobs(profile,[posting],CATALOG.regions,new Date('2026-12-02T00:00:00Z'))[0]!;

describe('FR-007/012 explicit V1 boundary: unstructured compound job rules stay unknown',()=>{
  test.each(['本科或硕士','本科且具有三年经验，或硕士'])('keeps education alternatives %s unknown and preserves the original',education=>{
    const r=result(p(),job({education}));expect(r.checks.find(c=>c.label==='学历')?.state).toBe('unknown');expect(r.job.education).toBe(education);
  });
  test.each(['计算机类且统计学相关专业','软件工程且数学与应用数学','软件工程或数学与应用数学'])('does not convert unparsed major expression %s into a mismatch or match',major=>{
    const r=result(p(),job({major}));expect(r.checks.find(c=>c.label==='专业')?.state).toBe('unknown');expect(r.job.major).toBe(major);
  });
  test('keeps A-or-B certificate conditions for manual verification and does not invent mandatory learning certificates',()=>{
    const requirements='须具有A证书或B证书；例外条件详见原公告。',r=result(p(),job({requirements}));
    expect(r.job.requirements).toBe(requirements);expect(r.checks.find(c=>c.label==='其他招聘条件')?.state).toBe('unknown');
    expect(r.checks.some(c=>/A证书|B证书/.test(c.label))).toBe(false);
    const learning=assess(p(),CATALOG,'2026-12-02T00:00:00Z');expect(learning.tasks.some(t=>/A证书|B证书|必备证书/.test(t.title))).toBe(false);
  });
  test('a preferred city cannot make a hard education gap or an unresolved requirement met',()=>{
    const person=p();person.education='college';const posting=job({requirements:'A证书或B证书'});
    const preferred=result(person,posting);person.goals[0]!.regionCodes=['420100'];const outside=result(person,posting);
    expect(preferred.regionState).toBe('certain');expect(outside.regionState).toBe('outside');
    expect(preferred.checks).toEqual(outside.checks);expect(preferred.checks.find(c=>c.label==='学历')?.state).toBe('gap');
    expect(preferred.checks.find(c=>c.label==='其他招聘条件')?.state).toBe('unknown');
  });
});
