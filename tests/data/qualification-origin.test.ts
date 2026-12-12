import {expect,it} from 'vitest';
import * as atlas from '../../src/modules/career-atlas-v4';
import {verifiedBoardJobs} from '../../src/modules/career-atlas-v4/board-mapping';
import {publicReads} from '../../src/modules/journey-ui-v4/application/public-services';
import {jobsScreen} from '../../src/modules/journey-ui-v4/web/jobs';
import {applyCommand,type PrivateState} from '../../src/modules/journey-store-v4/rules';
import type {FormContext} from '../../src/modules/journey-ui-v4/web/controller';
import {assessRequirements,type Job,type Facts} from '../../src/modules/graduation';
import {auditJobs} from '../../scripts/test/business/jobs';

const date='2026-12-12T20:27:00+08:00';
const note='请核对用人单位原文的学历、专业、经验及其他适用条件。';
const catalog={version:atlas.atlasVersion,careers:atlas.careers,majors:atlas.majors,cities:atlas.cities,sources:atlas.pilotSources,exploreMajor:atlas.exploreMajor};
const historical=verifiedBoardJobs.find(j=>j.id==='board-wtd-2027-embedded')!;
const welder=verifiedBoardJobs.find(j=>j.id==='gp-217493866691953940')!;
const reads=(job:Job)=>publicReads(catalog,()=>({items:[{job,status:'open',eligible:true}],openCount:1,
  coverage:'partial',asOf:'2026-12-12',catalogVersion:'fixture',coverageReason:'未查全',searchUrl:job.sourceUrl,coverageSources:[],lastCheckedAt:null}));
const option=(job:Job)=>reads(job).jobs('','',2027,date).items[0]!;

const fact=(value:string|number|boolean)=>({value,source:'self' as const});
const college=fact('college'),bachelor=fact('bachelor');
const phrases:[string,string,Facts,string][]=[
  [welder.id,'2027届大学专科及以上学历毕业生',{education:college},'待核实'],
  [welder.id,'2027届大学专科及以上学历毕业生',{cohort:fact(2027)},'待核实'],
  [welder.id,'2027届大学专科及以上学历毕业生',{education:college,cohort:fact(2026)},'明确缺口'],
  [welder.id,'2027届大学专科及以上学历毕业生',{education:college,cohort:fact(2027)},'有材料支持'],
  ['gp-218613458583683283','全日制大学本科及以上学历',{education:bachelor},'待核实'],
  ['gp-218613458583683283','全日制大学本科及以上学历',{fullTime:fact(true)},'待核实'],
  ['gp-218613458583683283','全日制大学本科及以上学历',{education:bachelor,fullTime:fact(false)},'明确缺口'],
  ['gp-218613458583683283','全日制大学本科及以上学历',{education:college,fullTime:fact(true)},'明确缺口'],
  ['gp-218613458583683283','全日制大学本科及以上学历',{education:bachelor,fullTime:fact(true)},'有材料支持'],
  ['gp-215279473778492954','本科及以上',{education:bachelor},'有材料支持'],
  ['gp-215279473778492954','本科及以上',{education:college},'明确缺口'],
  ['gp-219653644818055911','大学本科及以上学历',{education:bachelor},'有材料支持'],
  ['gp-219653644818055911','大学本科及以上学历',{education:college},'明确缺口']
];
it.each(phrases)('逐句对照 V3、V4 和原始版本 %s %s %j → %s',(id,quote,facts,status)=>{
  const original=verifiedBoardJobs.find(j=>j.id===id)!;
  const before=structuredClone(original);
  const v3=atlas.queryAtlasJobs({cohort:2027,at:date}).items.find(i=>i.job.id===id)!.job;
  const v4=publicReads(catalog,atlas.queryAtlasJobs).jobs('','',2027,date).items.find(j=>j.id===id)!;
  expect.soft(assessRequirements(v3.requirements,facts).items).toMatchObject([{label:status,requirement:{quote,mode:'all'}}]);
  for(const item of [v4,option(original)]) {
    expect.soft(item.checks?.(facts)).toMatchObject([{label:quote,status,priority:'hard'}]);
    expect(item.quotes).toEqual([quote]);
  }
  expect(original).toEqual(before);
});

it('从公开目录逐项剔除已知编辑提示，保留四条公告学历条件与其出处',()=>{
  expect(verifiedBoardJobs).toHaveLength(175);
  const published=atlas.atlasJobs.filter(j=>j.version==='board-20261206');
  expect(published).toHaveLength(175);
  expect(published.filter(j=>j.requirements.some(r=>r.quote===note)).map(j=>j.id)).toEqual([]);
  expect(published.filter(j=>j.requirements.length).map(j=>j.id).sort()).toEqual([
    'gp-215279473778492954','gp-217493866691953940','gp-218613458583683283','gp-219653644818055911'
  ]);
  for(const j of published)expect(j).toMatchObject({reviewNote:note});
});

it('旧版本有提示和真实硬条件时只引用原文，缺口仍可判，不能改写旧快照',()=>{
  const copy=structuredClone(welder);
  const view=option(welder);
  expect(view.quotes).toEqual(['2027届大学专科及以上学历毕业生']);
  expect(view.checks?.({})).toMatchObject([{status:'待核实',priority:'hard'}]);
  expect(view.keywords).toMatchObject([{term:'2027届大学专科及以上学历毕业生',source:welder.sourceUrl}]);
  const bachelor=option(verifiedBoardJobs.find(j=>j.id==='gp-218613458583683283')!);
  expect(bachelor.checks?.({education:{value:'college',source:'self'}})).toMatchObject([
    {label:'全日制大学本科及以上学历',status:'明确缺口',priority:'hard'}
  ]);
  expect(welder).toEqual(copy);
  expect(welder.requirements.some(r=>r.quote===note)).toBe(true);
});

it('V4 服务端按版本冻结完整条件，既有申请再次更新时仍保留旧条款',()=>{
  const state:PrivateState={records:{},consents:{transfer:false,operations:false,school:false,calibration:false},roles:[],opportunities:[]};
  const data={jobId:welder.id,version:welder.version,batch:welder.batch,careerId:'welder',title:'焊工',stage:'已投递',origin:'internal',terms:{quotes:[note]}};
  const first=applyCommand('career',{type:'application.save',data},state,'record',undefined,date);
  expect(first.entry?.data.applicationSnapshot).toMatchObject({provenance:'published-job-revision',terms:{
    reviewNote:note,requirements:[{quote:'2027届大学专科及以上学历毕业生',conditions:[
      {key:'education',operator:'atLeast',value:'college'},{key:'cohort',operator:'equals',value:2027}
    ]}]
  }});
  const previous=structuredClone(first.records);
  const frozen={provenance:'published-job-revision',terms:structuredClone(welder)};
  previous.application![0]!.data.applicationSnapshot=structuredClone(frozen);
  const update=applyCommand('career',{type:'application.save',data:{...data,stage:'面试'}},{...state,records:previous},'record',undefined,date);
  expect(update.entry?.data.applicationSnapshot).toEqual(frozen);
});

it('岗位、批次或版本不同的记录不继承这次逐岗复核的额外条件',()=>{
  for(const change of [{id:'another-job'},{batch:'另一批次'},{version:'另一版本'}]){
    expect(option({...welder,...change}).inputs?.map(i=>i.key)).toEqual(['education']);
  }
});

it('无机器条件的确切原句仍保留，来源摘要仍可核对但不能冒充原句',()=>{
  const base=historical.requirements[0]!;
  const genuine='需具备设备点检经验';
  const summary='来源条款摘要 · 熟悉 PLC 技术';
  const j={...historical,requirements:[base,{...base,id:'duty',quote:genuine},{...base,id:'overview',quote:summary}]};
  const view=option(j);
  expect(view.quotes).toEqual([genuine]);
  expect(view.keywords).toMatchObject([{term:'设备点检',quote:genuine,source:j.sourceUrl}]);
  expect(view.checks?.({}).map(r=>r.label)).toEqual([genuine,summary]);
  expect(option({...j,sourceUrl:''}).quotes).toEqual([]);
  expect(option({...j,sourceUrl:''}).keywords).toEqual([]);
  const edited=option({...j,requirements:[{...base,origin:'editorial',quote:'请另外核对岗位说明。'}]});
  expect(edited).toMatchObject({reviewNote:'请另外核对岗位说明。',quotes:[],keywords:[]});
  expect(edited.checks?.({})).toEqual([]);
});

it('V4 无原文时单列核对提示，不能从旧条件索引生成简历，投递快照不混入编辑文字',async()=>{
  const screen=jobsScreen(),saved:Record<string,unknown>[]=[];
  const c={owner:'student',view:{careerId:'embedded-software'},features:{recommendations:false,transfer:false},
    work:{career:{records:{}}},svc:{atlas:catalog,...reads(historical),now:()=>new Date(date),id:()=>'one'},
    render(){},write:async(_:string,cmd:Record<string,unknown>)=>{saved.push(cmd);return true;}} as unknown as FormContext;
  await screen.click!(c,'choose-job',JSON.stringify([historical.id,historical.batch,historical.version]));
  const html=screen.render(c);
  expect(html).toContain('核对提示');
  expect(html).toContain(note);
  expect(html).not.toContain('关键词原文');
  expect(html).not.toContain('name="quote"');
  const f=new FormData();f.set('quote','0');
  await expect(screen.submit!(c,'resume-preview',f)).rejects.toThrow(/请先勾选/);
  const application=new FormData();application.set('stage','待投递');
  await screen.submit!(c,'job-apply',application);
  expect(saved).toMatchObject([{data:{terms:{quotes:[]}}}]);
});

it('业务检查审计所有可见届别，不能把编辑提示误报为岗位关键词',()=>{
  const result=auditJobs(date);
  expect(result.issues).toEqual([]);
  expect(result.metrics).toMatchObject({reviewedRows:175,withoutCriteria:171,editorialKeywords:0});
  const gaps=result.gaps.join(' ');
  expect(gaps).toContain('可浏览岗位');
  expect(gaps).not.toMatch(/在招列表|在招汇总|在招记录/);
  expect(gaps).toContain('期限未知 '+result.metrics!.boardUnknown+' 条和招满即止 '+result.metrics!.boardRolling+' 条');
});

it('模拟公开目录回流历史模板，业务审计能检出污染',()=>{
  const target=atlas.atlasJobs.find(j=>j.id===historical.id)!;
  const clean=target.requirements;
  try{
    target.requirements=[...clean,structuredClone(historical.requirements.find(r=>r.quote===note)!)];
    expect(auditJobs(date).metrics?.editorialKeywords).toBe(1);
  }finally{target.requirements=clean;}
});
