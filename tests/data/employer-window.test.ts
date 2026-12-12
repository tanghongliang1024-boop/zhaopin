import {expect,it} from 'vitest';
import {queryJobs,jobs} from '../../src/modules/graduation';
import {openingStatus} from '../../src/modules/graduation/domain/openings';
import {queryAtlasJobs} from '../../src/modules/career-atlas-v4';

const id='accelink-2027-app-software';
const source='https://jy.scu.edu.cn/index/index/employjobdetail.html?data=MDAwMDAwMDAwMJG6n3_Ed6imi4qQtLh4Y96Kz7bOspzddricp9CWi5qikaeWacSdqLqGfaK2w4iil5C4zNbGiL-E';
const record=jobs.find(j=>j.id===id)!;
const time='2026-12-12T20:56:36+08:00';
const facts={cohort:2027,at:time};
it.each([['V3',queryJobs],['V4',queryAtlasJobs]] as const)('%s exposes the source, without converting site validity into an employer cutoff',(_,query)=>{
  const before=query({...facts,at:'2026-12-12T12:56:35.999Z'}).items.find(i=>i.job.id===id)!;
  expect(before).toMatchObject({status:'open',eligible:true,job:{closesAt:'2026-12-30T23:59:59+08:00'}});
  const result=query(facts);
  const entry=result.items.find(i=>i.job.id===id)!;
  expect(entry).toMatchObject({status:'unknown',eligible:false,job:{sourceUrl:source,batch:'武汉光迅2027届秋季招聘',version:'2026-12-03.1'}});
  expect(entry.job.closesAt).toBeUndefined();
  expect(entry.job.opensAt).toBeUndefined();
  expect(entry.job.timingEvidence).toContain('职位有效期');
  expect(entry.job.timingEvidence).toContain('2026-12-30');
  const open=query({...facts,openOnly:true});
  expect(open.items.some(i=>i.job.id===id)).toBe(false);
  expect(open.items.some(i=>i.job.id==='ncrail-2027-02-coach')).toBe(true);
  expect(result.openCount).toBe(open.items.length);
  expect(query({...facts,at:'2027-01-01T00:00:00+08:00'}).items.find(i=>i.job.id===id)?.status).toBe('unknown');
  expect(record.closesAt).toBe('2026-12-30T23:59:59+08:00');
});
it('limits the review to one source, batch and revision and preserves explicit withdrawals',()=>{
  const at=Date.parse(time);
  for(const update of [{batch:'另一批'},{version:'2026-12-12.2'},{id:'another'},{sourceUrl:'https://example.test/other'}]){
    expect(openingStatus({...record,...update},at)).toBe('open');
  }
  expect(openingStatus({...record,withdrawn:true},at)).toBe('withdrawn');
  expect(openingStatus(record,at)).toBe('unknown');
});
