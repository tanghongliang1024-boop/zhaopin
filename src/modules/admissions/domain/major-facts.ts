import type {Fact} from './simulation.ts';
import {details,type VerifiedMajor} from './hn-major-details.ts';

type Citation={title:string;url:string};
function sources(p:Fact,row:VerifiedMajor){
  const code=(url:string)=>({title:'湖南专业代号辅助表（第三方）第 '+row.codeRow+' 行',url});
  const list:Citation[]=[];
  if(p.sourceId==='root-whu-plan'){
    list.push(code('http://www.555edu.com/school-2066-1-140/1281520.html'),
      {title:'武汉大学 2026 年收费目录第 1、2 页',url:'https://info.whu.edu.cn/info/1576/299383.htm'},
      {title:'武汉大学招生章程第 14、15、19、20、22 条',url:'https://aoff.whu.edu.cn/info/1067/26992.htm'});
    if(row.code==='078')list.push({title:'武汉大学 · 药学联合培养',url:'https://news.whu.edu.cn/info/1006/503077.htm'});
  }else if(p.sourceId==='scut-hn-26'){
    list.push(code('http://www.555edu.com/school-1512-1-140/1281083.html'),
      {title:'华南理工大学教育收费公示第 1 页',url:'https://xxgk.scut.edu.cn/2026/0724/c51a49401/page.htm'},
      {title:'华南理工大学招生章程第 13、15、19、20、23 条',url:'https://admission.scut.edu.cn/2026/0528/c30767a628133/page.htm'});
    if(row.code==='048')list.push({title:'华南理工大学设计学院 · 工业设计',url:'https://www2.scut.edu.cn/design/gysjwzwhzbxw/list.htm'});
    if(row.durationRef)list.push({title:'同名项目学制参考（联招）',url:'https://admission.scut.edu.cn/2026/0518/c30830a627157/page.htm'},
      {title:'同名项目学制参考（澳招）',url:'https://admission.scut.edu.cn/2026/0507/c30767a626261/page.htm'});
  }else{
    list.push(code('http://www.555edu.com/school-2053-1-140/1281723.html'),
      {title:'中南大学 2026 级学费标准第 2 页',url:'https://xxgk.csu.edu.cn/info/1049/5513.htm'},
      {title:'中南大学招生章程第 21 条',url:'https://zhaosheng.csu.edu.cn/info/1218/2622.htm'});
  }
  return list;
}

// Use only exact, versioned plan identities. Supplemental fields cannot create a
// plan, change seats, or qualify an applicant for a special programme.
function verified(p:Fact){
  if(p.province!=='湖南'||p.year!==2026||p.category!=='物理类'||p.type!=='plan'||p.level!=='major'||
    !p.id||!Object.hasOwn(details,p.id))return;
  const r=details[p.id]!;
  if(r.name!==p.majorName||r.seats!==p.planCount||r.group!==p.groupCode||
    r.subjects!==p.subjectRequirements||r.type!==p.admissionType)return;
  if(p.id.startsWith('whu-whu-plan-18-2026-')&&p.schoolName==='武汉大学'&&p.schoolCode==='10486'
    &&p.batch==='本科批（普通）'&&p.sourceId==='root-whu-plan')return r;
  if(p.batch!=='本科批'||p.majorCode!==r.code)return;
  if(p.id.startsWith('scut-hn-26-')&&p.schoolName==='华南理工大学'&&p.sourceId==='scut-hn-26')return r;
  if(p.id.startsWith('csu-special-')&&p.schoolName==='中南大学'&&p.sourceId==='csu-hn-special-26')return r;
}
const durations:Record<string,string>={'三年':'3年','四年':'4年','五年':'5年','六年':'6年','八年':'8年'};

export function majorFacts(p:Fact){
  const ref=verified(p);
  const raw=String(p.studyLength||p.duration||p.text?.match(/学制[：:\s]*([三四五六八3-8]年)/)?.[1]||'').trim();
  const length=Object.hasOwn(durations,raw)?durations[raw]!:raw;
  const years=ref?.years||ref?.durationRef;
  const fee=String(p.tuition||'').trim(),code=String(p.applicationMajorCode||'').trim();
  const conflict=!!ref&&((!!fee&&!!ref.fee&&fee!==ref.fee)||(!!code&&code!==ref.code)||
    (!!length&&!!ref.years&&length!==ref.years+'年'));
  return {
    duration:conflict?'':length||(years?years+'年':''),durationRef:!!ref?.durationRef&&!length,
    fee:conflict?'':fee||ref?.fee||'',code:conflict?'':code||ref?.code||'',
    notice:conflict?'专业代号、学制或收费资料有差异，请核对原表。':ref?.notice||p.notice||'',
    sources:ref?sources(p,ref):[],auxiliary:!!ref,conflict
  };
}

type Programme={levelLabel?:string;code?:string;category?:string;name:string;discipline?:string};
// A category or study direction can participate in a discipline filter without
// being treated as an exact directory major for identity, career or admissions.
export function directionDiscipline(p:Fact,programmes:readonly Programme[]){
  if(p.sourceId!=='root-whu-plan'||!verified(p)||!p.majorCode)return;
  const code=p.majorCode,name=p.majorName!;
  const matches=programmes.filter(entry=>entry.levelLabel==='普通本科'&&(
    /^\d{4}$/.test(code)
      ?entry.code?.startsWith(code)&&name===entry.category
      :/^\d{6}[A-Z]*$/.test(code)&&entry.code===code&&
        (name.startsWith(entry.name+'(')||name.startsWith(entry.name+'（'))
  ));
  const disciplines=new Set(matches.map(entry=>entry.discipline));
  return disciplines.size===1?matches[0]?.discipline:undefined;
}
