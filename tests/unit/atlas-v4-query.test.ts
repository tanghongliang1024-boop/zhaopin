import {describe,expect,it} from 'vitest';
import {assessRequirements} from '../../src/modules/graduation';
import {queryAtlasJobs,coverageCells,exploreMajor,resolveFormerMajor,educationCoverage,findSkills,resolveCareer} from '../../src/modules/career-atlas-v4';
const now='2026-12-03T12:00:00+08:00';
describe('atlas dated evidence and school levels',()=>{
  it('discovers the later FDE release as a named application direction and keeps job identities and deadlines',()=>{
    const fde='ai-forward-deployed-engineer';
    const direction=resolveCareer('ai-application')?.directions.find(d=>d.id===fde);
    expect(direction).toMatchObject({name:'AI 前线部署工程师（FDE）',href:'./graduate.html?career='+fde});
    expect(findSkills('FDE').map(c=>c.id)).toContain('ai-application');
    const lookup=(id:string)=>queryAtlasJobs({careerId:id,cohort:2027,at:now}).items.map(i=>i.job.id);
    for(const id of ['ztccloud-2027-fde','01ai-2027-fde','tencent-wuhan-fde']){
      expect(lookup(fde)).toContain(id);
      expect(lookup('ai-application')).toContain(id);
      expect(lookup('').filter(x=>x===id)).toHaveLength(1);
    }
  });
  it('limits the current Changsha engineering job to the sourced cohort, location and date',()=>{
    const count=(region:string,at:string,cohort:number)=>queryAtlasJobs({careerId:'electrical-automation',regionCode:region,cohort,at,openOnly:true}).items.filter(r=>r.job.id==='cmie-cs-automation-2027');
    expect(count('430100',now,2027)).toHaveLength(1);
    expect(count('430100',now,2030)).toEqual([]);
    expect(count('430200',now,2027)).toEqual([]);
    expect(count('430100','2027-07-02T00:00:00+08:00',2027)).toEqual([]);
  });
  it('keeps a dated historical public recruitment job and its own qualifications distinct from a corporate job',()=>{
    const hist=queryAtlasJobs({careerId:'school-teacher',regionCode:'430100',cohort:2026,at:now});
    expect(hist.openCount).toBe(0);
    const teacher=hist.items.find(i=>i.job.id==='cs-yali-chinese-62024');
    expect(teacher?.status).toBe('closed');
    expect(teacher?.job.certificate).toContain('高级中学');
    expect(assessRequirements(teacher!.job.requirements,{'teacher-certificate':{value:'小学',source:'self'}}).items.find(i=>i.requirement.id==='teacher-certificate')?.label).toBe('明确缺口');
    const item=queryAtlasJobs({careerId:'electrical-automation',regionCode:'430100',cohort:2027,at:now}).items.find(i=>i.job.id==='cmie-cs-automation-2027');
    expect(item?.job.certificate).toBe('未列明');
    const cell=coverageCells.find(c=>c.careerId==='electrical-automation'&&c.regionCode==='430100');
    expect(cell?.lastSuccessfulReview).toBe('2026-12-03');
    expect(cell?.sourceUrls).toContain(item!.job.sourceUrl);
  });
  it('keeps the audit denominator and aliases within the right education version and level',()=>{
    for(const [level,total] of [['bachelor',883],['college',811],['vocational-bachelor',339]] as const){
      const c=educationCoverage(level);
      expect(new Set([...c.direct,...c.related,...c.pending]).size).toBe(total);
      expect(c.direct.length+c.related.length+c.pending.length).toBe(total);
    }
    expect(resolveFormerMajor('bachelor','083201TK').map(m=>m.current.code)).toEqual(['140001TK']);
    expect(exploreMajor('bachelor','083201TK').state).toBe('pending');
    expect(resolveFormerMajor('college','083201TK')).toEqual([]);
  });
});
