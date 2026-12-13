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

it('compares named directions in their own career, retaining evidence versions and checking new practice against its source',async()=>{
  const c=context(),screen=studyScreen(),records=c.work.career!.records;
  const school={careerId:'school-teacher',term:'2027春',directionId:'junior-chinese'};
  records.profile=[
    {id:'p',version:2,data:{...school,directionId:'primary-chinese',term:'2027秋',evidenceRefs:[]}},
    {id:'p',version:1,data:{...school,evidenceRefs:[{id:'e',version:1}]}}
  ];
  records.evidence=[
    {id:'e',version:2,data:{...school,title:'第二版教案'}},
    {id:'e',version:1,data:{...school,title:'旧版课例'}}
  ];
  await screen.submit!(c,'history-compare',form({before:'p@1',after:'p@2'}));
  const comparison=()=>screen.render(c).split('版本 1 → 2').at(-1)!.split('机会与提醒')[0]!;
  expect(comparison()).toContain('初中语文 → 小学语文');
  expect(comparison()).toContain('旧版课例');
  expect(comparison()).not.toContain('第二版教案');
  expect(comparison()).toContain('教案、试讲记录与修改说明');
  expect(comparison()).toContain('跟岗观察真实课堂并匿名整理反馈');
  expect(comparison()).toContain('目标方向依据');
  expect(comparison()).toContain('待核实');
  records.evidence=[];
  expect(comparison()).not.toContain('旧版课例');
  expect(comparison()).toContain('原引用已撤回');
});
it('does not reuse an old direction id from a different career or treat unverified material as transferable',async()=>{
  const c=context(),screen=studyScreen();
  c.work.career!.records.profile=[
    {id:'p',version:2,data:{careerId:'storage-station',directionId:'',term:'秋'}},
    {id:'p',version:1,data:{careerId:'electrical-automation',directionId:'junior-chinese',term:'春'}}
  ];
  await screen.submit!(c,'history-compare',form({before:'p@1',after:'p@2'}));
  const panel=screen.render(c).split('版本 1 → 2').at(-1)!.split('机会与提醒')[0]!;
  expect(panel).not.toContain('初中语文');
  expect(panel).toContain('方向待核实');
  expect(panel).toContain('识读电气原理图并核对信号关系');
  expect(panel).toContain('观察电站带教巡检及许可条件');
  expect(panel).toContain('待核实');
});

it('removes a withdrawn history reference on refresh without a second compare click',async()=>{
  const c=context(),screen=studyScreen();
  c.work.career!.records.profile=[
    {id:'p',version:2,data:{...target,term:'秋',evidenceRefs:[]}},
    {id:'p',version:1,data:{...target,term:'春',evidenceRefs:[{id:'e',version:1}]}}
  ];
  await screen.submit!(c,'history-compare',form({before:'p@1',after:'p@2'}));
  expect(screen.render(c)).toContain('试接线（版本 1）');
  c.work.career!.records.evidence=[];
  expect(screen.render(c).includes('试接线')).toBe(false);
});

it('keeps the batch and published timing evidence visible for an open posting in its detail panel',async()=>{
  const c=context(),screen=jobsScreen();
  await screen.click!(c,'choose-job',JSON.stringify([job.id,job.batch,job.version]));
  const detail=screen.render(c).split('aria-label="所选岗位"')[1]!.split('</section>')[0]!;
  expect(detail).toContain('<dt>公告批次</dt><dd>b</dd>');
  expect(detail).toContain('合成公告');
});

it('compares offers with named cities and pay periods while leaving missing terms unresolved',()=>{
  const c=context(),screen=jobsScreen();
  c.work.career!.records.offer=[
    {id:'b',version:1,data:{title:'运维乙',region:'430200',salary:'120000元',salaryPeriod:'year',shift:'两班制',expiresAt:'2030-05-19',status:'pending'}},
    {id:'a',version:1,data:{title:'运维甲',region:'430100',salary:'9800元',salaryPeriod:'month',benefits:'通勤补贴',status:'accepted'}}
  ];
  const panel=screen.render(c).split('aria-label="录用比较"')[1]!.split('</section>')[0]!;
  const [b,a]=panel.split('</article>');
  for(const expected of ['运维乙','株洲','120000元 · 年包','两班制','2030-05-19','<dt>福利</dt><dd>未明确</dd>'])expect(b).toContain(expected);
  for(const expected of ['运维甲','长沙','9800元 · 月薪','通勤补贴','<dt>班次</dt><dd>未明确</dd>','<dt>有效期</dt><dd>未明确</dd>'])expect(a).toContain(expected);
  expect(c.work.career!.records.outcome).toBeUndefined();
});

const schoolEvidence={
  'primary-chinese':{name:'小学语文',title:'小学语文教育专业教学标准（高等职业教育专科）',url:'https://www.moe.gov.cn/jyb_xwfb/moe_2082/siju/zyjyycrjys/zyjygjjxbztx/17zt06_bznr/bznr_zyjyzyjxbz/gdzyjy_zk/zk_jyytydl/jyytydl_jyl/202502/P020250207551935185111.pdf#page=1'},
  'junior-chinese':{name:'初中语文',title:'303-《语文学科知识与教学能力》（初级中学）',url:'https://ntce.neea.edu.cn/html1/report/1508/345-1.htm'}
} as const;
async function compareTeacher(from:string,to:string){
  const c=context(),screen=studyScreen();
  c.work.career!.records.profile=[
    {id:'p',version:2,data:{careerId:'school-teacher',directionId:to,term:'秋'}},
    {id:'p',version:1,data:{careerId:'school-teacher',directionId:from,term:'春'}}
  ];
  await screen.submit!(c,'history-compare',form({before:'p@1',after:'p@2'}));
  return screen.render(c).split('版本 1 → 2')[1]!.split('机会与提醒')[0]!;
}
it.each([
  ['junior-chinese','primary-chinese'],
  ['primary-chinese','junior-chinese']
] as const)('A06/sources: matches each teaching stage, its actual reference and pending practice in %s → %s',async(from,to)=>{
  const panel=await compareTeacher(from,to);
  const first=schoolEvidence[from],next=schoolEvidence[to];
  expect(panel).toContain('href="'+first.url+'">原方向依据</a>');
  expect(panel).toContain('href="'+next.url+'">目标方向依据</a>');
  expect(panel).toContain(first.name+' · '+first.title);
  expect(panel).toContain(next.name+' · '+next.title);
  expect(panel).toContain('可参考原教案');
  expect(panel).toContain('待补实践');
  expect(panel).toContain(next.name+'课堂见习');
  expect(panel).not.toContain(first.name+'课堂见习');
  expect(panel).toContain('所需时间待核实');
});
it('A06/sources: an uncovered stage never borrows the elementary instruction standard',async()=>{
  const missing=await compareTeacher('junior-chinese','future-chinese');
  expect(missing).toContain('目标学段依据待核实');
  expect(missing).not.toContain('P020250207551935185111.pdf');
  expect(missing).not.toContain('>目标方向依据</a>');
  const blank=await compareTeacher('','primary-chinese');
  expect(blank).toContain('原学段依据待核实');
  expect(blank).not.toContain('>原方向依据</a>');
});

it('A06/sources: junior tasks distinguish the academic exam outline from a primary college standard',()=>{
  const c=context(),screen=studyScreen();
  c.work.career!.records.profile=[{id:'p',version:1,data:{careerId:'school-teacher',directionId:'junior-chinese',term:'秋'}}];
  const tasks=screen.render(c).split('aria-label="学期任务"')[1]!.split('历次已确认任务')[0]!;
  expect(tasks).toContain(schoolEvidence['junior-chinese'].url);
  expect(tasks).toContain(schoolEvidence['junior-chinese'].title);
  expect(tasks).not.toContain('P020250207551935185111.pdf');
});

it.each(['junior-chinese','primary-chinese','future-chinese'] as const)('A06/sources: study readiness cites the current %s stage for both task factors',directionId=>{
  const c=context(),screen=studyScreen();
  c.work.career!.records.profile=[{id:'p',version:1,data:{careerId:'school-teacher',directionId,term:'秋'}}];
  const details=screen.render(c).split('<h3>在校准备度</h3>')[1]!.split('</details>')[0]!;
  for(const [stage,source] of Object.entries(schoolEvidence)){
    expect(details.split('href="'+source.url+'">查阅依据</a>').length-1).toBe(stage===directionId?2:0);
  }
  if(directionId==='future-chinese')expect(details).toContain('学段依据待核实');
});

it('A04 shows the current notice and the original application directory separately, with no lookup from another batch',async()=>{
  const c=context(),screen=jobsScreen();
  const notice=catalog.pilotJobs.find(j=>j.id==='cs-yali-chinese-62024')!;
  c.view.careerId='school-teacher';
  c.svc.jobs=publicReads(atlas,()=>catalog.queryAtlasJobs({at:'2026-12-06T10:00:00Z',cohort:2026,careerId:'school-teacher'})).jobs;
  const sourceUrl='https://example.org/archive';
  c.work.career!.records.application=[{id:'old',version:2,data:{title:'测试申请',stage:'面试',
    sourceUrl:'https://example.org/changed',applicationSnapshot:{sourceUrl,provenance:'published-job-revision',
      recruitmentBasis:{jobCode:'6001',version:'v1',batch:'测试旧批次',publisher:'历史发布单位',professionalDirectory:'原附件甲',
        directoryUrl:'https://example.org/old.pdf',publishedAt:'2024-03-01'}}}}];
  const old=screen.render(c);
  expect(old).toContain('原附件甲');expect(old).toContain('https://example.org/old.pdf');
  expect(old).toContain('href="https://example.org/archive"');expect(old).not.toContain('https://example.org/changed');
  expect(old).not.toContain('附件5《学科专业目录汇编》');
  await screen.click!(c,'choose-job',JSON.stringify([notice.id,notice.batch,notice.version]));
  const both=screen.render(c);
  expect(both).toContain('附件5《学科专业目录汇编》');
  expect(both).toContain('<dt>公告批次</dt><dd>'+notice.batch+'</dd>');
  expect(both).toContain('网申日期取自该批公告。');
  expect(both).toContain('P020251016582919149494.pdf');
  expect(both).toContain('原附件甲');
  expect(both).toContain('测试旧批次');
});
