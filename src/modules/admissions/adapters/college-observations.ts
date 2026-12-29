import {planDirection,teachingSite} from '../domain/score-metrics.ts';
import type {Fact} from '../domain/simulation.ts';
import archive from './college-observations.json' with {type:'json'};

// A display-only crosswalk. Provincial application codes and a university's
// six-digit degree codes are different namespaces. Neither is sufficient
// to manufacture a filing group or an editable place.
type Identity=[id:string,sourceId:string,province:string,category:string,schoolName:string,
  majorName:string,admissionType:string,majorCode:string,campus:string,batch:string,groupCode:string,schoolCode:string,direction?:string,site?:string];
type Result=[year:number,sourceId:string,minScore:number,minRank:number|null,sourceLocator:string,previousCategoryName?:string];
type Citation={id:string;title:string;url:string};
type Archive={sources:Citation[];plans:[Identity,Result[]][]};
const data=archive as unknown as Archive;
export function collegeObservations(plans:readonly Fact[]){
  const unique=new Map<string,Fact|null>();
  for(const p of plans){
    if(p.id&&p.type==='plan'&&p.level==='major'&&p.year===2026)unique.set(p.id,unique.has(p.id)?null:p);
  }
  const years=new Map<number,Fact[]>(),used=new Set<string>();
  for(const [scope,observations] of data.plans){
    const [id,origin,province,category,schoolName,majorName,admissionType,code,campus,batch,group,schoolCode,direction='',site='']=scope;
    const p=unique.get(id);
    if(!p||p.sourceId!==origin||p.province!==province||p.category!==category||p.schoolName!==schoolName||
       p.majorName!==majorName||p.admissionType!==admissionType||p.batch!==batch||
       planDirection(p)!==direction||teachingSite(p)!==site||
       (p.campus||'')!==campus||(p.majorCode||'')!==code||(p.groupCode||'')!==group||(p.schoolCode||'')!==schoolCode)continue;
    for(const [year,sourceId,minScore,minRank,sourceLocator,previousCategoryName] of observations){
      const rows=years.get(year)??[];
      rows.push({referencePlanId:id,province,category,schoolName,year,majorName,admissionType,sourceId,
        type:'admission',level:'major',minScore,...(minRank===null?{}:{minRank}),sourceLocator,
        ...(previousCategoryName?{previousCategoryName}:{})});
      years.set(year,rows);used.add(sourceId);
    }
  }
  return {records:(year:number)=>years.get(year)??[],sources:data.sources.filter(v=>used.has(v.id))};
}
