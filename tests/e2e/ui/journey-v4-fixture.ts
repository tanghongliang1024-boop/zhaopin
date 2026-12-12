import {scoreCandidate} from '../../../src/modules/journey-match-v4';
import {mountJourney} from '../../../src/modules/journey-ui-v4';
import type {Career,Entry,Fields,Workspace} from '../../../src/modules/journey-ui-v4/contracts';
const career:Career={id:'school-teacher',name:'中小学教师',group:'教育',duty:'面向学生开展语文教学',requirement:'教学设计',evidence:'测试试讲材料',sourceUrl:'https://example.org/teacher',qualification:'按公告核对',industry:'教育',aiSupport:'资料整理',onsite:'课堂教学',directions:[{id:'junior-chinese',name:'初中语文'},{id:'primary-chinese',name:'小学语文'}],tasks:[{id:'teacher:lesson',phase:'foundation',action:'撰写语文教案',deliverable:'一份带学习目标的教案'}]};
let owner='',listener=()=>{};const calls:Record<string,unknown>[]=[];
const domains=new Map<string,Workspace>();const state=(d:string)=>{const key=owner+d;if(!domains.has(key))domains.set(key,{revision:0,records:owner==='student-B'&&d==='career'?{profile:[{id:'profile-B',version:3,data:{careerId:'electrical-automation',careerIds:['electrical-automation'],directionId:'power',major:'电气自动化技术',term:'春季',evidenceRefs:[{id:'ev-B',version:1}]}}],evidence:[{id:'ev-B',version:1,data:{careerId:'electrical-automation',directionId:'power',title:'B的跟岗工单',contribution:'记录监测表'}}]}:{},consents:{},roles:[],opportunities:[],notifications:[]});return domains.get(key)!;};
const electrical:Career={...career,id:'electrical-automation',name:'电气自动化',sourceUrl:'https://example.org/power',duty:'有带教的供电巡检',evidence:'去标识的随岗工单',directions:[{id:'power',name:'变配电'}],tasks:[{id:'power:draw',phase:'foundation',action:'阅读供电图纸',deliverable:'标注教学图'}]};
let studyRelease:(()=>void)|undefined;let paused:Promise<void>|undefined;
const searches:{owner:string;major:string}[]=[];
const harness={searches,pauseStudy(){paused=new Promise(resolve=>{studyRelease=resolve;});},releaseStudy(){studyRelease?.();paused=undefined;},login(id:string){owner=id;listener();},calls};
function seedPrimary(legacy:boolean){
  owner=legacy?'legacy-primary':'frozen-primary';
  state('career').records={
    primary:[{id:'primary',version:1,data:legacy?{applicationId:'app'}:{applicationId:'app',applicationVersion:2,careerId:'school-teacher',directionId:'junior-chinese',jobId:'t-2026',jobVersion:'条款原版',batch:'2026届',title:'确认时语文教师'}}],
    application:[{id:'app',version:9,data:{stage:'面试',title:'现行条款标题'}},{id:'waiting',version:3,data:{stage:'待投递',title:'尚未投递'}},{id:'waiting',version:1,data:{stage:'已投递',title:'已退回的旧版'}},{id:'bad',version:1,data:{stage:'不明进度',title:'不明进度'}}]
  };listener();
}
Object.assign(window,{journeyTest:{...harness,seedPrimary}});
mountJourney(document.getElementById('journey')!,{
  policy:async()=>({admissions:null,study:null,career:null}),features:async()=>(window as unknown as {testJourneyFeatures?:{recommendations:boolean;transfer:boolean;notifications:boolean;schoolReports:boolean}}).testJourneyFeatures??{recommendations:true,transfer:true,notifications:true,schoolReports:true},
  account:{ready:async()=>{},user:()=>owner?{id:owner}:null,subscribe(fn){listener=()=>fn(owner?{id:owner}:null);return ()=>{listener=()=>{};};},login:()=>harness.login('student-A'),rpc:async envelope=>{
    calls.push(structuredClone(envelope));const d=String(envelope.domain);const w=state(d);
    if(envelope.op==='read'){w.roles=owner==='counselor'?[{role:'counselor',scope:'合成学校/一班'}]:[];return structuredClone(w);}
    if(envelope.op==='report')return {period:'2026-10',groups:[{metric:'reportedEmployment',status:'suppressed',numerator:2,denominator:4}],flows:{cohort:2030,scope:'合成学校/一班',status:'suppressed',total:7,unknown:3,rows:[{major:'不可见',career:'不应披露的职业',region:'长沙',count:2}]}};
    if(envelope.op!=='mutate')throw Error('unexpected test operation');
    if(envelope.expectedRevision!==w.revision)throw Error('版本冲突');const cmd=envelope.command as {type:string;id?:string;data?:Fields};
    const group=cmd.type.split('.')[0]!;w.revision++;
    if(cmd.type==='study.enter'){if(paused)await paused;return structuredClone(w);}
    if(cmd.type==='growth.use'){w.records.jobGrowth=[{id:'grant',version:1,data:{...cmd.data,evidence:[{id:'ev-B',version:1,title:'B的跟岗工单',contribution:'记录监测表'}]}}];return structuredClone(w);}if(cmd.type==='growth.revoke'){w.records.jobGrowth=[];return structuredClone(w);}
    const row:Entry={id:cmd.id??'fixture-singleton',version:w.revision,data:structuredClone(cmd.data??{})};(w.records[group]??=[]).unshift(row);return structuredClone(w);
  }},
  atlas:{version:'fixture-v1',careers:[career,electrical],cities:[{code:'430100',name:'长沙',province:'湖南',industry:'测试',asOf:'2026-12-01',sourceUrl:'https://example.org/city',supply:'待核实',salary:'待核实',competition:'待核实',flow:'待核实'}],majors:[],sources:[],exploreMajor:()=>({state:'pending',matches:[]})},
  now:()=>new Date('2026-12-03T08:00:00Z'),id:()=>crypto.randomUUID(),
  match:(o,draft)=>{
    const item=(points:number|null)=>[{label:'合成资料',source:o.sourceUrl,points,weight:100}];
    return scoreCandidate({weights:draft.weights,evidence:{P:item(80),C:item(o.id==='missing'?null:60),S:item(90),R:item(70)},
      gates:[{label:'选科',state:o.qualification==='eligible'?'met':'unknown',source:o.sourceUrl}]});
  },
  admissions:async input=>{searches.push({owner,major:input.majorQuery});return ['missing','uni-2','uni-1'].map(id=>({id,schoolName:id==='missing'?'合成缺资料学校':id==='uni-2'?'合成学校乙':'合成学校甲',majorName:'汉语言文学',category:'普通',level:'本科',subjectRequirements:'未指定选科限额',sourceUrl:'https://example.org/admission',qualification:'eligible',band:{label:'无法分层',years:[],hits:null},reason:'测试材料'} as const));},
  jobs:id=>({items:id==='electrical-automation'?Array.from({length:49},(_,i)=>({id:'power-job-'+i,batch:'模拟2030',version:'条款初版',title:'合成供配电助理 '+(i+1),company:'模拟机房',location:'长沙',sourceUrl:'https://example.org/jobs/'+i,salary:'面议',shift:'带教轮班',major:'电气自动化',certificate:'上岗条件以原文为准',status:'模拟开放',quotes:['跟岗实习可以提交工单'],careerId:id})):[],coverage:'partial',reason:'岗位盘点未完成'})
});
