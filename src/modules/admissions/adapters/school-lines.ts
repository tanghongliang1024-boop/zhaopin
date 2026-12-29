import type {Fact} from '../domain/simulation.ts';
import records from './school-lines.json' with {type:'json'};

// The university's aggregate and subject-specific minima are not provincial
// group lines. They have no group code, seat count, band, or editable identity.
type Scope=[school:string,province:string,category:string,kind:string,origin:string,batch:string,
  schoolCode:string,subjects:string,planId?:string,major?:string,campus?:string,majorCode?:string];
type Reference=[scope:Scope,label:string,year:number,score:number,rank:number|null,url:string,locator:string];
export type SchoolLine=Fact&{label:string;url:string};
const lines=records as unknown as Reference[];
function applies(plan:Fact,[school,province,category,kind,origin,batch,schoolCode,subjects,id,major,campus,code]:Scope){
  if(plan.type!=='plan'||plan.level!=='major'||plan.year!==2026||plan.groupCode||!plan.id||
     plan.schoolName!==school||plan.province!==province||plan.category!==category||plan.admissionType!==kind||
     (plan.schoolCode||'')!==schoolCode||plan.sourceId!==origin||plan.batch!==batch||
     (subjects&&plan.subjectRequirements!==subjects))return false;
  return !id||plan.id===id&&plan.majorName===major&&(plan.campus||'')===campus&&(plan.majorCode||'')===code;
}
export function schoolLines(plans:readonly Fact[]):SchoolLine[]{
  const result:SchoolLine[]=[];
  for(const [scope,label,year,minScore,minRank,url,sourceLocator] of lines){
    if(!plans.some(p=>applies(p,scope)))continue;
    const [schoolName,province,category,admissionType]=scope;
    result.push({type:'admission',level:'school',schoolName,province,category,admissionType,
      label,year,minScore,...(minRank===null?{}:{minRank}),url,sourceLocator});
  }
  return result;
}
