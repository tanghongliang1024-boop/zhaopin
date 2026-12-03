import {expect,it} from 'vitest';
import {resolveCareer} from '../../src/modules/career-atlas-v4';
function authorities(name:string){return (resolveCareer(name)?.qualificationSources??[]).map(s=>new URL(s.url));}

it('routes registration, teaching and job-specific hazardous work to the issuing authority',()=>{
  expect(authorities('护士').map(u=>u.pathname)).toContain('/cxx/ywrycx/zyhscx/');
  expect(authorities('临床医师').map(u=>u.pathname)).toContain('/cxx/ywrycx/zyyscx/');
  expect(authorities('中小学教师').map(u=>u.host)).toContain('www.jszg.edu.cn');
  expect(authorities('药师').map(u=>u.host)).toContain('app.gjzwfw.gov.cn');
  expect(authorities('焊工').map(u=>u.host)).toEqual(expect.arrayContaining(['cx.mem.gov.cn','cnse.samr.gov.cn']));
  expect(authorities('软件测试')).toEqual([]);
  expect(resolveCareer('数据中心运维技术员')!.qualificationSources[0]?.scope).toContain('具体作业');
});
