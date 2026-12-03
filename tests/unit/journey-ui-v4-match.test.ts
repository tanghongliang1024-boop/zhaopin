import {expect, it} from 'vitest';
import {publicReads} from '../../src/modules/journey-ui-v4/application/public-services';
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
