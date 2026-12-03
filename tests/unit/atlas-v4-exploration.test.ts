import {describe,expect,it} from 'vitest';
import {atlasCityCoverage,atlasMarketPostings,exploreMajor,findSkills,resolveFormerMajor,educationCoverage} from '../../src/modules/career-atlas-v4';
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