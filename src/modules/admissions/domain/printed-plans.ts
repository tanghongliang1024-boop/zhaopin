import directory from '../printed-plans.json';

// An independent lookup by the exact name in provincial admissions tables.
// This never expands a catalogue school's plans or contributes to its quotas.
type PrintedPlan=Readonly<{raw:string;scope:string;related:string;province:string;year:number;count:number}>;
export function printedPlans(search:string,exact=false):PrintedPlan[]{
  const q=search.trim().replaceAll('（','(').replaceAll('）',')');
  const matches=(s:string)=>{
    const label=s.replaceAll('（','(').replaceAll('）',')');
    return exact?label===q:label.includes(q);
  };
  return directory.filter(r=>!q||matches(r.raw)||r.related&&matches(r.related)).map(r=>({...r}));
}
