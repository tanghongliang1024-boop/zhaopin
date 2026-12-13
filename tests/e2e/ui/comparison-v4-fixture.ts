import {mountJourney} from '../../../src/modules/journey-ui-v4';
import {publicMarket,publicReads} from '../../../src/modules/journey-ui-v4/application/public-services';
import type {Atlas, AdmissionOption} from '../../../src/modules/journey-ui-v4/contracts';
import {selectJobs,type Coverage,type Job,type Query} from '../../../src/modules/graduation';
import type {MarketPosting} from '../../../src/modules/journey-match-v4';

const date='2026-12-09', at=date+'T10:00:00+08:00', source='https://example.org/comparison';
const career={id:'electrical-automation',name:'电气自动化',group:'工业',duty:'电气',requirement:'设备点检',evidence:'点检单',sourceUrl:source,
  qualification:'按公告核对',industry:'能源',aiSupport:'文档',onsite:'交接',directions:[],tasks:[]};
const cities=['长沙','武汉','已查城','部分城','未查城','异常城'].map((name,i)=>({
  code:String(i+1),name,province:'合成省',industry:'测试产业',asOf:date,sourceUrl:source,supply:'待核实',salary:'待核实',competition:'待核实',flow:'待核实'}));
const atlas:Atlas={version:'comparison',careers:[career],cities,majors:[],sources:[],exploreMajor:()=>({state:'pending',matches:[]})};
const job:Job={id:'shared',batch:'2027校招',title:'两城联合岗位',company:'合成单位',location:'长沙、武汉',
  version:'v1',versionAt:at,verifiedAt:at,opensAt:at,closesAt:'2027-01-01T00:00:00+08:00',kind:'graduate',cohorts:[2027],
  careerIds:[career.id],regionCodes:['1','2'],salary:'面议',sourceUrl:source,timingEvidence:'合成公告报名中',
  education:'本科',major:'电气',experience:'',certificate:'',shift:'',requirements:[]};
const coverage:Coverage[]=['partial','partial','complete','partial','unreviewed','unavailable'];
const query=(input:Query)=>selectJobs(input,{version:'comparison',asOf:date,regions:cities,careers:[career],jobs:[job],
  cells:coverage.map((state,i)=>({careerId:career.id,regionCode:String(i+1),cohort:2027,asOf:date,state,reason:'合成清单',
    sourceUrls:state==='unreviewed'||state==='unavailable'?[]:[source]}))});
const marketRows:MarketPosting[]=[{id:job.id,batch:job.batch,employer:job.company,careerIds:job.careerIds,cityCodes:job.regionCodes,cohort:2027,
  observedAt:at,source:job.sourceUrl,open:true,pay:null,competition:{applications:18,period:'2026秋',source}}];
const evidence=(o:AdmissionOption)=>{
  const item=(label:string,points:number|null)=>[{label,points,weight:100,source:source+'/'+o.id}];
  return {P:item('岗位能力',80),C:item('城市供给',o.id==='short'?null:60),S:item('专业培养',90),R:item('已核风险',70)};
};
mountJourney(document.getElementById('journey')!,{
  atlas,...publicReads(atlas,query,evidence),
  market:publicMarket(()=>marketRows,query),
  account:{user:()=>null,ready:async()=>{},subscribe:()=>()=>{},login:()=>{},rpc:async()=>{throw Error('unexpected access')}},
  now:()=>new Date('2026-12-12T12:00:00+08:00'),id:()=>crypto.randomUUID(),
  policy:async()=>({admissions:null,study:null,career:null}),features:async()=>({recommendations:true,transfer:true,notifications:true,schoolReports:true})
});
