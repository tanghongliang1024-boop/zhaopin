import {expect,it} from 'vitest';
import {jobs} from '../../src/modules/graduation';
import {trackedJob} from '../../src/modules/graduate-ui/application/tracked-job';

it('resolves a tracked job to the newest already-effective version in its own batch',()=>{
  const first={...jobs[0]!,id:'position',batch:'current',version:'old',versionAt:'2026-12-01T12:00:00Z'};
  const revised={...first,version:'updated',versionAt:'2026-12-03T08:00:00Z'};
  const future={...first,version:'future',versionAt:'2026-12-04T09:00:00Z'};
  const records=[first,future,{...revised,batch:'later'},revised];
  const key={jobId:'position',batch:'current'};
  expect(trackedJob(key,records,new Date('2026-12-03T07:59:59Z'))?.version).toBe('old');
  expect(trackedJob(key,records,new Date('2026-12-03T08:00:00Z'))?.version).toBe('updated');
});
