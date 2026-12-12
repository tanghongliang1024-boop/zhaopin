import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {auditTrace} from '../../scripts/test/business/trace';

it('rejects empty registers, missing V4 journeys and source requirements', () => {
  const issues = auditTrace('').issues.join(' ');
  for (const id of ['H01','U07','G05','O05','P04','K05','A08']) expect(issues).toContain(id);
});
it('blocks broken evidence paths and duplicate IDs', () => {
  const row = '| A08 | 两条旅程 | 已核验 | tests/no-proof.ts | 记录 |';
  const errors = auditTrace(row+'\n'+row).issues.join(' ');
  expect(errors).toContain('tests/no-proof.ts');
  expect(errors).toContain('重复');
});
it('tracks the original plan, milestones and all eight acceptance cases with concrete evidence', () => {
  const result = auditTrace(readFileSync('docs/testing/全链路业务验收审计.md','utf8'));
  expect(result.issues).toEqual([]);
  expect(result.metrics.count).toBe(49);
});
it('keeps partial A08 blocking until there is explicit acceptance evidence', () => {
  const partial = '| A08 | 两条旅程 | 部分 | tests/e2e/ui/journey-v4.cjs | 页面替身 |';
  expect(auditTrace(partial).blocking).toContain('A08');
  expect(auditTrace(partial.replace('部分','已核验')).issues.join(' ')).toContain('A08 升级');
});
