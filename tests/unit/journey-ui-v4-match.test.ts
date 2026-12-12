import {expect, it} from 'vitest';
import {publicMarket,publicReads} from '../../src/modules/journey-ui-v4/application/public-services';
import type {AcademicDraft, AdmissionOption, Atlas} from '../../src/modules/journey-ui-v4/contracts';
import * as catalog from '../../src/modules/career-atlas-v4';

it('only uses a school certification for the occupation and enrollment period it actually certifies', () => {
  const atlas:Atlas = {
    version:catalog.atlasVersion, careers:catalog.careers, cities:catalog.cities,
    majors:catalog.majors, sources:catalog.pilotSources, exploreMajor:catalog.exploreMajor
  };
  const option:AdmissionOption = {
    id:'synthetic-program', schoolName:'湖南师范大学', majorName:'汉语言文学', majorCode:'050101',
    category:'本科',level:'major',educationLevel:'bachelor',subjectRequirements:'未提及',
    sourceUrl:'https://example.org/study',qualification:'unknown',band:{label:'无法分层',years:[],hits:null},reason:'隔离试算'
  };
  const draft:AcademicDraft = {
    input:{province:'湖南',year:2027,subjectGroup:'历史',majorQuery:'汉语言文学',studentRank:null},
    careerIds:['school-teacher','content-editor'],primaryCareer:'school-teacher',scoreCareer:'school-teacher',
    region:'430100', policyVersion:'test', education:'bachelor', mode:'stage',
    weights:{P:25,C:20,S:40,R:15},subjectsText:'历史',constraints:''
  };
  const match=publicReads(atlas).match!;
  expect(match(option,draft).factors.S).toBe(100);
  expect(match(option,{...draft,scoreCareer:'content-editor'}).factors.S).toBeNull();
});

const market=publicMarket(catalog.atlasMarketPostings,catalog.queryAtlasJobs);
it.each([
  ['electrical-automation','430100','cmie-cs-automation-2027'],
  ['welder','620100','gp-218492691921502388']
])('counts currently open %s positions even after 90 days, without including old pay', (careerId,regionCode,id)=>{
  const at='2027-03-08T00:00:00+08:00';
  const rows=catalog.queryAtlasJobs({careerId,regionCode,cohort:2027,at,openOnly:true});
  expect(rows.items.map(x=>x.job.id)).toEqual([id]);
  const result=market(careerId,2027,at,[regionCode]);
  expect(result.cities[0]).toMatchObject({observedOpen:1,salaryN:0,excludedSalary:0,competition:null});
  expect(result.uniqueOpen).toBe(1);
});
it('counts an unassigned workplace nationally only while its application window is open',()=>{
  const at='2026-12-12T20:27:00+08:00';
  const rows=catalog.queryAtlasJobs({careerId:'rail-maintenance',cohort:2027,at,openOnly:true});
  expect(rows.items.map(x=>[x.job.id,x.job.regionCodes])).toEqual([['ncrail-2027-02-coach',[]]]);
  const result=market('rail-maintenance',2027,at,['430100','360100']);
  expect(result.cities.map(x=>x.observedOpen)).toEqual([0,0]);
  expect(result.uniqueOpen).toBe(1);
  expect(market('rail-maintenance',2027,'2026-12-21T00:00:00+08:00',['430100']).uniqueOpen).toBe(0);
});
