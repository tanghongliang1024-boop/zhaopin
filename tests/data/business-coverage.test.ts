import {expect, it} from 'vitest';
import {auditCoverage} from '../../scripts/test/business/coverage';
import registry from '../../src/modules/admissions/adapters/school-designations.json';
import {careers, coverageCells} from '../../src/modules/career-atlas-v4';

it('detects swapped labels within one province with identical totals', () => {
  const changed = structuredClone(registry);
  const entries = Object.values(changed.provincial);
  const a = entries.find(x => x.labels.includes('北京市属重点大学'))!;
  const b = entries.find(x => x.labels.includes('北京市重点高等院校'))!;
  [a.labels,b.labels] = [b.labels,a.labels];
  expect(auditCoverage(changed).issues.join(' ')).toContain('首都医科大学');
});

it('rejects lost institutional sources even when labels stay the same', () => {
  const changed = structuredClone(registry);
  const entry = Object.values(changed.provincial).find(x=>x.labels.some(l=>l.includes('广东省高水平大学')))!;
  entry.sourceIds.splice(0);
  expect(auditCoverage(changed).issues.join(' ')).toContain('依据');
});

it('rejects an 80th role outside the PRD and duplicate cells with unchanged counts', () => {
  const roles = careers.map((c,i)=>i === 79 ? {...c,name:'无依据新增'} : c);
  const cells = coverageCells.map((c,i)=>i === 1 ? coverageCells[0]! : c);
  const errors = auditCoverage(registry, roles, cells).issues.join(' ');
  expect(errors).toContain('文物修复师');
  expect(errors).toContain('430200');
});

it('reconciles all source-backed labels, national lists, approved roles and region pairs', () => {
  const result = auditCoverage();
  expect(result.issues).toEqual([]);
  // Issue 89: 319 + 68 first entries, 345 + 205 new claims + 3 additional Shandong projects. Four replacements are count-neutral.
  expect(result.metrics).toMatchObject({schools:2952, labelled:387, claims:553, unconfirmed:2565, roles:80, regions:42, cells:3360});
});
