import {verifiedBoardJobs} from './board-mapping';
import {jobs as previousJobs,jobWithSourceTerms} from '../graduation';
import type {Job,Requirement} from '../graduation';
import type {PilotSource} from './types';
import raw from './data/pilots.json';
import {fieldDeployment} from './linked-direction';

const sources:readonly PilotSource[]=raw as PilotSource[];
function source(id:string) {
  const s=sources.find(s=>s.id===id);
  if(!s?.batch||!s.employer||!s.opensAt||!s.closesAt)throw new Error('公开招聘缺少批次或日期：'+id);
  return {id:s.id,batch:s.batch,title:s.title,company:s.employer,version:'2026-12-03.1',
    versionAt:'2026-12-03T00:00:00+08:00',verifiedAt:'2026-12-03',
    location:'湖南省长沙市',regionCodes:[s.regionCode],sourceUrl:s.sourceUrl,careerIds:[s.careerId],
    opensAt:s.opensAt,closesAt:s.closesAt,dateOffset:'+08:00',kind:'graduate' as const,
    timingEvidence:s.fieldLocator+'；网申日期取自该批公告。',experience:'未列明',salary:'未列明',shift:'未列明'};
}
function condition(id:string,quote:string,rule:Requirement['conditions'][number]):Requirement {
  return {id,quote,priority:'hard',when:'application',mode:'all',conditions:[rule]};
}
const engineering:Job={...source('cmie-cs-automation-2027'),cohorts:[2027],
  education:'本科及以上',major:'自动化、电气工程及其自动化、控制工程',certificate:'未列明',
  requirements:[
    condition('education','本科及以上',{key:'education',operator:'atLeast',value:'bachelor'}),
    condition('major','自动化、电气工程及其自动化、控制工程',{key:'major',operator:'oneOf',value:['自动化','电气工程及其自动化','控制工程']}),
    condition('cohort','2027届校园招聘',{key:'cohort',operator:'equals',value:2027})
  ]};
const teacher:Job={...source('cs-yali-chinese-62024'),cohorts:[2023,2024,2025,2026],headcount:1,
  education:'研究生学历或硕士学位及以上。取得时间限2023-08-01至2026-07-31。',major:'毕业专业、教师资格学科或职称学科须与岗位相符，按该批附件核对。',
  certificate:'高级中学或中等职业学校教师资格',experience:'本次招聘过程中未落实编制内工作',
  requirements:[
    condition('teacher-certificate','具有高级中学或中等职业学校教师资格',{key:'teacher-certificate',operator:'oneOf',value:['高级中学','中等职业学校']}),
    condition('award-period','查本次研究生学历或硕士学位及以上的取得日期和原件',{key:'award-period-62024',operator:'equals',value:true}),
    condition('employment','招聘过程中未落实编制内工作',{key:'no-public-post-62024',operator:'equals',value:true}),
    condition('subject','毕业专业、教师资格学科、职称学科按本批岗位适配',{key:'subject-62024',operator:'equals',value:true})
  ]};
export const pilotJobs:readonly Job[]=[engineering,teacher];
// Keep v3 database terms intact. The public track is a property of this published
// position, independent of whether the directory attachment can be read.
const publishedPilots:Job[]=[engineering,{...teacher,recruitmentTrack:'public-recruitment'}];
export const atlasJobs:Job[]=[...previousJobs.map(job=>job.careerIds.includes(fieldDeployment.id)?
  {...job,careerIds:[...new Set([...job.careerIds,fieldDeployment.parent])]}:job),...publishedPilots,...verifiedBoardJobs].map(jobWithSourceTerms);
