import {expect,it} from 'vitest';
import {aggregateReport,type Calendar,type Observation} from '../../src/modules/journey-store-v4/metrics';
const calendar:Calendar={cohort:2025,academicStart:'2024-09-01',graduationDay:'2025-06-30',term:'spring',termStart:'2025-02-01',termEnd:'2025-07-01'};
const asAt=new Date('2025-12-01T00:00:00Z');
const family=(id:string)=>({software:'engineering',automation:'engineering',teacher:'education'})[id];
const event=(subject:string,kind:string,date:string,facts:Record<string,unknown>={}):Observation=>({subject,kind,at:date,scope:'s/d/g/c',facts});
function fixtures(){
  const rows:Observation[]=[];
  for(let i=0;i<20;i++){
    const u='synthetic-'+i,firstTen=i<10;
    rows.push(event(u,'schoolTarget','2025-05-30T00:00:00Z',{career:'software'}),
      event(u,'admitted','2025-06-01T00:00:00Z',{cohort:2025}),event(u,'enrolled','2025-02-01T00:00:00Z',{term:'spring',cohort:2025}),
      event(u,'preference','2025-02-02T00:00:00Z',{changed:false}),event(u,'preference','2025-03-02T00:00:00Z',{changed:firstTen}),
      event(u,'primaryJob','2025-06-03T00:00:00Z',{career:firstTen?'automation':'teacher'}),
      event(u,'warning','2025-06-01T00:00:00Z',{category:'night',context:'job',objectId:'one'}),
      event(u,'change',firstTen?'2025-06-30T23:59:59Z':'2025-07-01T00:00:00Z',{context:'job',objectId:'one'}),
      event(u,'study',firstTen?'2025-08-29T23:59:59Z':'2025-08-30T00:00:00Z'),
      event(u,'outcome','2025-06-15T00:00:00Z',{employed:firstTen,career:firstTen?'software':null,region:firstTen?'430100':null}));
  }
  return rows;
}
it('independently counts five different restricted events against their own complete denominators and time boundaries',()=>{
  const {groups}=aggregateReport(fixtures(),'2025-06',undefined,asAt,calendar,family);
  expect(groups.map(({metric,numerator,denominator,status})=>[metric,numerator,denominator,status])).toEqual([
    ['admittedToStudy',10,20,'ready'],['activePreferenceChange',10,20,'ready'],['sameOccupation',10,20,'ready'],
    ['changedAfterWarning',10,20,'ready'],['reportedEmployment',10,20,'ready']]);
});
it('suppresses all exposed fields for a small numerator or an inferable related class',()=>{
  const rows=fixtures();for(const r of rows)if(r.subject==='synthetic-0')r.scope='s/d/g/tiny';
  const summary=aggregateReport(rows,'2025-06','s/d',asAt,calendar,family);
  expect(summary.groups).toHaveLength(5);for(const g of summary.groups)expect(g).toEqual({metric:g.metric,status:'suppressed'});
  expect(aggregateReport(rows,'2025-06',undefined,new Date('2025-06-05'),calendar,family).groups.every(x=>x.status==='observing')).toBe(true);
});
it('lists only cohort-scoped, sufficiently large flows through confirmed major, occupation and actual work city, including unknown',()=>{
  const rows=fixtures();
  for(const row of rows)if(row.kind==='enrolled')row.facts.major='college|510203';
  const cohort=aggregateReport(rows,'2025-06','s/d',asAt,calendar,family);
  expect(cohort.flows).toEqual({scope:'s/d',cohort:2025,status:'ready',total:20,unknown:10,rows:[{major:'college|510203',career:'software',region:'430100',count:10}]});
  for(const row of rows)if(row.kind==='outcome'&&row.subject==='synthetic-0')row.facts.region='420100';
  expect(aggregateReport(rows,'2025-06','s/d',asAt,calendar,family).flows).toEqual({scope:'s/d',cohort:2025,status:'suppressed'});
  expect(aggregateReport(rows,'2025-06',undefined,asAt,null,family).flows).toEqual({scope:'all',cohort:null,status:'observing'});
});

