import {expect,it} from 'vitest';
import {careers,pilotSources} from '../../src/modules/career-atlas-v4';
import {auditStudy} from '../../scripts/test/business/study';

it('replays the published four-stage paths and the electrical pilot with the default study weights',()=>{
  const {issues,metrics}=auditStudy();
  expect(issues).toEqual([]);
  expect(metrics.careers).toBe(80);
  expect(metrics.completePaths).toBe(80);
  expect(metrics.tasks).toBeGreaterThanOrEqual(320);
  expect(metrics.scorableCareers).toContain('electrical-automation');
  expect(metrics.electricalPilotScore).toBe(96.25);
});

it('raises an issue for loss of the pilot city source and reports other missing scores as coverage gaps',()=>{
  const {issues,gaps,metrics}=auditStudy(careers,pilotSources.filter(s=>s.kind!=='city'));
  expect(issues.join(' ')).toContain('电气自动化');
  expect(metrics.electricalPilotScore).toBeNull();
  expect(metrics.scorableCareers).toEqual([]);
  expect(gaps.join(' ')).toContain('总分');
});

it('identifies incomplete stage deliverables and distinguishes generic descriptions from specific ones',()=>{
  const career=careers.find(c=>c.id==='software-development')!;
  const variants=careers.map(c=>c===career?{...c,tasks:c.tasks.map(t=>t.phase==='project'?{...t,deliverable:' '}:t)}:c);
  expect(auditStudy(variants).issues.join(' ')).toContain('software-development');
  const generic={...career,aiSupport:'可整理学习材料；本职业专项 AI 应用待核对。',onsite:'现场责任和授权按具体岗位核实。'};
  const before=auditStudy([generic]).metrics;
  const after=auditStudy([{...career,aiSupport:'自动检查边界用例',onsite:'负责现地部署验收'}]).metrics;
  expect([before.genericAi,before.genericOnsite]).toEqual([1,1]);
  expect([after.genericAi,after.genericOnsite]).toEqual([0,0]);
});
