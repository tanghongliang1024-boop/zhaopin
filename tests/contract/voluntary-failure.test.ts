import {describe,expect,it} from 'vitest';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';

function failedRun(command:string,mode:string){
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
    expect(child.stderr.match(/browser closed/g)).toHaveLength(1);
    return child.stderr;
  }finally{rmSync(folder,{recursive:true,force:true})}
}

// Exercise the error handling of the actual commands. A secondary failure must
// never hide the original action, start another scenario or leave a green run.
for(const [command,screen] of [
  ['voluntary','1280-failed.png'],
  ['voluntary-touch','sheet-320-568-touch-nav-failure.png'],
] as const){
  describe(command+' 志愿表首次失败留痕',()=>{
    it('创建上下文失败后仍保留关闭浏览器的错误',()=>{
      const errors=failedRun(command,'startup');
      expect(errors).toContain('context creation failed');
      expect(errors).toContain('browser shutdown failed');
      expect(errors).not.toMatch(/capture attempt|context closed/);
    },20000);
    it.each(['late','late-close'])('同时保留动作、关闭中页面异常、被阻止的写请求与清理错误 %s',mode=>{
      const errors=failedRun(command,mode);
      expect(errors).toContain('first navigation failed');
      expect(errors).toContain('capture attempt '+screen);
      expect(errors.match(/capture attempt /g)).toHaveLength(1);
      expect(errors).toContain('unable to save evidence');
      expect(errors.match(/late request blocked/g)).toHaveLength(1);
      expect(errors.match(/context closed/g)).toHaveLength(1);
      expect(errors.includes('context cleanup failed')).toBe(mode==='late-close');
      expect(errors).toContain('browser shutdown failed');
      expect(errors).toContain('injected late page error');
      expect(errors).toContain('PATCH');
    },20000);
    it.each([
      // Navigation always fails. Exercise every combination of secondary errors.
      ['action',false,false,false],
      ['capture',true,false,false],
      ['close',true,true,false],
      ['context',false,true,false],
      ['browser',false,false,true],
      ['capture-browser',true,false,true],
      ['both',false,true,true],
      ['all',true,true,true],
    ] as const)('保留动作、截图与清理结果 %s',(mode,capture,context,browser)=>{
      const errors=failedRun(command,mode);
      expect(errors).toContain('first navigation failed');
      expect(errors).toContain('capture attempt '+screen);
      expect(errors.match(/capture attempt /g)).toHaveLength(1);
      expect(errors.includes('unable to save evidence')).toBe(capture);
      expect(errors.includes('context cleanup failed')).toBe(context);
      expect(errors.includes('browser shutdown failed')).toBe(browser);
      expect(errors.match(/context closed/g)).toHaveLength(1);
    },20000);
  });
}
