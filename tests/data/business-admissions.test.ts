import {describe,expect,it} from 'vitest';
import {verifySnapshot} from '../../scripts/test/business/admissions';
it('requires a newly sourced snapshot to carry its own independently reviewed baseline',()=>{
  expect(verifySnapshot('unknown-version','')).toMatch(/未核验/);
});
import {auditAdmissions, inspectShard} from '../../scripts/test/business/admissions';
import type {AdmissionRecord} from '../../src/modules/journey-match-v4/domain/admissions';

const testRow:AdmissionRecord={id:'synthetic-1',type:'plan',sourceId:'release-source',province:'湖南',year:2026,category:'物理类',schoolName:'测试学校',majorName:'测试专业'};
const shard={file:'province-43-plan-2026-01.json',type:'plan',year:2026,records:1};
const inspect=(rows:AdmissionRecord[])=>inspectShard('湖南',shard,rows,new Set(['release-source']),new Set());
describe('admission release acceptance',()=>{
  it('reports wrong province/year/type, lost rows, duplicate ids and unlisted sources',()=>{
    expect(inspect([testRow])).toEqual([]);
    expect(inspect([]).join(' ')).toContain('条数');
    const damaged={...testRow,year:2025,province:'湖北',type:'admission',sourceId:'nonexistent'};
    const errors=inspect([damaged,damaged]).join(' ');
    for(const evidence of ['湖北','2025','admission','nonexistent','synthetic-1 重复'])expect(errors).toContain(evidence);
  });
  it('replays published 2026 plans and distinguishes the PRD three-year gap from damaged files',()=>{
    const report=auditAdmissions();
    expect(report.issues).toEqual([]);
    expect(report.metrics.provinces).toHaveLength(31);
    expect(report.metrics.plans).toBeGreaterThanOrEqual(82102);
    expect(report.metrics.provinces.find(p=>p.province==='湖南')?.plans).toBeGreaterThanOrEqual(902);
    expect(report.metrics.provinces.reduce((sum,p)=>sum+p.plans,0)).toBe(report.metrics.plans);
    expect(report.metrics.provinces.reduce((sum,p)=>sum+p.bandReady,0)).toBe(report.metrics.bandReady);
    expect(report.gaps.some(g=>g.includes('三年'))).toBe(report.metrics.bandReady<report.metrics.plans);
  },30000);
});
