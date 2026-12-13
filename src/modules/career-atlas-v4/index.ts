import rawPaths from './data/paths.json';
import qualificationResources from './data/qualifications.json';
import standards from './data/standards.json';
import teachingDirections from './data/teaching-directions.json';
import {fieldDeployment} from './linked-direction';
import type {AtlasCareer,Batch,LearningTask} from './types';

export {fieldDeployment};
export type * from './types';
export {majors,exploreMajor,educationCoverage,educationVersions,resolveFormerMajor} from './education';
export {cities,coverageCells,directionCoverage,pilotSources,pilotSources as sources,atlasVersion,queryAtlasJobs,atlasPublicOperations} from './geography';
export {atlasJobs,pilotJobs} from './jobs';
export {nationalRegions,priorityRegions,priorityRegions as regions} from '../graduation';

const published:Readonly<Record<string,{url:string;title:string}>>=standards;
export const careers:readonly AtlasCareer[]=rawPaths.map(p=>{
  const standard=published[p.standardCode];
  if(!standard)throw new Error('职业缺少教学标准：'+p.id);
  const directions=p.id===fieldDeployment.parent?[...p.directions,fieldDeployment]:
    p.id==='school-teacher'?p.directions.map(d=>{
      const source=teachingDirections.find(r=>r.id===d.id&&r.name===d.name);
      return source?{...d,stageSource:source}:d;
    }):p.directions;
  return {...p,directions,batch:p.batch as Batch,tasks:p.tasks as LearningTask[],
    qualificationSources:qualificationResources.filter(row=>row.careers.includes(p.id)).map(({careers:_,...source})=>source),
    sourceUrl:standard.url,sourceTitle:standard.title};
});
function normalize(term:string) {return term.normalize('NFKC').replace(/\s+/g,'').toLowerCase();}
const lookup=new Map<string,AtlasCareer>();
for(const c of careers) {
  for(const key of [c.id,c.name,...c.name.split('／')])lookup.set(normalize(key),c);
}
/** Exact accepted names and aliases only. General keywords are for human browsing. */
export function resolveCareer(term:string) {return lookup.get(normalize(term));}


export {atlasCityCoverage,atlasMarketPostings} from './geography';
/** Find careers by an actual duty, task or student evidence item. Never publishes a job qualification. */
export function findSkills(term:string):readonly AtlasCareer[] {
  const key=normalize(term.trim());
  if(!key)return [];
  return careers.filter(c=>[c.name,c.duty,c.requirement,c.evidence,...c.directions.flatMap(d=>[d.name,d.id]),...c.tasks.flatMap(t=>[t.action,t.deliverable])]
    .some(label=>normalize(label).includes(key)));
}
