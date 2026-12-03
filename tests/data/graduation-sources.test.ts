import {expect,it} from 'vitest';
import {jobs,queryJobs,coverageCells,assessRequirements} from '../../src/modules/graduation';
it('does not let degree, cohort and major stand in for computing skills or field-work requirements',()=>{
  const infra=jobs.find(job=>job.id==='deepexi-campus-c4')!;
  const facts={education:{value:'bachelor',source:'self' as const},cohort:{value:2027,source:'self' as const},
    major:{value:'计算机科学',source:'self' as const}};
  expect(infra.requirements.map(r=>r.quote).join(' ')).toMatch(/Shell/i);
  expect(assessRequirements(infra.requirements,facts).summary).toBe('需要核实');
  for(const id of ['zime-10411-1','zime-10411-2']){
    const requirements=jobs.find(job=>job.id===id)!.requirements;
    expect(requirements.find(r=>r.quote.includes('CAD'))?.priority).toBe('hard');
    expect(requirements.find(r=>r.quote.includes('PLC'))?.priority).toBe('preferred');
  }
});
const query={cohort:2027,at:'2026-12-03T04:00:00Z'};
it('preserves independent field experience and the office skills listed in the original requirements column',()=>{
  const historical=jobs.find(j=>j.id==='whca-202608-system')!;
  expect(historical.requirements.filter(r=>r.priority==='hard').map(r=>r.quote).join(' ')).toMatch(/消防.*独立/);
  expect(historical.requirements.find(r=>r.id==='systems')?.quote).not.toContain('或相关系统');
  const trainee=jobs.find(j=>j.id==='whjx-2026q2-49-accounting')!;
  expect(trainee.requirements.some(r=>r.priority==='hard'&&/Word.*Excel/i.test(r.quote))).toBe(true);
});
it('keeps previously saved applicant keys and never grants open status to a historical source candidate',()=>{
 const preserved=jobs.find(j=>j.company.includes('数字工程院') && j.title==='软件开发岗');
 expect(preserved?.legacyKeys).toContain(JSON.stringify(['湖南省水利水电勘测设计规划研究总院有限公司','数字工程院','软件开发岗','湖南省水电设计院2027年度校园招聘','岗位表序号22','湖南长沙，随项目地点而定','计算机科学与技术、软件工程、地理信息系统、水利工程（智慧水利方向）等相关专业','校园招聘']));
 expect(preserved?.regionCodes).toEqual([]);expect(queryJobs(query).items.find(i=>i.job===preserved)?.eligible).toBe(false);
 expect(jobs.filter(j=>j.legacyKeys?.length).length).toBeGreaterThan(200);
 expect(jobs.some(j=>j.title.includes('电池测试开发') && j.careerIds.includes('software-testing'))).toBe(false);
});
it('connects drawing practice to the stated drawing requirement, independent of certificate status',()=>{
 const job=jobs.find(j=>j.id==='zime-10411-1');
 expect(job?.requirements.find(r=>r.id==='electrical-drawing')?.conditions[0]).toMatchObject({key:'electrical-drawing',value:true});
});
it('requires explicit reopening after withdrawal, ignores innocuous later metadata revision',()=>{
 const original=jobs.find(j=>j.id==='zime-10411-1')!;
 const withdrawn={...original,version:'removed',versionAt:'2026-12-03T01:00:00Z',withdrawn:true};
 const metadata={...original,version:'revised',versionAt:'2026-12-03T02:00:00Z'};
 expect(queryJobs(query,[original,metadata,withdrawn]).items[0]?.status).toBe('withdrawn');
 expect(queryJobs(query,[original,{...metadata,reopened:true} as typeof original,withdrawn]).openCount).toBe(1);
 expect(coverageCells.length).toBe(1260);
});
