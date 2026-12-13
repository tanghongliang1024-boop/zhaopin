import {expect,it} from 'vitest';
import {auditCoverage} from '../../scripts/test/business/coverage';
import {auditStudy} from '../../scripts/test/business/study';
import {GROWTH_CATALOG_RELEASES_V2} from '../../src/modules/careers/domain/catalog-v2';
import {listLegacy} from '../../src/modules/graduation-history';
import {selectJobs,type Job} from '../../src/modules/graduation';
import {publicReads} from '../../src/modules/journey-ui-v4/application/public-services';
import type {Atlas, Source} from '../../src/modules/journey-ui-v4/contracts';
import {atlasJobs,atlasVersion,careers,cities,exploreMajor,majors,pilotSources,queryAtlasJobs,resolveCareer} from '../../src/modules/career-atlas-v4';

const at='2026-12-12T23:00:00+08:00';
const atlas:Atlas={version:atlasVersion,careers,cities,exploreMajor,majors,sources:pilotSources};
const posting:Job={
  id:'synthetic-procurement',batch:'采购秋招',version:'v1',versionAt:'2026-10-01T00:00:00+08:00',verifiedAt:'2026-10-01',
  title:'采购岗',company:'合成企业',regionCodes:['430100','430200'],location:'长沙、株洲',kind:'graduate',cohorts:[2027],
  opensAt:'2026-10-01',closesAt:'2026-12-31',dateOffset:'+08:00',sourceUrl:'https://example.org/one',timingEvidence:'合成公告起止日期',
  careerIds:['procurement'],requirements:[],education:'',major:'',experience:'',certificate:'',shift:'',salary:''
};
const release={version:'synthetic',asOf:'2026-10-01',regions:cities,careers:[...careers],cells:[]};
it('A01 binds the two procurement inputs to one identity in the atlas and in published searches',()=>{
  const aliases=['采购专员','采购工程师'];
  const country=queryAtlasJobs({careerId:'procurement',at,cohort:2027});
  expect(country.items.map(row=>row.job.id)).toContain('gp-224540131032305226');
  for(const careerId of aliases)
    expect(queryAtlasJobs({careerId,at,cohort:2027})).toEqual(country);
  expect(queryAtlasJobs({careerId:'采购',at,cohort:2027}).items).toEqual([]);
});
it('A01 independently counts catalogue membership, completed paths and distinct openings in one import',()=>{
  expect(auditCoverage().issues).toEqual([]);
  expect(careers.filter(c=>c.batch==='v3')).toHaveLength(30);
  expect(careers.filter(c=>c.batch==='planned')).toHaveLength(21);
  expect(careers.filter(c=>c.batch==='added')).toHaveLength(29);
  const aliases=['采购专员','采购工程师'].map(name=>resolveCareer(name)!.id);
  expect(new Set(aliases)).toEqual(new Set(['procurement']));
  const directory={...release,jobs:aliases.map(id=>({...posting,careerIds:[id]}))};
  const input={at,cohort:2027,openOnly:true};
  for(const regionCode of ['430100','430200'])expect(selectJobs({...input,regionCode},directory).openCount).toBe(1);
  expect(selectJobs(input,directory).items.map(r=>r.job.id)).toEqual(['synthetic-procurement']);
  expect(auditStudy().metrics.completePaths).toBe(80);
  const withHole=careers.map(c=>c.id==='procurement'?{...c,tasks:c.tasks.filter(t=>t.phase!=='job')}:c);
  expect(auditStudy(withHole).metrics).toMatchObject({careers:80,completePaths:79});
  expect(selectJobs(input,{...directory,jobs:[...directory.jobs,{...posting,batch:'第二批'}]}).openCount).toBe(2);
  expect(selectJobs({...input,cohort:2028},directory).openCount).toBe(0);
});
it('M01 retains the old bookmark key and all three task histories without replacing an old version',()=>{
  const role={bookmarkKey:'["国家数据集团有限公司","国家数据集团有限公司","后端开发工程师","2027届秋季校园招聘","","河北雄安新区","计算机、软件工程、数据科学等"]',
    title:'后端开发工程师',company:'国家数据集团有限公司',batch:'2027届秋季校园招聘'};
  const [old]=listLegacy({missing:()=>[role],get:()=>({stage:'已投递'})},atlasJobs);
  expect(old).toMatchObject({key:role.bookmarkKey,stage:'已投递',candidates:[{jobId:'gp-225031724650725987',batch:role.batch}]});
  const ids=['software-development','software-testing','electrical-automation'];
  expect(GROWTH_CATALOG_RELEASES_V2.map(r=>r.version)).toEqual(['growth-2026-12-v2.0','growth-2026-12-v2.1']);
  for (const {catalog,paths,taskTemplates} of GROWTH_CATALOG_RELEASES_V2){
    expect(catalog.careers.map(c=>c.id)).toEqual(ids);
    expect(paths.map(p=>p.phase)).toEqual(['foundation','project','internship','job-search']);
    for(const id of ids){
      expect(resolveCareer(id)?.id).toBe(id);
      for(const path of paths)expect(taskTemplates.filter(t=>t.careerId===id&&path.templateIds.includes(t.id))).toHaveLength(3);
    }
  }
});

it('A04 an enterprise alias cannot qualify for a public batch without a unique directory mapping',()=>{
  const alias='合成智能教育';
  const enterprise:Job={...posting,id:'synthetic-enterprise',major:alias,requirements:[{id:'major',quote:'企业明示接受合成智能教育',
    priority:'hard',when:'application',mode:'all',conditions:[{key:'major',operator:'oneOf',value:[alias]}]}]};
  const government:Job={...enterprise,recruitmentTrack:'public-recruitment',id:'synthetic-public',batch:'2027 教育招考',sourceUrl:'https://example.org/notice',
    requirements:[{...enterprise.requirements[0]!,quote:'合成智能教育须按本批目录核对'}]};
  const notice:Source={id:government.id,kind:'public-recruitment',careerId:'procurement',regionCode:'430100',
    publisher:'合成主管部门',sourceUrl:government.sourceUrl,scope:'合成示例',title:'合成公告',excerpt:'请查附件',
    publishedAt:'2026-10-01',batch:government.batch,jobVersion:'v1',jobCode:'01',professionalDirectory:'本批附件一',
    directoryUrl:'https://example.org/subject',directoryMatches:[{name:alias,code:'01'},{name:alias,code:'02'}],allowedCodes:['01']};
  const rows=(source:Source|undefined,target=government)=>publicReads({...atlas,sources:source?[source]:[]},q=>selectJobs(q,{...release,jobs:[enterprise,target]}))
    .jobs('procurement','430100',2027,at).items;
  const evaluate=(s:Source,id:string)=>rows(s).find(r=>r.id===id)!.checks!({major:{value:alias,source:'self'}})[0]!.status;
  expect(evaluate(notice,enterprise.id)).toBe('有材料支持');
  expect(evaluate(notice,government.id)).toBe('待核实');
  expect(evaluate({...notice,directoryMatches:[]},government.id)).toBe('待核实');
  expect(evaluate({...notice,directoryMatches:[{name:alias,code:'02'}]},government.id)).toBe('明确缺口');
  const aligned={...notice,directoryMatches:[{name:alias,code:'01'}]};
  expect(evaluate(aligned,government.id)).toBe('有材料支持');
  expect(evaluate({...aligned,batch:'2028 教育招考'},government.id)).toBe('待核实');
  expect(evaluate({...aligned,jobVersion:'v2'},government.id)).toBe('待核实');
  const incomplete=rows(undefined).find(job=>job.id===government.id)!;
  expect(incomplete.checks!({major:{value:alias,source:'self'}})[0]!.status).toBe('待核实');
});
it('A04 cannot promote an unknown answer or override an explicit restriction with a directory hit',()=>{
  const publicJob:Job={...posting,recruitmentTrack:'public-recruitment',requirements:[{id:'major',quote:'仅专业乙',
    priority:'hard',when:'application',mode:'all',conditions:[{key:'major',operator:'oneOf',value:['专业乙']}]}]};
  const notice:Source={id:posting.id,kind:'public-recruitment',careerId:'procurement',regionCode:'430100',publisher:'合成',
    sourceUrl:posting.sourceUrl,scope:'合成示例',title:'合成公告',excerpt:'请查附件',publishedAt:'2026-01-05',
    batch:posting.batch,jobVersion:'v1',jobCode:'01',professionalDirectory:'合成附件',directoryUrl:'https://example.org/dir',
    directoryMatches:[{name:'专业甲',code:'01'},{name:'unknown',code:'02'}],allowedCodes:['01','02']};
  const row=publicReads({...atlas,sources:[notice]},q=>selectJobs(q,{...release,jobs:[publicJob]})).jobs('procurement','430100',2027,at).items[0]!;
  expect.soft(row.checks!({major:{value:'unknown',source:'self'}})[0]!.status).toBe('待核实');
  expect.soft(row.checks!({major:{value:'专业甲',source:'self'}})[0]!.status).toBe('明确缺口');
});
