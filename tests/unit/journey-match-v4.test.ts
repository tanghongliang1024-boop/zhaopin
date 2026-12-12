import {describe,it,expect} from 'vitest';
import {scoreCandidate,stageWeights,historicBand,compareCities,rankCandidates,type EvidenceItem,type Gate,type HistoryLine,type MarketPosting} from '../../src/modules/journey-match-v4';
const item=(label:string,points:number|null,weight=100):EvidenceItem=>({label,points,weight,source:'https://example.edu/evidence'});
const factors={P:[item('项目',100,60),item('作品',50,40)],C:[item('产业',60)],S:[item('培养',90)],R:[item('风险',70)]};
const score=(gates:Gate[]=[],evidence=factors,weights=stageWeights('admissions'))=>scoreCandidate({evidence,gates,weights});
const history=(year:number,referenceRank:number,extra:Partial<HistoryLine>={}):HistoryLine=>({year,referenceRank,studentRank:10000,kind:'major',unit:'0101',scope:'湖南|物理|本科普通批|同口径',source:'https://example.edu/rank',...extra});
describe('V4 approved recommendation rules',()=>{
  it('reproduces contributions from graded evidence and versioned stage weights',()=>{
    expect(score()).toMatchObject({score:78.5,qualification:'eligible',factors:{P:80,C:60,S:90,R:70}});
    expect(stageWeights('study','balanced')).toEqual({P:25,C:25,S:25,R:25});
    expect(stageWeights('jobs','city')).toEqual({P:35,C:35,S:15,R:15});
    expect(()=>score([],factors,{P:90,C:20,S:0,R:0})).toThrow();
  });
  it('declines to score missing or unsourced evidence and never promotes an unknown hard condition',()=>{
    expect(score([],{...factors,P:[item('作品',null)]})).toMatchObject({score:null,factors:{P:null}});
    expect(score([],{...factors,C:[{...item('产业',90),source:''}]}).score).toBeNull();
    expect(score([{label:'选科',state:'unmet',source:'官方计划'}])).toMatchObject({score:null,qualification:'ineligible'});
    expect(score([{label:'报名时证书',state:'unknown',source:'公告'}])).toMatchObject({score:null,qualification:'unknown'});
  });
  it('uses the three most recent distinct comparable vintage ranks including equal rank',()=>{
    expect(historicBand([history(2023,7000),history(2024,9000),history(2025,10000),history(2026,12000)])).toEqual({label:'历史偏稳',years:[2024,2025,2026],hitYears:[2025,2026],hits:2});
    expect(historicBand([history(2024,10001),history(2025,10050),history(2026,10100)]).label).toBe('历史偏保');
    expect(historicBand([history(2024,10001),history(2025,9500),history(2026,8000)]).label).toBe('历史偏冲');
    for(const bad of [{kind:'school' as const},{unit:'different'},{source:''},{scope:'文科|提前批'},{studentRank:null}]) {
      expect(historicBand([history(2024,10001),history(2025,8000),history(2026,9000,bad)]).hits).toBeNull();
    }
    expect(historicBand([history(2024,12000),history(2025,10000),history(2026,10000),history(2026,8500)]).hits).toBeNull();
  });
  it('gives deterministic ties without mixing unknowns or failed gates into recommendations',()=>{
    const result=rankCandidates([{id:'z',...score()},{id:'a',...score()},{id:'b',...score([],{...factors,P:[]})}]);
    expect(result.ranked.map(x=>[x.id,x.tied])).toEqual([['a',true],['z',true]]);
    expect(result.unranked.map(x=>x.id)).toEqual(['b']);
  });
});
const posting=(i:number,change:Partial<MarketPosting>={}):MarketPosting=>({id:'job'+i,batch:'b',employer:'employer'+(i%3),cityCodes:['430100','420100'],careerIds:['electrical-automation'],observedAt:'2026-12-01T00:00:00Z',cohort:2027,open:true,source:'https://example.edu/jobs',pay:{low:1000+i*100,high:1000+i*100,period:'month',currency:'CNY',basis:'before-tax'},...change});
const request={careerId:'electrical-automation',cohort:2027,at:'2026-12-03T00:00:00Z',cities:['430100','420100'],payBasis:'before-tax' as const};
it('looks up the latest posting revision before assigning it to a cohort or career',()=>{
  const previous=posting(1);
  for(const change of [{careerIds:['different-career']},{cohort:2028},{open:false}]){
    const newer={...previous,...change,observedAt:'2026-12-02T00:00:00Z'};
    expect(compareCities([newer,previous],request).uniqueOpen).toBe(0);
  }
});
it('compares observed cities but never uses national averages for missing information',()=>{
  const jobs=Array.from({length:10},(_,i)=>posting(i));
  const stat=compareCities([...jobs,jobs[0]!,posting(20,{observedAt:'2026-01-01T00:00:00Z'}),posting(21,{pay:null}),posting(22,{cityCodes:[]})],request);
  expect(stat.uniqueOpen).toBe(12);
  expect(stat.cities[0]).toMatchObject({cityCode:'430100',openJobs:11,salaryN:10,employers:3,quartiles:[1225,1450,1675],competition:null});
  expect(stat.cities[1]?.openJobs).toBe(11);
  expect(compareCities(jobs.slice(0,9),request).cities[0]?.quartiles).toBeNull();
  expect(compareCities(jobs.map(j=>({...j,employer:'single'})),request).cities[0]?.quartiles).toBeNull();
});

it('withholds competition when seats are missing even for a single-city position',()=>{
  const competition={applications:18,period:'2026 fall',source:'https://example.org/ledger'};
  const sample=posting(1,{cityCodes:['430100'],competition,pay:null});
  expect(compareCities([sample],request).cities[0]).toMatchObject({openJobs:1,quartiles:null,excludedSalary:1,competition:null});
  expect(compareCities([{...sample,competition:{...competition,seats:3}}],request).cities[0]?.competition?.ratio).toBe(6);
});
