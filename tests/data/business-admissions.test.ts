import {describe,expect,it} from 'vitest';
import {verifySnapshot} from '../../scripts/test/business/admissions';
it('requires a newly sourced snapshot to carry its own independently reviewed baseline',()=>{
  expect(verifySnapshot('unknown-version','')).toMatch(/未核验/);
  expect(verifySnapshot('20261223-android-415','5c9bba2d8681c2b9b5426f12f4b3f8978eeac4788397b886a6e03273039acfec')).toMatch(/已改变/);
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
    expect(report).toHaveProperty('screening.summary.cells',2952*31*3);
    const screen=report.screening!;
    expect(screen.references).toHaveLength(5);
    expect(screen.summary.mappedPlans+screen.summary.unlinkedPlans+screen.summary.nonMajorPlans).toBe(report.metrics.rowsByType.plan);
    expect(screen.summary.mappedAdmissions+screen.summary.unlinkedAdmissions).toBe(report.metrics.rowsByType.admission);
    if(report.metrics.version!=='20261213-official-9'){
      expect(screen.summary.referenceGaps).toBe(0);
      if(report.metrics.version==='20261223-android-415'){
        // 4.1.14 had 409141 plans and 127665 results. The 454 new Zhuhai rows
        // are searchable from BNU, but are a separate intake for reconciliation.
        expect(report.metrics.rowsByType).toMatchObject({plan:409141+1950,admission:127665+6117,rank:12006});
        expect(screen.summary).toMatchObject({
          mappedPlans:402978+1950-454,unlinkedPlans:6163+454,
          mappedAdmissions:115438+6117+8380,unlinkedAdmissions:12227-8380,nonMajorPlans:0
        });
        expect(screen.unlinked.filter(r=>r.sourceId==='national-nx2025'&&r.schoolCode==='6513').map(r=>r.groupCode).sort())
          .toEqual(['0A1','502','5A3']);
        expect(screen.unlinked.filter(r=>r.sourceId.startsWith('bnu-zhuhai-2026-'))).toHaveLength(436);
        expect(screen.observed.find(c=>c.code==='4141010475'&&c.province==='河北'&&c.year===2026))
          .toMatchObject({plans:46,admissions:48});
        expect(screen.observed.find(c=>c.code==='4141010475'&&c.province==='江西'&&c.year===2026)?.plans).toBe(22);
      }else if(['20261214-official-14','20261214-official-15','20261214-official-16','20261214-official-17'].includes(report.metrics.version)){
        const added=report.metrics.version==='20261214-official-17'?3446+1286+1133:
          report.metrics.version==='20261214-official-16'?3446+1286:
          report.metrics.version==='20261214-official-15'?3446:0;
        expect(screen.summary).toMatchObject({mappedPlans:397113+added,unlinkedPlans:6163,mappedAdmissions:115438,unlinkedAdmissions:12227});
        // The three recovered campus rows must remain individually discoverable without a parent link.
        expect(screen.unlinked.filter(r=>r.sourceId==='national-nx2025'&&r.schoolCode==='6513').map(r=>r.groupCode).sort())
          .toEqual(['0A1','502','5A3']);
      }else{
        expect(screen.summary.unlinkedPlans).toBe(report.metrics.version==='20261214-official-10'?4758:4758+1151+(report.metrics.version==='20261214-official-11'?0:86)+(report.metrics.version==='20261214-official-13'?168:0));
        expect(screen.summary.unlinkedAdmissions).toBe(12224);
      }
      expect(screen.summary.resultsWithoutPlan).toBeLessThan(11723);
      expect(screen.summary.blocked).toBe(true);
      if(!['20261214-official-10','20261214-official-11','20261214-official-12'].includes(report.metrics.version)){
        for(const [code,plans] of [['4114014954',13],['4114014955',15]] as const){
          expect(screen.noPlanSchools.some(s=>s.code===code)).toBe(false);
          const cell=screen.observed.find(c=>c.code===code&&c.year===2026&&c.province==='山西');
          expect(cell?.plans).toBe(plans);
        }
      }
      // Group results cannot certify the individual programs or the full set of channels.
      for(const [name,province,year,count] of [
        ['宜春学院','江西',2025,68],['宜春学院','湖南',2026,53],
        ['萍乡学院','江西',2025,48],['萍乡学院','湖南',2026,20]
      ] as const){
        const gap=screen.queue.find(c=>c.name===name&&c.province===province&&c.year===year);
        expect(gap?.plans).toBe(count);
        expect(gap?.unmatched.length).toBeGreaterThan(0);
      }
    }
    // Cross-checked independently on the December snapshot. Do not pin omissions on later releases.
    if(report.metrics.version==='20261213-official-9'){
      expect(screen.summary).toMatchObject({status:'待补录核查',mappedPlans:343984,unlinkedPlans:4758,
        mappedAdmissions:115438,unlinkedAdmissions:12224,resultsWithoutPlan:11723,partialSchools:1856});
      expect(screen.noPlanSchools).toHaveLength(692);
      expect(screen.referenceGaps).toHaveLength(5);
      for(const [name,jiangxi,hunan] of [['萍乡学院',6,5],['宜春学院',10,11]] as const){
        expect(screen.queue).toEqual(expect.arrayContaining([
          expect.objectContaining({name,province:'江西',year:2025,plans:0,admissions:jiangxi}),
          expect.objectContaining({name,province:'湖南',year:2026,plans:0,admissions:hunan})
        ]));
      }
      const xtu=screen.queue.find(c=>c.name==='湘潭大学'&&c.province==='河北'&&c.year===2026);
      expect(xtu?.plans).toBe(3);
      expect(xtu?.unmatched).toHaveLength(77);
    }
    expect(report.metrics.provinces).toHaveLength(31);
    expect(report.metrics.plans).toBeGreaterThanOrEqual(82102);
    expect(report.metrics.provinces.find(p=>p.province==='湖南')?.plans).toBeGreaterThanOrEqual(902);
    expect(report.metrics.provinces.reduce((sum,p)=>sum+p.plans,0)).toBe(report.metrics.plans);
    expect(report.metrics.provinces.reduce((sum,p)=>sum+p.bandReady,0)).toBe(report.metrics.bandReady);
    expect(report.gaps.some(g=>g.includes('三年'))).toBe(report.metrics.bandReady<report.metrics.plans);
  },120000); // All plan and result headings are now evaluated against the entire school directory.
});
