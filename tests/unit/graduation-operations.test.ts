import {it,expect} from 'vitest';
import {publicOperations,queryJobs,jobs} from '../../src/modules/graduation';
const query={cohort:2027,at:'2026-12-03T04:00:00Z'};
it('accounts for every priority cell once and returns actual public deduped counts and review denominator',()=>{
 const s=publicOperations(query);
 expect(s.plannedCells).toBe(1260);expect(s.completeCells+s.partialCells+s.unavailableCells+s.unreviewedCells).toBe(1260);
 expect(s.byCareer).toHaveLength(30);expect(s.byRegion).toHaveLength(42);expect(s.byCareer.every(c=>c.planned===42)).toBe(true);
 expect(s.openJobs).toBe(4);expect(s.closedJobs).toBeGreaterThan(0);expect(s.unknownWorkplaceJobs).toBeGreaterThan(0);
 expect(s.corrections).toMatchObject({month:'2026-12',reviewed:1,confirmed:1,rate:1});
 expect(publicOperations({...query,month:'2026-11'}).corrections).toMatchObject({reviewed:0,rate:null});
 expect(publicOperations({...query,careerId:'software-testing',regionCode:'430100'}).corrections.rate).toBeNull();
 expect(publicOperations({...query,regionCode:'110000'}).plannedCells).toBe(0);
});
it('returns the employer-published 2027 software opening for Wuhan, including the separately stated CET requirement',()=>{
 const list=queryJobs({...query,careerId:'software-development',regionCode:'420100',openOnly:true});
 expect(list.openCount).toBe(1);
 expect(list.items[0]?.job.requirements.some(r=>r.id==='cet')).toBe(true);
});
it('a documented open-now statement supports an open-ended call only through its source-local observation day',()=>{
 const base=jobs.find(j=>j.id==='deepexi-campus-c4')!;
 const row={...base,openEvidenceAt:'2026-12-03T03:00:00Z',timingEvidence:'招聘方于当日明确确认仍在报名'};
 expect(queryJobs(query,[row]).openCount).toBe(1);
 expect(queryJobs({...query,at:'2026-12-03T16:00:00Z'},[row]).openCount).toBe(0);
});
