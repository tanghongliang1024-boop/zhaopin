import type {Fact} from '../domain/simulation.ts';
import records from './school-lines.json' with {type:'json'};

// The university's aggregate and subject-specific minima are not provincial
// group lines. They have no group code, seat count, band, or editable identity.
type Scope=[school:string,province:string,category:string,kind:string,origin:string,batch:string,
  schoolCode:string,subjects:string,planId?:string,major?:string,campus?:string,majorCode?:string];
export type Reference=[scope:Scope,label:string,year:number,score:number,rank:number|null,url:string,locator:string];
export type SchoolLine=Fact&{label:string;url:string;majorNames:string[]};
const lines=records as unknown as Reference[];
function applies(plan:Fact,[school,province,category,kind,origin,batch,schoolCode,subjects,id,major,campus,code]:Scope){
  if(plan.type!=='plan'||plan.level!=='major'||plan.year!==2026||plan.groupCode||!plan.id||
     plan.schoolName!==school||plan.province!==province||plan.category!==category||plan.admissionType!==kind||
     (plan.schoolCode||'')!==schoolCode||plan.sourceId!==origin||plan.batch!==batch||
     (subjects&&plan.subjectRequirements!==subjects))return false;
  if(campus!==undefined&&(plan.campus||'')!==campus)return false;
  return !id||plan.id===id&&plan.majorName===major&&(plan.majorCode||'')===code;
}
export function schoolLines(plans:readonly Fact[],archive:readonly Reference[]=lines):SchoolLine[]{
  const byYear=new Map<string,SchoolLine|null>();
  for(const [scope,label,year,minScore,minRank,url,sourceLocator] of archive){
    if(!plans.some(p=>applies(p,scope)))continue;
    const [schoolName,province,category,admissionType]=scope,major=scope[9];
    const key=JSON.stringify([schoolName,province,category,admissionType,label,year]);
    const prior=byYear.get(key);
    if(prior===null)continue;
    if(prior){
      // Several matched programs can share one published row. Conflicting
      // values for that same row must never be resolved by input order.
      if(prior.minScore!==minScore||(prior.minRank??null)!==minRank||prior.url!==url){
        byYear.set(key,null);
      }else if(major&&!prior.majorNames.includes(major)){
        prior.majorNames.push(major);
        prior.sourceLocator+='；'+sourceLocator;
      }
      continue;
    }
    byYear.set(key,{type:'admission',level:'school',schoolName,province,category,admissionType,
      label,year,minScore,...(minRank===null?{}:{minRank}),url,sourceLocator,majorNames:major?[major]:[]});
  }
  return [...byYear.values()].filter((row):row is SchoolLine=>row!==null);
}
