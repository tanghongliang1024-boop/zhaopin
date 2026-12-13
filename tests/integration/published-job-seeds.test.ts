import { afterAll, beforeAll, expect, test } from 'vitest';
import { atlasJobs, pilotJobs } from '../../src/modules/career-atlas-v4';
import { verifiedBoardJobs } from '../../src/modules/career-atlas-v4/board-mapping';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import type { Job } from '../../src/modules/graduation/domain/types';
// @ts-expect-error The isolated PostgreSQL fixture is a JavaScript module.
import { startDatabase } from '../../scripts/test/local-db.mjs';

let db: Awaited<ReturnType<typeof startDatabase>>;
beforeAll(async () => {
  db = await startDatabase(55741);
  await db.migrate();
});
afterAll(async () => { if (db) await db.stop(); });

test('every published revision and review is present in the migrated private catalog', async () => {
  const directory = 'src/modules/graduation/data/';
  const postings: Job[] = [];
  for (const filename of ['jobs.json', 'legacy-jobs.json']) {
    postings.push(...JSON.parse(await readFile(directory + filename, 'utf8')));
  }
  const key = (id: string, batch: string, version: string) => JSON.stringify([id, batch, version]);
  // Match the complete database to the frozen postings, before aliases and review notes.
  postings.push(...pilotJobs, ...verifiedBoardJobs);
  const { rows } = await db.client.query('select job_id, batch, version, published_at, terms from job_private.postings');
  const byRevision = new Map(postings.map(job => [key(job.id, job.batch, job.version), job]));
  expect(rows).toHaveLength(postings.length);
  expect(byRevision.size).toBe(postings.length);
  expect(atlasJobs.map(j=>key(j.id,j.batch,j.version)).sort()).toEqual([...byRevision.keys()].sort());
  const published=new Map(atlasJobs.map(j=>[key(j.id,j.batch,j.version),j]));
  for (const row of rows) {
    const expected = byRevision.get(key(row.job_id, row.batch, row.version));
    expect(row.terms).toEqual(expected);
    // The board test checks all 175 revisions including both compound clauses.
    // Older records retain exact terms. Verify each permitted view-only change separately.
    if(row.version!=='board-20261206'){
      const view=structuredClone(expected!);
      if(row.job_id==='cs-yali-chinese-62024'&&row.batch==='2026年长沙市教育局所属事业单位公开招聘／高校毕业研究生'&&row.version==='2026-12-03.1')
        view.recruitmentTrack='public-recruitment';
      if(view.careerIds.includes('ai-forward-deployed-engineer'))view.careerIds.push('ai-application');
      if(view.requirements.some(r=>r.quote==='详见职位描述')){
        view.reviewNote='详见职位描述';
        view.requirements=view.requirements.filter(r=>r.quote!=='详见职位描述');
      }
      expect(published.get(key(row.job_id,row.batch,row.version))).toEqual(view);
    }
    expect(row.published_at.toISOString()).toBe(new Date(expected!.versionAt).toISOString());
  }
  const reviews = JSON.parse(await readFile(directory + 'classification-reviews.json', 'utf8')) as {
    id: string; batch: string; version: string; reviewedAt: string; sourceUrl: string; reason: string; confirmed: boolean
  }[];
  const ledger = await db.client.query('select job_id, batch, version, reviewed_at, source_url, review_note, incorrect from job_private.posting_reviews');
  expect(ledger.rows).toHaveLength(reviews.length);
  for (const review of reviews) {
    expect(ledger.rows).toContainEqual({
      job_id: review.id, batch: review.batch, version: review.version, reviewed_at: new Date(review.reviewedAt),
      source_url: review.sourceUrl, review_note: review.reason, incorrect: review.confirmed
    });
  }
});

test('a signed-in graduate can save FDE and pilot openings and freeze their original terms through the database RPC', async () => {
  const ids = ['ztccloud-2027-fde', '01ai-2027-fde', 'tencent-wuhan-fde','cmie-cs-automation-2027','cs-yali-chinese-62024'];
  const { rows } = await db.client.query('select job_id, batch from job_private.postings where job_id = any($1::text[])', [ids]);
  expect(rows.map((row: {job_id: string}) => row.job_id).sort()).toEqual([...ids].sort());
  await db.client.query('begin');
  try {
    await db.client.query('set local role authenticated');
    await db.client.query("select set_config('request.jwt.claims',$1,true)", [JSON.stringify({
      sub: '00000000-0000-4000-8000-000000000001', role: 'authenticated', email: 'graduate@example.test', is_anonymous: false
    })]);
    let revision = 0;
    for (const row of rows) {
      const result = await db.client.query('select public.mutate_job_workspace_v3($1,$2,$3) as workspace', [
        randomUUID(), revision, {type: 'application.add', jobId: row.job_id, batch: row.batch}
      ]);
      const workspace = result.rows[0].workspace;
      expect(workspace.applications).toContainEqual(expect.objectContaining({jobId: row.job_id, batch: row.batch}));
      const application = workspace.applications.find((app:{jobId:string}) => app.jobId === row.job_id);
      const expected = pilotJobs.find(job => job.id===row.job_id);
      const frozen = await db.client.query('select public.mutate_job_workspace_v3($1,$2,$3) as workspace', [
        randomUUID(), workspace.revision, {type:'application.update',id:application.id,stage:'已投递',confirmCurrent:true,
          version:expected?.version??'2026-12-03.fde.1'}
      ]);
      const saved = frozen.rows[0].workspace.applications.find((app:{jobId:string})=>app.jobId===row.job_id);
      if(expected) expect(saved.snapshot.terms).toEqual(expected);
      else expect(saved.snapshot.terms.careerIds).toEqual(['ai-forward-deployed-engineer']);
      revision = frozen.rows[0].workspace.revision;
    }
  } finally {
    await db.client.query('rollback');
  }
});
