import paths from './data/paths.json';
import related from './data/related-majors.json';

export type RelatedCareer={role:string;industry:string};
/** Public projection of the same-name associations used by the career atlas.
 * Callers must resolve a single catalogue major first. No hiring eligibility is implied. */
export function relatedCareersByName():ReadonlyMap<string,readonly RelatedCareer[]>{
  const associations:Readonly<Record<string,readonly string[]>>=related;
  const result=new Map<string,RelatedCareer[]>();
  for(const {id,name,industry} of paths){
    for(const major of associations[id]??[]){
      const jobs=result.get(major)??[];
      jobs.push({role:name,industry});result.set(major,jobs);
    }
  }
  return result;
}
