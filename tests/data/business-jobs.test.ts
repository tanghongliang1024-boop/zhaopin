import {afterEach,describe,expect,it,vi} from 'vitest';
import fs from 'node:fs';
import {atlasJobs} from '../../src/modules/career-atlas-v4';
import {auditJobs} from '../../scripts/test/business/jobs';

const at='2026-12-12T19:00:00+08:00';
afterEach(()=>vi.restoreAllMocks());
describe('public recruiting coverage audit',()=>{
  it('reports the complete directory and distinguishes visible samples from graduate openings',()=>{
    const report=auditJobs(at);
    expect(report.issues).toEqual([]);
    const m=report.metrics!;
    expect(m.byCareer).toHaveLength(80);
    expect(m.byCareer.find(c=>c.id==='ai-application')?.graduateEligible).toBeGreaterThanOrEqual(1);
    expect(m.graduateVisible).toBeGreaterThan(m.graduateEligible);
    expect(m.boardClassifiedListed).toBe(m.listedByClassification.reviewed+m.listedByClassification.historical);
    expect(m.byCareer.find(c=>c.id==='embedded-software')?.graduateVisible).toBeGreaterThan(0);
    expect(m.boardListed).toBe(m.boardOpen+m.boardRolling+m.boardUnknown);
  });
  it('rejects a missing time zone without publishing misleading zero counts',()=>{
    const r=auditJobs('2026-12-12T19:00:00');
    expect(r.issues.join(' ')).toContain('时点');
    expect(r.metrics).toBeNull();
  });
  it('flags a synthetic invalid occupation, region and source in a published version',()=>{
    const row={...atlasJobs[0]!,id:'synthetic-invalid-job',careerIds:['invalid-career'],regionCodes:['invalid-city'],sourceUrl:''};
    atlasJobs.push(row);
    try{
      const report=auditJobs(at);
      expect(report.issues.join(' ')).toContain('未知毕业职业 invalid-career');
      expect(report.issues.join(' ')).toContain('未知工作地区 invalid-city');
      expect(report.issues.join(' ')).toContain('职位来源无效');
    }finally{atlasJobs.pop();}
  });
  it('reports an unreadable released board asset as a hard failure',()=>{
    const actual=fs.readFileSync;
    vi.spyOn(fs,'readFileSync').mockImplementation((...args:Parameters<typeof actual>)=>{
      if(String(args[0]).endsWith('workbook.js'))throw Error('fixture unavailable');
      return actual(...args);
    });
    const r=auditJobs(at);
    expect(r.issues.join(' ')).toContain('fixture unavailable');
    expect(r.metrics).toBeNull();
  });
});
