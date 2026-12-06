import {describe,expect,it} from 'vitest';
import {atlasCityCoverage,atlasMarketPostings,queryAtlasJobs,atlasPublicOperations,cities,coverageCells,exploreMajor,findSkills,resolveFormerMajor,educationCoverage} from '../../src/modules/career-atlas-v4';
const query={careerId:'electrical-automation',cohort:2027,at:'2026-12-03T18:00:00+08:00'};
describe('career and city evidence',()=>{
  it('does not turn an industry sample or publicity location into a local job or tax-comparable salary',()=>{
    const r=atlasMarketPostings(query).find(r=>r.id==='cmie-cs-automation-2027');
    expect(r?.cityCodes).toEqual(['430100']);
    expect(r?.pay).toBeNull();
    const local=atlasCityCoverage({...query,regionCode:'430100'}), other=atlasCityCoverage({...query,regionCode:'429021'});
    expect(local.observedOpen).toBe(1);
    expect(other.observedOpen).toBe(0);
    expect(other.state).not.toBe('complete');
    expect(local.sourceUrls).toContain('https://jiuye.uestc.edu.cn/career/recruitment/online/fy7cliakkh6p');
  });
  it('reports teaching-standard evidence for a professional bachelor without reusing its diploma-level counterpart',()=>{
    const bachelor=exploreMajor('vocational-bachelor','260302');
    const match=bachelor.matches.find(m=>m.careerId==='electrical-automation');
    expect(match?.kind).toBe('direct');expect(match?.sourceUrl).toContain('gdzyjy_bk');
    expect(educationCoverage('vocational-bachelor').direct).toContain('260302');
    expect(exploreMajor('college','260302').matches).toEqual([]);
  });
  it('keeps a possible transfer separate from an exact occupational direction in a mixed-result program',()=>{
    const ai=exploreMajor('college','510209');
    expect(ai.matches.find(m=>m.careerId==='ai-application')?.kind).toBe('direct');
    expect(ai.matches.find(m=>m.careerId==='ai-product')?.kind).toBe('related');
    expect(findSkills('教案').some(c=>c.id==='school-teacher')).toBe(true);
    expect(findSkills('').length).toBe(0);
    expect(resolveFormerMajor('college','560302').map(x=>x.current.code)).toEqual(['460306']);
  });
});
describe('December 6 board review and graduate market evidence',()=>{
  const before='2026-12-06T20:14:59+08:00',after='2026-12-06T20:15:00+08:00';
  const wuhan={careerId:'embedded-software',regionCode:'420100',cohort:2027};
  const source='https://jy.scu.edu.cn/index/index/employjobdetail.html?data=MDAwMDAwMDAwMJG6n3_Ed6imi4qQtLh4Y96Kz7bSsobddricp9CWi5qikaeWacSdqLqGfaK2w4iil5C4zNbGiL-E';
  it('publishes the reviewed date, catalog and sourced coverage together at the actual review instant',()=>{
    const earlier=queryAtlasJobs({...wuhan,at:before}),current=queryAtlasJobs({...wuhan,at:after});
    expect(earlier).toMatchObject({asOf:'2026-12-03',catalogVersion:'career-atlas-2026-12-03.1',coverage:'unreviewed',coverageSources:[],lastCheckedAt:null,items:[]});
    expect(current).toMatchObject({asOf:'2026-12-06',catalogVersion:'career-atlas-2026-12-06.1',coverage:'partial',lastCheckedAt:'2026-12-06'});
    expect(current.coverageSources).toEqual([source]);
    expect(current.items.find(row=>row.job.id==='board-wtd-2027-embedded')).toMatchObject({eligible:false});
    expect(current.openCount).toBe(0);
    expect(current.coverageReason).toContain('已核对');
    expect(coverageCells.find(c=>c.careerId===wuhan.careerId&&c.regionCode===wuhan.regionCode)).toMatchObject({
      state:'partial',lastSuccessfulReview:'2026-12-06',sourceUrls:[source],previousReview:{state:'unreviewed',asOf:'2026-12-03'}
    });
    expect(atlasPublicOperations({...wuhan,at:before}).partialCells).toBe(0);
    expect(atlasPublicOperations({...wuhan,at:after}).partialCells).toBe(1);
    const unchanged=atlasCityCoverage({careerId:'electrical-automation',regionCode:'430100',cohort:2027,at:after});
    expect(unchanged.asOf).toBe('2026-12-03');
    expect(unchanged.sourceUrls).toContain('https://jiuye.uestc.edu.cn/career/recruitment/online/fy7cliakkh6p');
  });
  it.each([
    [2027,'150100','gp-215714948901240941'],
    [2026,'410300','gp-228640439337488098']
  ] as const)('keeps #%i regional job reference outside cohort coverage and market postings', (cohort,regionCode,id)=>{
    const query={careerId:'software-development',cohort,at:after,regionCode};
    expect(queryAtlasJobs(query).items.some(i=>i.job.id===id)).toBe(true);
    expect(atlasMarketPostings(query).some(r=>r.id===id)).toBe(false);
    expect(atlasCityCoverage(query)).toMatchObject({state:'unreviewed',asOf:null,sourceUrls:[],observedOpen:0});
  });
  it('includes a dated national graduate posting outside the 42 pilot regions without claiming a full inventory',()=>{
    const query={careerId:'welder',regionCode:'510600',cohort:2027,at:after};
    const confirmed='https://www.iguopin.com/job/detail?id=217493866691953940';
    expect(atlasCityCoverage(query)).toMatchObject({state:'partial',asOf:'2026-12-06',sourceUrls:[confirmed]});
    expect(atlasMarketPostings(query).find(j=>j.id==='gp-217493866691953940')).toMatchObject({cityCodes:['510600'],cohort:2027,source:confirmed});
  });
  it('dates refreshed supply separately from previous city industry and salary evidence',()=>{
    const city=cities.find(c=>c.code==='420100');
    expect(city?.asOf).toBe('2026-12-03');
    expect(city?.salary).toContain('2026-12-03');
    expect(city?.supply).toContain('2026-12-06核对；本站已核验、工作地明确的2027届开放职位 1 条');
  });
});
