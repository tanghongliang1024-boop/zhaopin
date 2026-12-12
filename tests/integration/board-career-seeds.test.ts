import {randomUUID} from 'node:crypto';
import {afterAll,beforeAll,expect,it} from 'vitest';
import {verifiedBoardJobs} from '../../src/modules/career-atlas-v4/board-mapping';
import {atlasJobs} from '../../src/modules/career-atlas-v4';
import {jobWithSourceTerms,type Requirement} from '../../src/modules/graduation';
// @ts-expect-error The isolated PostgreSQL fixture is a JavaScript module.
import {startDatabase} from '../../scripts/test/local-db.mjs';

let db: Awaited<ReturnType<typeof startDatabase>>;
beforeAll(async()=>{
  db=await startDatabase(55873);
  await db.migrate();
});
afterAll(async()=>{ if(db) await db.stop(); });

it('逐行核对毕业端的全部招聘主库修订与服务端冻结条款',async()=>{
  const {rows}=await db.client.query("select job_id,batch,terms,published_at from job_private.postings where version='board-20261206'");
  expect(rows).toHaveLength(verifiedBoardJobs.length);
  const expected=new Map(verifiedBoardJobs.map(job=>[JSON.stringify([job.id,job.batch]),job]));
  for (const row of rows) {
    const job=expected.get(JSON.stringify([row.job_id,row.batch]));
    expect(row.terms).toEqual(job);
    const current=atlasJobs.find(j=>j.id===row.job_id&&j.batch===row.batch&&j.version==='board-20261206');
    const requirements:Requirement[]=structuredClone(row.terms.requirements.filter((r:Requirement)=>r.id!=='source-conditions'));
    if(row.job_id==='gp-217493866691953940')requirements[0]!.conditions.push({key:'cohort',operator:'equals',value:2027});
    if(row.job_id==='gp-218613458583683283')requirements[0]!.conditions.push({key:'fullTime',operator:'equals',value:true});
    expect(current).toEqual({...row.terms,requirements,reviewNote:'请核对用人单位原文的学历、专业、经验及其他适用条件。'});
    expect(row.published_at.toISOString()).toBe(new Date(job!.versionAt).toISOString());
  }
});

it('按已认证用户身份记录投递时冻结该设备技师岗位的最新原文条款',async()=>{
  const job=verifiedBoardJobs.find(j=>j.id==='gp-217493866691953940')!;
  await db.client.query('begin');
  try {
    await db.client.query('set local role authenticated');
    await db.client.query("select set_config('request.jwt.claims',$1,true)",[JSON.stringify({
      sub:'00000000-0000-4000-8000-000000000001',role:'authenticated',email:'graduate@example.test',is_anonymous:false
    })]);
    async function mutate(revision:number,command:Record<string,unknown>){
      const result=await db.client.query('select public.mutate_job_workspace_v3($1,$2,$3) as workspace',[randomUUID(),revision,command]);
      return result.rows[0].workspace;
    }
    const created=await mutate(0,{type:'application.add',jobId:job.id,batch:job.batch});
    const id=created.applications[0].id;
    const frozen=await mutate(created.revision,{type:'application.update',id,stage:'已投递',version:job.version,confirmCurrent:true});
    expect(frozen.applications[0].snapshot).toMatchObject({
      version:'board-20261206',applicationTermsRetained:true,terms:{id:job.id,careerIds:['welder'],regionCodes:['510600'],cohorts:[2027],education:'大专及以上'}
    });
    const raw=frozen.applications[0].snapshot.terms;
    const view=jobWithSourceTerms(raw);
    expect(view.requirements.map(r=>r.quote)).toEqual(['2027届大学专科及以上学历毕业生']);
    expect(view.requirements[0]!.conditions).toEqual([
      {key:'education',operator:'atLeast',value:'college'},
      {key:'cohort',operator:'equals',value:2027}
    ]);
    expect(raw.requirements[0].conditions).toEqual([{key:'education',operator:'atLeast',value:'college'}]);
    expect(view.reviewNote).toBe('请核对用人单位原文的学历、专业、经验及其他适用条件。');
    expect(raw).toEqual(job);
  } finally {
    await db.client.query('rollback');
  }
});
