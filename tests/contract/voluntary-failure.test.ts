import {describe,expect,it} from 'vitest';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';

// Exercise the error handling of the actual commands. A secondary failure must
// never hide the original action, start another scenario or leave a green run.
for(const [command,screen] of [
  ['voluntary','1280-failed.png'],
  ['voluntary-touch','sheet-320-568-touch-nav-failure.png'],
] as const){
  describe(command+' 志愿表首次失败留痕',()=>{
    it.each(['action','capture','close'])('保留动作、截图与清理结果 %s',mode=>{
      const folder=mkdtempSync(join(tmpdir(),'voluntary-failure-'));
      try{
        const env={...process.env,SHEET_EVIDENCE:folder,SHEET_SITE:'',SHEET_FAILURE_TEST:mode};
        const child=spawnSync(process.execPath,[
          '--require','./tests/fixtures/voluntary-failure.cjs','tests/'+command+'.cjs',
        ],{env,encoding:'utf8',timeout:15000});
        expect(child.error).toBeUndefined();
        expect(child.status).toBe(1);
        expect(child.signal).toBeNull();
        expect(child.stdout).not.toMatch(/^(?:PASS|CHECK|ORDER|.*-SHEET) /m);
        expect(child.stderr).toContain('first navigation failed');
        expect(child.stderr).toContain('capture attempt '+screen);
        expect(child.stderr.match(/capture attempt /g)).toHaveLength(1);
        expect(child.stderr.includes('unable to save evidence')).toBe(mode!=='action');
        expect(child.stderr.includes('cleanup failed')).toBe(mode==='close');
        expect(child.stderr.match(/context closed/g)).toHaveLength(1);
        expect(child.stderr.match(/browser closed/g)).toHaveLength(1);
      }finally{rmSync(folder,{recursive:true,force:true})}
    },20000);
  });
}
