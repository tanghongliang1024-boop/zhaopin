import {mountJourney} from '../../../src/modules/journey-ui-v4';
import type {Career,Entry,Fields,Workspace} from '../../../src/modules/journey-ui-v4/contracts';
const career:Career={id:'school-teacher',name:'中小学教师',group:'教育',duty:'面向学生开展语文教学',requirement:'教学设计',evidence:'测试试讲材料',sourceUrl:'https://example.org/teacher',qualification:'按公告核对',industry:'教育',aiSupport:'资料整理',onsite:'课堂教学',directions:[{id:'junior-chinese',name:'初中语文'},{id:'primary-chinese',name:'小学语文'}],tasks:[{id:'teacher:lesson',phase:'foundation',action:'撰写语文教案',deliverable:'一份带学习目标的教案'}]};
let owner='',listener=()=>{};const calls:Record<string,unknown>[]=[];
const domains=new Map<string,Workspace>();const state=(d:string)=>{const key=owner+d;if(!domains.has(key))domains.set(key,{revision:0,records:{},consents:{},roles:[],opportunities:[],notifications:[]});return domains.get(key)!;};
const harness={login(id:string){owner=id;listener();},calls};
Object.assign(window,{journeyTest:harness});
mountJourney(document.getElementById('journey')!,{
  account:{ready:async()=>{},user:()=>owner?{id:owner}:null,subscribe(fn){listener=()=>fn(owner?{id:owner}:null);return ()=>{listener=()=>{};};},login:()=>harness.login('student-A'),rpc:async envelope=>{
    calls.push(structuredClone(envelope));const d=String(envelope.domain);const w=state(d);
    if(envelope.op==='read')return structuredClone(w);
    if(envelope.op!=='mutate')throw Error('unexpected test operation');
    if(envelope.expectedRevision!==w.revision)throw Error('版本冲突');const cmd=envelope.command as {type:string;id?:string;data?:Fields};
    const group=cmd.type.split('.')[0]!;w.revision++;
    if(cmd.type==='study.enter')return structuredClone(w);
    const row:Entry={id:cmd.id??'fixture-singleton',version:w.revision,data:structuredClone(cmd.data??{})};(w.records[group]??=[]).unshift(row);return structuredClone(w);
  }},
  atlas:{version:'fixture-v1',careers:[career],cities:[{code:'430100',name:'长沙',province:'湖南',industry:'测试',asOf:'2026-12-01',sourceUrl:'https://example.org/city',supply:'待核实',salary:'待核实',competition:'待核实',flow:'待核实'}],majors:[],sources:[],exploreMajor:()=>({state:'pending',matches:[]})},
  now:()=>new Date('2026-12-03T08:00:00Z'),id:()=>crypto.randomUUID(),
  admissions:async()=>[{id:'uni-1',schoolName:'合成学校甲',majorName:'汉语言文学',category:'普通',level:'本科',subjectRequirements:'未指定选科限额',sourceUrl:'https://example.org/admission',qualification:'eligible',band:{label:'无法分层',years:[],hits:null},reason:'测试材料'}],
  jobs:()=>({items:[],coverage:'unreviewed',reason:'尚未盘点'})
});
