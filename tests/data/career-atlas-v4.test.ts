import {describe, expect, it} from 'vitest';
import {
  careers, cities, coverageCells, directionCoverage,exploreMajor, majors, pilotSources, resolveCareer
} from '../../src/modules/career-atlas-v4';
import {careers as oldCareers, coverageCells as oldCoverage} from '../../src/modules/graduation';

describe('V4 published career atlas', () => {
  it('preserves all 30 identities and the two fixed V4 lists without inflating synonyms or directions', () => {
    expect(careers).toHaveLength(80);
    expect(new Set(careers.map(x=>x.id)).size).toBe(80);
    expect(careers.filter(x=>x.batch==='planned')).toHaveLength(21);
    expect(careers.filter(x=>x.batch==='added')).toHaveLength(29);
    // The separate FDE release landed after the thirty-entry V4 baseline was approved.
    const baseline=oldCareers.filter(c=>c.id!=='ai-forward-deployed-engineer');
    expect(baseline).toHaveLength(30);
    for (const old of baseline) expect(resolveCareer(old.id)?.name).toBe(old.name);
    expect(resolveCareer('采购工程师')?.id).toBe('procurement');
    expect(resolveCareer('采购专员')?.id).toBe('procurement');
    expect(resolveCareer('中小学教师')?.directions.map(d=>d.id)).toEqual(['junior-chinese','primary-chinese']);
    expect(resolveCareer('机器人')).toBeUndefined();
  });
  it('publishes an entry requirement, evidence and four actionable stages for every career', () => {
    expect(careers.filter(c => c.requirement.trim() && c.evidence.trim() && c.sourceUrl.startsWith('https://') &&
      ['foundation','project','internship','job'].every(phase=>c.tasks.some(t=>t.phase===phase&&t.action&&t.deliverable)))).toHaveLength(80);
    expect(resolveCareer('school-teacher')?.qualification).toContain('教师资格');
    expect(resolveCareer('electrical-automation')?.onsite).toContain('现场');
    expect(resolveCareer('school-teacher')?.tasks[1]?.deliverable).toMatch(/教案|试讲/);
  });
  it('distinguishes education levels and audited paths even for the same words or old codes', () => {
    expect(majors.filter(m=>m.level==='bachelor')).toHaveLength(883);
    expect(majors.filter(m=>m.level==='college').map(m=>m.code)).toContain('460306');
    expect(majors.filter(m=>m.level==='vocational-bachelor').map(m=>m.name)).toContain('电气工程及自动化');
    expect(majors.filter(m=>m.level==='bachelor').map(m=>m.code)).toContain('140012TK');
    expect(exploreMajor('college','460306').matches.map(m=>m.careerId)).toContain('electrical-automation');
    expect(exploreMajor('bachelor','460306')).toEqual({state:'pending',matches:[]});
    expect(exploreMajor('bachelor','050101').matches.map(m=>m.careerId)).toContain('school-teacher');
  });
  it('carries forward dated review states and never declares a newly listed occupation locally open', () => {
    expect(cities).toHaveLength(42);
    expect(coverageCells).toHaveLength(3360);
    for (const prior of oldCoverage){
      const carried=prior.careerId==='ai-forward-deployed-engineer'?directionCoverage.find(c=>c.regionCode===prior.regionCode):
        coverageCells.find(c=>c.careerId===prior.careerId&&c.regionCode===prior.regionCode)?.previousReview;
      expect(carried).toEqual(prior);
    }
    const unknown=coverageCells.find(c=>c.careerId==='school-teacher'&&c.regionCode==='429021');
    expect(unknown?.state).toBe('unreviewed');
    expect(pilotSources.some(s=>s.careerId==='school-teacher'&&s.kind==='public-recruitment'&&s.regionCode==='430100'&&s.status==='historical')).toBe(true);
    expect(pilotSources.some(s=>s.careerId==='electrical-automation'&&s.kind==='enterprise'&&s.regionCode==='430100')).toBe(true);
  });
});
