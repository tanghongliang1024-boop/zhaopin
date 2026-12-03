import type {Data,Report,Flow,FlowReport} from './index';
export interface Observation {subject:string;kind:string;at:string;facts:Data;scope:string|null}
export interface Calendar {cohort:number;graduationDay:string;academicStart:string;termStart:string;termEnd:string;term:string;}
const day=86_400_000;
const instant=(d:string)=>Date.parse(d+'T00:00:00+08:00');
interface Count {metric:string;denominator:number;numerator:number;unknown:number;observing:boolean}
const metricNames=['admittedToStudy','activePreferenceChange','sameOccupation','changedAfterWarning','reportedEmployment'];
function counts(rows:Observation[],period:string,now:number,calendar:Calendar|null,family:(career:string)=>string|undefined){
  const start=instant(period+'-01'),index=new Date(start+8*3600000);
  const end=Date.UTC(index.getUTCFullYear(),index.getUTCMonth()+1,1)-8*3600000;
  const startYear=calendar?instant(calendar.academicStart):NaN,graduated=calendar?instant(calendar.graduationDay)+90*day:NaN;
  const termStart=calendar?instant(calendar.termStart):NaN,termEnd=calendar?instant(calendar.termEnd):NaN;
  const closed=[end+90*day,termEnd,graduated,end+30*day,graduated];
  const answer:Count[]=metricNames.map((metric,i)=>({metric,numerator:0,denominator:0,unknown:0,observing:!Number.isFinite(closed[i])||now<closed[i]!}));
  let unknownFlow=0,totalFlow=0;
  const destinations=new Map<string,Flow>();
  const grouped=new Map<string,Observation[]>();
  for(const row of rows){if(Date.parse(row.at)>now)continue; const list=grouped.get(row.subject)??[];list.push(row);grouped.set(row.subject,list);}
  const count=(n:number,eligible:boolean,success:boolean,unknown=false)=>{if(eligible){answer[n]!.denominator++;if(success)answer[n]!.numerator++;}if(unknown)answer[n]!.unknown++;};
  for(const list of grouped.values()){
    list.sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));
    const eventTime=(e:Observation)=>Date.parse(e.at);
    const within=(e:Observation,lo:number,hi:number)=>eventTime(e)>=lo&&eventTime(e)<hi;
    const enrolled=list.filter(e=>e.kind==='enrolled'||e.kind==='admitted');
    const admission=list.find(e=>e.kind==='admitted');
    if(admission&&within(admission,start,end)){
      const at=eventTime(admission);count(0,true,list.some(e=>e.kind==='study'&&within(e,at,at+90*day)));
    }
    const pref=list.filter(e=>e.kind==='preference'&&eventTime(e)<termEnd);
    const onTerm=enrolled.some(e=>e.kind==='enrolled'&&e.facts.term===calendar?.term&&within(e,termStart,termEnd));
    count(1,onTerm&&pref.length>0,pref.some(e=>e.facts.changed===true&&within(e,termStart,termEnd)));
    const cohort=!!calendar&&enrolled.some(e=>Number(e.facts.cohort)===calendar.cohort&&eventTime(e)<graduated);
    if(cohort){
      const target=admission?list.filter(e=>e.kind==='schoolTarget'&&eventTime(e)<=eventTime(admission)).at(-1):undefined;
      const job=list.filter(e=>e.kind==='primaryJob'&&within(e,startYear,graduated)).at(-1);
      const earlier=target&&family(String(target.facts.career));
      const later=job&&family(String(job.facts.career));
      count(2,!!earlier&&!!later,earlier===later,!earlier||!later);
      const outcome=list.filter(e=>e.kind==='outcome'&&within(e,startYear,graduated)).at(-1);
      totalFlow++;
      const major=enrolled.filter(e=>e.facts.major&&eventTime(e)<graduated&&Number(e.facts.cohort)===calendar?.cohort).at(-1)?.facts.major;
      if(typeof major==='string'&&outcome?.facts.employed===true&&typeof outcome.facts.region==='string'&&typeof outcome.facts.career==='string'&&family(outcome.facts.career)){
        const {region,career}=outcome.facts,key=JSON.stringify([major,career,region]);
        const entry=destinations.get(key)??{major,career,region,count:0};entry.count++;destinations.set(key,entry);
      }else unknownFlow++;
      count(4,true,!!outcome&&outcome.facts.employed===true&&!!outcome.facts.career&&!!family(String(outcome.facts.career))&&!!outcome.facts.region,!outcome||!outcome.facts.career||!outcome.facts.region);
    }
    const hints=new Map<string,Observation>();
    for(const e of list)if(e.kind==='warning'&&within(e,start,end)&&!hints.has(String(e.facts.category)))hints.set(String(e.facts.category),e);
    if(hints.size)count(3,true,[...hints.values()].some(h=>list.some(e=>e.kind==='change'&&e.facts.objectId===h.facts.objectId&&e.facts.context===h.facts.context&&within(e,eventTime(h),eventTime(h)+30*day))));
  }
  return {answer,totalFlow,unknownFlow,destinations:[...destinations.values()].sort((a,b)=>a.major.localeCompare(b.major)||a.career.localeCompare(b.career)||a.region.localeCompare(b.region))};
}
const small=(n:number)=>n>0&&n<10;
const protectedCount=(c:Count)=>small(c.denominator)||small(c.numerator)||small(c.denominator-c.numerator)||small(c.unknown);
export function aggregateReport(rows:Observation[],period:string,scope:string|undefined,now:Date,calendar:Calendar|null,family:(s:string)=>string|undefined):Report{
  if(!/^20\d\d-(0[1-9]|1[0-2])$/.test(period))throw Error('Expected YYYY-MM');
  const matching=scope?rows.filter(e=>e.scope===scope||e.scope?.startsWith(scope+'/')):rows;
  const result=counts(matching,period,now.getTime(),calendar,family);
  // Within a school, protect nested and complementary classes even for a parent-level query.
  const classes=scope?[...new Set(rows.map(r=>r.scope).filter((s):s is string=>!!s))]:[];
  const classesCounts=classes.map(s=>counts(rows.filter(e=>e.scope===s),period,now.getTime(),calendar,family));
  const intro={scope:scope??'all',cohort:calendar?.cohort??null};
  const privateFlow=(g:typeof result)=>small(g.totalFlow)||small(g.unknownFlow)||g.destinations.some(row=>small(row.count));
  let flows:FlowReport;
  if(result.answer[4]!.observing)flows={...intro,status:'observing'};
  else if(privateFlow(result)||classesCounts.some(privateFlow))flows={...intro,status:'suppressed'};
  else if(!result.totalFlow)flows={...intro,status:'empty'};
  else flows={...intro,status:'ready',total:result.totalFlow,unknown:result.unknownFlow,rows:result.destinations};
  return {period,flows,groups:result.answer.map((c,i)=>{
    if(c.observing)return {metric:c.metric,status:'observing'};
    if(protectedCount(c)||classesCounts.some(g=>protectedCount(g.answer[i]!)))return {metric:c.metric,status:'suppressed'};
    if(!c.denominator)return {metric:c.metric,status:'empty'};
    return {metric:c.metric,status:'ready',numerator:c.numerator,denominator:c.denominator,unknown:c.unknown};
  })};
}
