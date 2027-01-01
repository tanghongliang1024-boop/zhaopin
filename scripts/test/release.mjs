import {spawn} from 'node:child_process';
import {appendFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const full=process.argv.includes('--full');
const steps=[
  ['--import','tsx','scripts/test/business-acceptance.ts',...(full?['--full']:[])],
  ['node_modules/typescript/bin/tsc','--noEmit'],
  ['scripts/test/architecture.mjs'],
  ['scripts/build/choices.mjs','--check'],
  ['scripts/data/job-workspace-seed.mjs','--check','--version','2026-12-03.fde.1','supabase/migrations/20261203154540_job_postings_fde.sql'],
  ['scripts/data/board-job-seed.mjs','--check'],
  ['node_modules/vitest/vitest.mjs','run','tests/unit','tests/data','tests/characterization','tests/integration','tests/contract'],
  ['scripts/build/growth.mjs'],
  ['scripts/build/school-profile.mjs','dist'],
  ['--import','tsx','scripts/build/major-query.mjs'],
  ['scripts/build/job-snapshot-client.mjs'],
  ['scripts/build/graduation.mjs'],
  ['scripts/build/journey.mjs'],
  ['scripts/test/journey-workerd-smoke.mjs'],
  ['scripts/test/public-artifact.mjs'],
  ['scripts/build/public-mirror.mjs','--check'],
  ['node_modules/@playwright/test/cli.js','test'],
  ['node_modules/@playwright/test/cli.js','test','--config','tests/e2e/v2-ui.config.ts'],
  ['node_modules/@playwright/test/cli.js','test','--config','playwright.auth.config.ts'],
  ['tests/exam-grade.cjs'],
  ['tests/score-rank.cjs'],
  ['tests/simulation-index.cjs'],
  ['tests/rank-entry.cjs'],
  ['--test','tests/admissions-session.test.mjs'],
  ['--test','tests/recommend.test.mjs'],
  ['tests/score-metrics.cjs'],
  ['--test','tests/eol-686.test.mjs','tests/eol-155.test.mjs','tests/eol-230.test.mjs',
    'tests/physics-217.test.mjs','tests/physics-20.test.mjs','tests/portal-56.test.mjs'],
  ['tests/eol-browser.cjs'],
  ['tests/simulation-filters.cjs'],
  ['tests/simulation-viewport.cjs'],
  ['tests/exam-changes.cjs'],
  ['tests/admissions-conflict.cjs'],
  ['tests/recommend.cjs'],
  ['tests/major-dialog.cjs'],
  ['tests/major-dialog-regressions.cjs'],
  ['--test','tests/admissions-diagnostics.test.cjs'],
  ['tests/major-reading.cjs'],
  ['tests/major-late-order.cjs'],
  ['tests/dialog-space.cjs'],
  ['tests/result-press.cjs'],
  ['tests/result-press.cjs','--departures'],
  ['tests/result-pages.cjs'],
  ...(full?[['tests/result-pages.cjs','--deep']]:[]),
  ['tests/voluntary.cjs'],
  ['tests/voluntary-actions.cjs'],
  ['tests/voluntary-integrity.cjs'],
  ['tests/e2e/ui/instant-home.cjs'],
  ['tests/e2e/ui/school-profile.cjs'],
  ['tests/e2e/ui/major-schools.cjs'],
  ['tests/e2e/ui/growth-evidence.cjs'],
  ['tests/e2e/ui/graduate.cjs'],
  ['tests/e2e/ui/journey-v4.cjs'],
  ['tests/e2e/ui/comparison-v4.cjs'],
  ['tests/e2e/ui/journey-v4-catalog.cjs'],
];
// These tests serve the checked-in site in isolation. All other tests share the
// application runner's build, PostgreSQL, Auth, PostgREST and D1 setup.
const interactive = new Set([
  'tests/simulation-filters.cjs', 'tests/major-reading.cjs', 'tests/major-late-order.cjs',
  'tests/dialog-space.cjs', 'tests/result-press.cjs', 'tests/result-pages.cjs',
]);
const groups = {
  application: steps.filter(args => !interactive.has(args[0])),
  interactions: steps.filter(args => interactive.has(args[0])),
};
const part = process.env.RELEASE_PART || 'all';
assert.ok(['all','application','interactions','verify'].includes(part), 'Unknown release part');
assert.ok(groups.application.length && groups.interactions.length);
assert.equal(new Set(steps.map(args => JSON.stringify(args))).size, steps.length);
const {GITHUB_SHA: sha, GITHUB_RUN_ID: run} = process.env;
if (part !== 'all') {
  assert.match(sha || '', /^[a-f0-9]{40}$/);
  assert.match(run || '', /^[1-9]\d*$/);
}
// Match both jobs to this commit, run, mode and exact ordered commands. Job
// success is checked separately by the workflow, including artifact uploads.
const receipt = key => createHash('sha256')
  .update(JSON.stringify({sha, run, full, part:key, commands:groups[key]})).digest('hex');
if (part === 'verify') {
  assert.equal(process.env.APPLICATION_RECEIPT, receipt('application'), 'Application receipt mismatch');
  assert.equal(process.env.INTERACTIONS_RECEIPT, receipt('interactions'), 'Interactions receipt mismatch');
}
const selected = part === 'all' ? steps : part === 'verify' ? [] : groups[part];
for(const args of selected){console.log('\nRelease check: '+args.join(' '));const code=await new Promise(resolve=>{const mirrorUI=['tests/e2e/ui/instant-home.cjs','tests/e2e/ui/school-profile.cjs','tests/e2e/ui/major-schools.cjs'].includes(args[0]);const p=spawn(process.execPath,args,{stdio:'inherit',windowsHide:true,env:mirrorUI?{...process.env,SITE_ROOT:'dist',...(process.platform==='win32'?{BROWSER_CHANNEL:'chrome'}:{})}:process.env});p.once('exit',resolve);p.once('error',()=>resolve(1));});if(code!==0){process.exitCode=1;break;}}
if (!process.exitCode && (part === 'application' || part === 'interactions')) {
  appendFileSync(process.env.GITHUB_OUTPUT, 'receipt=' + receipt(part) + '\n', 'utf8');
  console.log('Verified release part', part, sha, run, selected.length, receipt(part));
} else if(!process.exitCode)console.log(full?'V4 functional release checks passed. Admissions data completeness requires separate evidence.':'Pilot regression checks passed. V4 functional release checks require npm run check:release:full. No publication performed.');
