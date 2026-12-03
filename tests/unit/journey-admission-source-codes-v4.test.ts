import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {makeAdmissionOptions,type AdmissionRecord} from '../../src/modules/journey-match-v4/domain/admissions';
import {publicReads} from '../../src/modules/journey-ui-v4/application/public-services';
import type {AcademicDraft, Atlas} from '../../src/modules/journey-ui-v4/contracts';
import * as catalog from '../../src/modules/career-atlas-v4';

function read(filename:string){return JSON.parse(readFileSync(new URL('../../dist/admissions-db/'+filename,import.meta.url),'utf8'));}
const sources=read('manifest.json').sources;
const fixtures=[
  ['province-35-plan-2026-11.json','pubfj-2026-2-document-004-p87-r17','004'],
  ['province-54-plan-2026-03.json','pubprov-xizang-initial-2026-t8-r652','02'],
  ['province-23-plan-2026-10.json','pubprov-heilongjiang-2026-history-p93-t1-r31','06']
] as const;
const atlas:Atlas={version:catalog.atlasVersion,careers:catalog.careers,cities:catalog.cities,majors:catalog.majors,sources:catalog.pilotSources,exploreMajor:catalog.exploreMajor};
const match=publicReads(atlas).match!;
function getRow(file:string,id:string):AdmissionRecord {const row=read(file).records.find((x:AdmissionRecord)=>x.id===id);if(!row)throw Error(id);return row;}
function query(row:AdmissionRecord){return {province:row.province,year:row.year,subjectGroup:row.category!,majorQuery:'',studentRank:null,subjects:['历史']};}
function resolve(row:AdmissionRecord){return makeAdmissionOptions(query(row),[row],sources)[0]!;}

it.each(fixtures)('retains the provincial number and uses the sourced 2026 university program for %s', (file,id,number)=>{
  const row=getRow(file,id),option=resolve(row);
  expect(option).toMatchObject({majorCode:number,catalogMajorCode:'050101',educationLevel:'bachelor'});
  expect(option.sourceUrl).toBe(sources.find((s:{id:string})=>s.id===row.sourceId).url);
  expect(option.catalogSourceUrl).toMatch(/^https:\/\/[^/]*hunnu\.edu\.cn\//);
  const draft:AcademicDraft={input:query(row),careerIds:['school-teacher'],primaryCareer:'school-teacher',scoreCareer:'school-teacher',region:'430100',policyVersion:'test',education:'bachelor',mode:'stage',weights:{P:25,C:20,S:40,R:15},subjectsText:'历史',constraints:''};
  expect(match(option,draft).factors.S).toBe(100);
  expect(match(option,{...draft,scoreCareer:'content-editor'}).factors.S).toBeNull();
});
it('does not borrow a program across schools, years, degree levels, unsupported variants, groups or unverified sources',()=>{
  const row=getRow(fixtures[0][0],fixtures[0][1]);
  for(const change of [{schoolName:'另一所大学'},{year:2025},{level:'group'},{text:'非师范类。'},{majorName:'汉语言文学(联合培养)'},{educationLevel:'职业本科'},{sourceId:'unverified'}]){
    expect(resolve({...row,...change}).catalogMajorCode).toBeNull();
  }
});
it('requires a unique national identity and never translates an explicit incompatible code',()=>{
  const row=getRow(fixtures[0][0],fixtures[0][1]);
  const common={school:row.schoolName!,year:2026,level:'bachelor' as const,names:['汉语言文学'],schoolUrl:'https://university.test/2026',nationalUrl:'https://catalog.test/2026'};
  const options=(codes:string[])=>makeAdmissionOptions(query(row),[row],sources,codes.map(code=>({...common,code})))[0]!;
  expect(options(['050101','050102']).catalogMajorCode).toBeNull();
  expect(options(['050101','050101']).catalogMajorCode).toBe('050101');
  expect(resolve({...row,majorCode:'050102'}).catalogMajorCode).toBeNull();
});
