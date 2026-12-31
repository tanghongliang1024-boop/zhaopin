import {scopedPlan,type Fact} from '../domain/simulation.ts';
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

type RowSize='normal'|'warning'|'compact';
type Heights=Record<string,number[]>;
export type NoteLayout={version:string;notes:Record<string,string>;sizes?:Heights};

function bucket(p:Fact,year:number){
  return JSON.stringify([p.province,p.year,year]);
}

// The generated sequence contains only layout lengths. Positive runs reserve
// normal rows, negative runs compact messages and a zero one warning row.
// Plan order is by id within a single published province/year, before filtering.
export function historySizes(layout:NoteLayout,version:string,packet:Fact[]){
  const tables=new Map<string,Map<string,RowSize>>();
  function index(p:Fact,year:number,runs:number[]){
    const sizes=new Map<string,RowSize>();
    const ids=packet.filter(r=>r.type==='plan'&&r.level==='major'&&r.province===p.province&&r.year===p.year)
      .map(r=>r.id).sort();
    let i=0;
    for(const run of runs){
      for(let n=Math.abs(run)||1;n>0;n--){
        const id=ids[i++];
        if(!id||sizes.has(id))return new Map<string,RowSize>();
        sizes.set(id,run===0?'warning':run>0?'normal':'compact');
      }
    }
    if(i!==ids.length)sizes.clear();
    return sizes;
  }
  return (p:Fact,year:number)=>{
    if(layout.version!==version||!p.id)return;
    const id=bucket(p,year);
    const runs=layout.sizes?.[id];
    if(!runs)return;
    let table=tables.get(id);
    if(!table){table=index(p,year,runs);tables.set(id,table)}
    return table.get(p.id);
  };
}
function key(p:Fact,year:number){
  return JSON.stringify([p.province,p.year,p.id,year]);
}
export function layoutEntry(layout:NoteLayout,version:string,p:Fact,year:number){
  return version===layout.version&&p.id?layout.notes[key(p,year)]:undefined;
}
export function measureYear(source:Fact[],history:Fact[],year:number,sizes?:Heights,groups:Fact[]=[]){
  const plans=source.map(p=>scopedPlan(p,groups)??p);
  const notes:Record<string,string>={};
  if(!plans.length)return notes;
  const extra=supplementalHistory(plans[0]!.province,plans,year,collegeObservations(plans));
  const read=indexMajorYears([...history,...extra.records],[],null,null);
  // Preserve punctuation and word boundaries for wrapping at arbitrary widths.
  // Ship only masked glyphs, even for notes containing a university's old rank.
  const runs:number[]=[];
  for(const p of [...plans].sort((a,b)=>a.id===b.id?0:(a.id??'')<(b.id??'')?-1:1)){
    const {comparisonNote:note,rankConflict,seats,score}=read(p,year);
    if(p.id&&note)notes[key(p,year)]=note.replace(/\p{Script=Han}/gu,'文').replace(/\d/g,'0');
    if(sizes){
      const step=rankConflict?0:seats===null&&score===null?-1:1;
      const last=runs.at(-1);
      if(last&&Math.sign(last)===step)runs[runs.length-1]=last+step;
      else runs.push(step);
    }
  }
  if(sizes)sizes[bucket(plans[0]!,year)]=runs;
  return notes;
}
