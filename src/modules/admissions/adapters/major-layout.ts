import type {Fact} from '../domain/simulation.ts';
import {indexMajorYears} from '../domain/score-metrics.ts';
import {collegeObservations} from './college-observations.ts';
import {bnuHistory} from './bnu-history.ts';
import {hrbeuHistory} from './hrbeu-history.ts';
import {eolHistory} from './eol-history.ts';
import {csuHistory} from './csu-history.ts';

// Use the same supplements for offline sizing and verified queries. No built
// layout value ever enters the score index or the candidate's history cache.
export function supplementalHistory(province:string,plans:Fact[],year:number,college:ReturnType<typeof collegeObservations>){
  const extra=csuHistory(province,year),eol=eolHistory(province,year);
  const hr=hrbeuHistory(plans,year),bnu=bnuHistory(plans,year);
  return {
    records:[...extra.records,...eol.records,...hr.records,...bnu.records,...college.records(year)],
    sources:[...extra.sources,...eol.sources,...hr.sources,...bnu.sources,...college.sources]
  };
}

export type NoteLayout={version:string;notes:Record<string,string>};
function key(p:Fact,year:number){
  return JSON.stringify([p.province,p.year,p.id,year]);
}
export function layoutEntry(layout:NoteLayout,version:string,p:Fact,year:number){
  return version===layout.version&&p.id?layout.notes[key(p,year)]:undefined;
}
export function measureYear(plans:Fact[],history:Fact[],year:number){
  const notes:Record<string,string>={};
  if(!plans.length)return notes;
  const extra=supplementalHistory(plans[0]!.province,plans,year,collegeObservations(plans));
  const read=indexMajorYears([...history,...extra.records],[],null,null);
  // Preserve punctuation and word boundaries for wrapping at arbitrary widths.
  // Ship only masked glyphs, even for notes containing a university's old rank.
  for(const p of plans){
    const note=read(p,year).comparisonNote;
    if(p.id&&note)notes[key(p,year)]=note.replace(/\p{Script=Han}/gu,'文').replace(/\d/g,'0');
  }
  return notes;
}
