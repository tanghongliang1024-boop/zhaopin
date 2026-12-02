import {spawn} from 'node:child_process';
const steps=[['node_modules/typescript/bin/tsc','--noEmit'],['scripts/test/architecture.mjs'],['node_modules/vitest/vitest.mjs','run','tests/unit','tests/data','tests/characterization','tests/integration','tests/contract'],['scripts/build/growth.mjs'],['scripts/test/public-artifact.mjs'],['node_modules/@playwright/test/cli.js','test']];
for(const args of steps){console.log('\nRelease check: '+args.join(' '));const code=await new Promise(resolve=>{const p=spawn(process.execPath,args,{stdio:'inherit',windowsHide:true});p.once('exit',resolve);p.once('error',()=>resolve(1));});if(code!==0){process.exitCode=1;break;}}
if(!process.exitCode)console.log('Release checks passed. Publication is a separate action, never a test side effect.');
