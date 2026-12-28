import type {Fact} from './simulation.ts';

type Citation={title:string;url:string};
type Supplement={
  id:string;name:string;group:string;seats:number;code:string;fee:string;
  notice?:string;sources:Citation[];
};
const whuCodes={title:'湖南专业代号辅助表（第三方）',url:'http://www.555edu.com/school-2066-1-140/1281520.html'};
const whuTuition={title:'湖南学费辅助表（第三方）',url:'https://www.gk100.com/read_816100249.htm'};
const whuRules={title:'武汉大学招生章程第 15、19、20、22 条',url:'https://www.eol.cn/news/dongtai/202606/t20260603_2740689.shtml'};
const whuSources=[whuCodes,whuTuition,whuRules];
// Supplemental fields only. These never create a plan, seat, group or qualification.
const whu:Supplement[]=[
  {id:'16',name:'大数据管理与应用',group:'107',seats:8,code:'031',fee:'4500',sources:whuSources},
  {id:'17',name:'经济学(数智经济与管理创新班)',group:'107',seats:2,code:'032',fee:'5850',sources:whuSources},
  {id:'18',name:'经济学类',group:'107',seats:10,code:'033',fee:'5850',sources:whuSources},
  {id:'15',name:'法学',group:'107',seats:2,code:'034',fee:'5850',sources:whuSources},
  {id:'74',name:'药学(中外合作办学)',group:'213',seats:2,code:'078',fee:'80000',
    notice:'色盲、色弱不予录取。仅录取明确填报本专业的考生。与新西兰奥克兰大学合作，3+1 培养。前 3 年每年 80000 元，第4年按奥克兰大学当年标准收费。入学后第一外语为英语。',
    sources:[whuCodes,whuRules,{title:'武汉大学 · 药学联合培养',url:'https://news.whu.edu.cn/info/1006/503077.htm'}]}
];
const industrial:Supplement={
  id:'scut-hn-26-048',group:'216',name:'工业设计（中外合作办学）',seats:5,code:'048',fee:'68000',
  notice:'与日本千叶大学合作，4+0 培养。仅录取填报本专业志愿的考生，入学后不可转专业。非英语语种考生慎报。',
  sources:[
    {title:'湖南专业代号辅助表（第三方）',url:'http://www.555edu.com/school-1512-1-140/1281083.html'},
    {title:'华南理工大学招生章程第 15、20、23 条',url:'https://admission.scut.edu.cn/2026/0528/c30767a628133/page.htm'},
    {title:'华南理工大学设计学院 · 工业设计',url:'https://www2.scut.edu.cn/design/gysjwzwhzbxw/list.htm'}
  ]
};

function verified(p:Fact){
  if(p.province!=='湖南'||p.year!==2026||p.category!=='物理类'||p.type!=='plan'||p.level!=='major')return;
  const match=(ref:Supplement)=>ref.group===p.groupCode&&ref.seats===p.planCount&&ref.name===p.majorName;
  if(p.schoolName==='武汉大学'&&p.schoolCode==='10486'&&p.batch==='本科批（普通）'&&p.sourceId==='root-whu-plan'&&
    p.admissionType===(p.groupCode==='213'?'中外合作办学':'普通类')&&p.subjectRequirements===(p.groupCode==='213'?'物理+化学':'物理'))
    return whu.find(r=>p.id==='whu-whu-plan-18-2026-da39a3-'+r.id&&match(r));
  if(p.schoolName==='华南理工大学'&&p.sourceId==='scut-hn-26'&&p.id===industrial.id&&match(industrial)&&
    p.batch==='本科批'&&p.subjectRequirements==='物理+化学'&&p.admissionType==='中外合作办学'&&p.majorCode===industrial.code)return industrial;
}
const durations:Record<string,string>={'三年':'3年','四年':'4年','五年':'5年','六年':'6年','八年':'8年'};

export function majorFacts(p:Fact){
  const ref=verified(p);
  const length=String(p.studyLength||p.duration||p.text?.match(/学制[：:\s]*([三四五六八3-8]年)/)?.[1]||(ref?'4年':'')).trim();
  const fee=String(p.tuition||'').trim();
  const code=String(p.applicationMajorCode||'').trim();
  const conflict=!!ref&&((!!fee&&fee!==ref.fee)||(!!code&&code!==ref.code));
  return {
    duration:durations[length]||length,fee:conflict?'':fee||ref?.fee||'',code:conflict?'':code||ref?.code||'',
    notice:conflict?'专业代号或收费资料有差异，请核对原表。':ref?.notice||p.notice||'',
    sources:ref?.sources??[],auxiliary:!!ref,conflict
  };
}
