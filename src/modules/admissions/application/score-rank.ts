import {grouped,rankMatch} from '../domain/rank.ts';
import type {Candidate,Fact} from '../domain/simulation.ts';

type Input=Candidate & {examType?:string;scoreMode?:string};
type Data={
  rankFiles:(province:string)=>Promise<readonly {type:string;year:number;records:number}[]>;
  recommendationData:(province:string,year:string,types:string[])=>Promise<{records:Fact[]}>;
};
// Use the latest published rank table for this province, not the grade or plan year.
// A missing score, an aggregated band or an unavailable file never triggers an older lookup.
export async function scoreRank(profile:Input,data:Data,nowMs:number){
  if(!grouped(profile.province,profile.track)||!Array.isArray(profile.subjects)
    ||(profile.examType!==undefined&&profile.examType!=='普通类')||!String(profile.score??'').trim())return null;
  const first=profile.subjects.filter(s=>s==='物理'||s==='历史');
  const score=Number(profile.score);
  if(first.length!==1||!Number.isInteger(score)||score<0||score>750)return null;
  const category=first[0]+'类';
  let year=profile.year;
  if(profile.scoreMode!=='official'){
    const current=new Date(nowMs+8*60*60*1000).getUTCFullYear();
    const files=await data.rankFiles(profile.province);
    const latest=files.reduce((best,part)=>part.type==='rank'&&Number.isInteger(part.year)
      &&part.year<=current&&part.year>best&&Number.isSafeInteger(part.records)&&part.records>0?part.year:best,0);
    if(!latest)return null;
    year=String(latest);
  }
  const {records}=await data.recommendationData(profile.province,year,['rank']);
  const scoped=records.filter(r=>r.province===profile.province&&String(r.year)===year&&r.category===category);
  return {year,category,reference:year!==String(profile.year),range:rankMatch(scoped,score,null).range};
}
