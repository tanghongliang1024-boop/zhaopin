import type {Career} from '../contracts';

// A career-wide standard cannot establish the teaching stage of a task.
export function teachingSource(career:Career|undefined,directionId:string){
  if(career?.id!=='school-teacher')return;
  const direction=career.directions.find(d=>d.id===directionId);
  const source=direction?.stageSource;
  if(!source||source.name!==direction?.name||source.id!==directionId||!source.title.trim())return;
  try{
    const url=new URL(source.url);
    if(url.protocol==='https:'&&!url.username&&!url.password)return source;
  }catch{return;}
}
