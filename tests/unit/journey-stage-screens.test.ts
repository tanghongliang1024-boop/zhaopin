import {expect,it} from 'vitest';
import * as catalog from '../../src/modules/career-atlas-v4';
import {publicReads} from '../../src/modules/journey-ui-v4/application/public-services';
import {studyScreen} from '../../src/modules/journey-ui-v4/web/study';
import {jobsScreen} from '../../src/modules/journey-ui-v4/web/jobs';
import type {FormContext} from '../../src/modules/journey-ui-v4/web/controller';
import type {Atlas} from '../../src/modules/journey-ui-v4/contracts';
import type {Job} from '../../src/modules/graduation';

const career='electrical-automation', region='430100';
const atlas:Atlas={version:catalog.atlasVersion,careers:catalog.careers,cities:catalog.cities,majors:catalog.majors,sources:catalog.pilotSources,exploreMajor:catalog.exploreMajor};
const job:Job={id:'example',batch:'b',version:'1',versionAt:'2026-01-01',verifiedAt:'2026-01-01',careerIds:[career],title:'合成实训岗',company:'合成企业',location:'长沙',regionCodes:[region],kind:'graduate',cohorts:[2027],sourceUrl:'https://example.test/job',timingEvidence:'合成公告',requirements:[{id:'skill',quote:'本人能绘制电气图',when:'application',priority:'hard',mode:'all',conditions:[{key:'drawing',value:true,operator:'equals'}]}],education:'',major:'',experience:'',certificate:'',shift:'',salary:''};
const term='2026秋', target={careerId:career,directionId:'',term};
const task=atlas.careers.find(c=>c.id===career)!.tasks[0]!;
function form(rows:Record<string,string>){const f=new FormData();for(const [key,val] of Object.entries(rows))f.set(key,val);return f;}
function context():FormContext {
  return {owner:'synthetic',view:{careerId:career},features:{recommendations:true,transfer:false,notifications:false,schoolReports:false},
    policy:{admissions:null,study:{id:'s',phase:'study',ruleVersion:'独立教学规则',weights:{P:10,C:20,S:50,R:20}},career:{id:'j',phase:'career',ruleVersion:'独立求职规则',weights:{P:35,C:10,S:20,R:35}}},
    work:{career:{revision:0,consents:{},roles:[],opportunities:[],notifications:[],records:{
      profile:[{id:'p',version:1,data:{...target,phase:task.phase,region,education:'college',school:'湖南机电职业技术学院',major:'电气自动化技术'}}],
      plan:[{id:'t',version:1,data:{...target,taskId:task.id,status:'done',dueDate:'2026-12-03'}}],
      evidence:[{id:'e',version:1,data:{...target,taskId:task.id,title:'试接线',contribution:'本人绘制图'}}]
    }}},svc:{atlas,now:()=>new Date('2026-12-04T00:00:00Z'),...publicReads(atlas,()=>({
      items:[{job,status:'open',eligible:true}],openCount:1,coverage:'partial',asOf:'2026-12-04',catalogVersion:'test',coverageReason:'合成数据',searchUrl:job.sourceUrl,coverageSources:[],lastCheckedAt:null
    }))},askLogin:()=>'',render:()=>{},say:()=>{}} as unknown as FormContext;
}

it('shows the published study weights, stage evidence and unknowns in the student study screen',()=>{
  const c=context(),screen=studyScreen();
  let html=screen.render(c);
  expect(html).toContain('独立教学规则');
  expect(html).toContain('<dt>匹配总分</dt><dd>92.5</dd>');
  c.work.career!.records.evidence![0]!.data.directionId='other';
  html=screen.render(c);
  expect(html).toContain('资料不足，暂无总分');expect(html).not.toContain('92.5');
  c.features.recommendations=false;
  expect(screen.render(c)).not.toContain('独立教学规则');
});
it('uses current job terms, manual answers, city and career policy without reading the ungranted school profile',async()=>{
  const c=context(),screen=jobsScreen();screen.change!(c,'job-city',region);
  await screen.click!(c,'choose-job',JSON.stringify([job.id,job.batch,job.version]));
  expect(screen.render(c)).toContain('独立求职规则');
  expect(screen.render(c)).toContain('资料不足，暂无总分');
  await screen.submit!(c,'requirements',form({'fact-drawing':'true'}));
  expect(screen.render(c)).toContain('资料不足，暂无总分');
  await screen.submit!(c,'requirements',form({'fact-drawing':'true','fact-school':'湖南机电职业技术学院','fact-major':'电气自动化技术','fact-education':'college'}));
  expect(screen.render(c)).toContain('<dt>匹配总分</dt><dd>97</dd>');
  await screen.submit!(c,'requirements',form({'fact-drawing':'false','fact-school':'湖南机电职业技术学院','fact-major':'电气自动化技术','fact-education':'college'}));
  expect(screen.render(c)).toContain('不满足本批报名条件');
  c.features.recommendations=false;
  expect(screen.render(c)).not.toContain('独立求职规则');
});
it('changes weights without manufacturing missing evidence and rejects invalid study deadlines',async()=>{
  const c=context(),screen=studyScreen();
  await screen.submit!(c,'stage-weights',form({mode:'custom',P:'0',C:'0',S:'100',R:'0'}));
  expect(screen.render(c)).toContain('<dt>匹配总分</dt><dd>85</dd>');
  await screen.submit!(c,'stage-weights',form({mode:'stage'}));
  Object.assign(c.work.career!.records.plan![0]!.data,{status:'doing',dueDate:'2026-13-44'});
  expect(screen.render(c)).toContain('<dt>匹配总分</dt><dd>资料不足，暂无总分</dd>');
});
it('keeps the saved study score identifiable and never shows it under an unsaved alternative career',()=>{
  const c=context(),screen=studyScreen();
  expect(screen.render(c)).toContain('已保存目标：电气自动化');
  expect(screen.render(c)).toContain('2026秋 · 画像版本 1');
  screen.change!(c,'study-career','school-teacher');
  expect(screen.render(c)).not.toContain('<dt>匹配总分</dt><dd>92.5</dd>');
  expect(screen.render(c)).toContain('保存新目标后可查看对应的准备度');
});
