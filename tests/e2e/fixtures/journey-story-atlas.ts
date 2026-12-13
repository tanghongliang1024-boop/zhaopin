// Test-only public records. The same module is compiled into the browser and the isolated Worker.
import * as original from '../../../src/modules/career-atlas-v4/index';
import {selectJobs,type Job,type Query,type Requirement} from '../../../src/modules/graduation';
export * from '../../../src/modules/career-atlas-v4/index';
declare const STORY_REVISION: number;
const publisher='https://employer.example.test';
const rule=(key:string,quote:string,value:string|number|boolean|string[],when:'application'|'onboarding'='application',openList=false):Requirement=>({
  id:key,quote,when,priority:'hard',mode:'all',conditions:[{key,value,operator:Array.isArray(value)?'oneOf':'equals',...(openList?{openList}: {})}]
});
const cert=(when:'application'|'onboarding')=>rule('license',when==='application'?'报名须持有效作业证':'入职前需补有效作业证',true,when);
function job(id:string,title:string,careerId:string,requirements:Requirement[],v=1):Job{
  return {id,title,batch:'合成2030批',company:'合成招聘单位',version:'v'+v,versionAt:'2025-01-0'+v+'T00:00:00+08:00',
    opensAt:'2025-01-01',closesAt:'2099-02-01',verifiedAt:'2025-01-03',dateOffset:'+08:00',
    sourceUrl:publisher+'/'+id,kind:'graduate',careerIds:[careerId],cohorts:[2030],regionCodes:['430100'],location:'长沙实际工作地',
    requirements,education:'见逐项条件',major:requirements.find(r=>r.id==='major')?.quote??'未列明',
    experience:'未列明',salary:'面议',shift:careerId==='electrical-automation'?'带教轮班':'未列明',
    certificate:careerId==='content-editor'?'教师资格未列明':requirements.filter(r=>['teacherCert','license','mandarin'].includes(r.id)).map(r=>r.quote).join('；'),
    timingEvidence:'合成公告明确列出本批报名期'};}
const apprentice=(v:number)=>job('story-apprentice','2030 带教运维助理','electrical-automation',
  [rule('major','接受电气自动化技术',['电气自动化技术']),cert('onboarding'),rule('shift',v===1?'带教轮班，双人交接':'调整后轮班，交接记录由班长复核',true)],v);
const examples=[apprentice(1),job('story-independent','2030 独立值守岗','electrical-automation',[cert('application'),rule('authorization','独立值守须有单位授权',true)]),
  {...job('story-teacher','2030 初中语文教师','school-teacher',[
    rule('teacherCert','报名须持对应学段语文教师资格',true),
    rule('mandarin','报名须提供普通话二级甲等证明',true),
    rule('major','2030 批专业目录按本批附件，非唯一映射须向招考单位核对',['汉语言文学'],'application',true)
  ]),batch:'合成事业单位 2030 批 · 岗位代码 HN2030-07',timingEvidence:'2030 年报名 4 月 10 日，笔试 5 月 12 日，面试 6 月 3 日'},
  job('story-editor','2030 企业内容编辑','content-editor',[rule('major','企业接受中文、新闻或编辑出版相关专业',['汉语言文学','新闻学','编辑出版学']),rule('work','本人可提交已完成的改稿作品',true)]),
  ...(STORY_REVISION===2?[apprentice(2)]:[])];
export const atlasJobs=[...original.atlasJobs,...examples];
export function queryAtlasJobs(query:Query){return selectJobs(query,{jobs:atlasJobs,careers:[...original.careers],cells:original.coverageCells,regions:original.nationalRegions,version:'synthetic-stories',asOf:'2025-01-03'});}
const common={careerId:'school-teacher',regionCode:'430100',status:'reference' as const,publisher:'合成教育发布单位',publishedAt:'2025-01-01',asOf:'2025-01-01',scope:'仅供隔离验收',majorCode:'050101'};
export const pilotSources=[...original.pilotSources,
  ...['甲','乙'].map(s=>({...common,id:'reference-'+s,kind:'school' as const,school:'合成师范'+s+'校',title:'语文培养方案',sourceUrl:publisher+'/school-'+s,excerpt:'合成培养方案含语文教学课程'})),
  {...common,id:'valid-cert-a',kind:'certificate' as const,title:'甲校汉语言文学中学教育认证',school:'合成师范甲校',sourceUrl:publisher+'/certificate-a',validFrom:'2025-08',validThrough:'2027-07',excerpt:'合成中学教育师范认证，在入学年有效'},
  {...common,id:'teacher-city',kind:'city' as const,title:'长沙语文教师岗位样本',sourceUrl:publisher+'/local-teacher',excerpt:'合成学校资料覆盖该市'},
];
