import {describe,expect,it} from 'vitest';
import {verifySnapshot} from '../../scripts/test/business/admissions';
it('requires a newly sourced snapshot to carry its own independently reviewed baseline',()=>{
  expect(verifySnapshot('unknown-version','')).toMatch(/未核验/);
  expect(verifySnapshot('20261223-android-415','976475c51f229d30fee9b2d5d18fa720ad4f571af6c2a570394b5a94f469b9b7')).toMatch(/未核验/);
  expect(verifySnapshot('20261227-hn-425','78a5adee42e858ce713f0a15693c59548afa3485f7b3488ead1dbe7ce3a16394')).toMatch(/未核验/);
  expect(verifySnapshot('20261229-hb-430','616582b53328571633d87c8e326b2eaef08bb2c8fbd7796b0497d83d5c5ee7c9')).toMatch(/未核验/);
  expect(verifySnapshot('20261229-xeg-430','c824b4056be40ccb3e9511c907355686181a5459c1563cf08befc5c811c171c8')).toMatch(/未核验/);
  expect(verifySnapshot('20270102-hb-hn-183','73cf7511ddd4635de03e7a09966b37b5c6b3f712ebce4a1a0a8bec4ab5ae6af5')).toMatch(/未核验/);
  expect(verifySnapshot('20270102-hnjxhb-307','287672e884564ef52a2eebb9441570b638380a9210894fb8f73445386142905b')).toMatch(/未核验/);
  expect(verifySnapshot('20270102-hnjxhb-scores1101','287672e884564ef52a2eebb9441570b638380a9210894fb8f73445386142905b')).toMatch(/已改变/);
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
      const scores=report.metrics.version==='20270102-hnjxhb-scores1101';
      const official=scores||report.metrics.version==='20270102-hnjxhb-307';
      const history=official||report.metrics.version==='20270102-hb-hn-183';
      const regional=history||report.metrics.version==='20261229-xeg-430';
      const hubeiRank=regional||report.metrics.version==='20261229-hb-430';
      const six=hubeiRank||report.metrics.version==='20261227-hn-425';
      if(six||report.metrics.version==='20261223-android-415'){
        // 4.1.14 had 409141 plans and 127665 results. The 454 new Zhuhai rows
        // are searchable from BNU, but are a separate intake for reconciliation.
        // Original school plans, JMU results, 32 primary tables, four Hubei image tables.
        const supplement=official?68+46+28+151+14:0;
        const plans=six?25008+72+172+supplement:0, results=six?37+125933+6529:0;
        const unresolved=six?6799:0;
        // The 12 Zhuhai plans and their 12 scores retain separate campus identity.
        const campus=history?12:0;
        const linked=(history?62+68+29:0)+(scores?137+168+124+158+236+278:0);
        expect(report.metrics.rowsByType).toMatchObject({plan:409141+1950+plans+campus,admission:127665+6117+results+linked+campus,rank:six?12006+3387+(hubeiRank?553+526:0)+(regional?1064+1311+1146+1137:0):12006});
        expect(screen.summary).toMatchObject({
          mappedPlans:402978+1950-454+plans,unlinkedPlans:6163+454+campus,
          mappedAdmissions:115438+6117+8380+results-unresolved+linked,unlinkedAdmissions:12227-8380+unresolved+campus,nonMajorPlans:0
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
      if(six){
        // Compare the old gaps at constant scope. New official filings uncover additional gaps.
        const missing=screen.queue.filter(c=>!c.plans);
        const fresh=missing.filter(c=>c.unmatched.every(r=>/^(?:hn|hb|jx|gd|gx|gz)-202[45]-[uv](?:-[hp])?$/.test(r.sourceId)));
        // LZU previously had both major results and filings. Six more cells only had filings.
        // An added row removes an empty cell but does not certify complete coverage.
        const mixed=history?2:0, added=official?1:0, newScores=scores?1:0;
        expect(fresh).toHaveLength(16952-mixed-6*added-9*newScores);
        for(const [p,n24,n25] of [['湖南',1628-added-2*newScores,1660-mixed-2*newScores],['湖北',1442-2*added-2*newScores,1499-added-newScores],['江西',1736-2*added-2*newScores,0],
          ['广东',1405,1473],['广西',1671,732],['贵州',1866,1840]] as const){
          expect(fresh.filter(c=>c.province===p&&c.year===2024)).toHaveLength(n24);
          expect(fresh.filter(c=>c.province===p&&c.year===2025)).toHaveLength(n25);
        }
        expect(missing.length-fresh.length).toBe(11246-315-246-1-5+mixed-added+9*newScores);
        expect(screen.summary.resultsWithoutPlan).toBe(11246-315-246-1-5+16952-7*added);
      }else expect(screen.summary.resultsWithoutPlan).toBeLessThan(11723);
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
