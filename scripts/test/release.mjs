import {spawn} from 'node:child_process';
const full=process.argv.includes('--full');
const steps=[
  ['--import','tsx','scripts/test/business-acceptance.ts',...(full?['--full']:[])],
  ['node_modules/typescript/bin/tsc','--noEmit'],
  ['scripts/test/architecture.mjs'],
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
  ['tests/recommend.cjs'],
  ['tests/major-dialog.cjs'],
  ['tests/e2e/ui/instant-home.cjs'],
  ['tests/e2e/ui/school-profile.cjs'],
  ['tests/e2e/ui/major-schools.cjs'],
  ['tests/e2e/ui/growth-evidence.cjs'],
  ['tests/e2e/ui/graduate.cjs'],
  ['tests/e2e/ui/journey-v4.cjs'],
  ['tests/e2e/ui/comparison-v4.cjs'],
  ['tests/e2e/ui/journey-v4-catalog.cjs'],
];
for(const args of steps){console.log('\nRelease check: '+args.join(' '));const code=await new Promise(resolve=>{const mirrorUI=['tests/e2e/ui/instant-home.cjs','tests/e2e/ui/school-profile.cjs','tests/e2e/ui/major-schools.cjs'].includes(args[0]);const p=spawn(process.execPath,args,{stdio:'inherit',windowsHide:true,env:mirrorUI?{...process.env,SITE_ROOT:'dist',...(process.platform==='win32'?{BROWSER_CHANNEL:'chrome'}:{})}:process.env});p.once('exit',resolve);p.once('error',()=>resolve(1));});if(code!==0){process.exitCode=1;break;}}
if(!process.exitCode)console.log(full?'V4 functional release checks passed. Admissions data completeness requires separate evidence.':'Pilot regression checks passed. V4 functional release checks require npm run check:release:full. No publication performed.');
