export interface Pay {low:number;high:number;period:'month'|'year';currency:string;basis:'before-tax'|'after-tax'}
export interface MarketPosting {
  id:string;batch:string;employer:string;cityCodes:readonly string[];careerIds:readonly string[];observedAt:string;cohort:number;open:boolean;source:string;pay:Pay|null;
  competition?:{applications:number;seats?:number;source:string;period:string};
}
export interface MarketQuery {careerId:string;cohort:number;at:string;cities:readonly string[];payBasis:Pay['basis'];period?:Pay['period'];currency?:string}
function quantile(sorted:readonly number[],part:number){
  const index=(sorted.length-1)*part,base=Math.floor(index);
  return sorted[base]!+(sorted[Math.ceil(index)]!-sorted[base]!)*(index-base);
}
export function compareCities(postings:readonly MarketPosting[],query:MarketQuery){
  const end=Date.parse(query.at),start=end-90*86400000;
  if(!Number.isFinite(end))throw Error('需要有效的统计截至时间');
  const versions=new Map<string,MarketPosting>();
  for(const job of postings){
    const when=Date.parse(job.observedAt);
    if(!Number.isFinite(when)||when<start||when>end||!job.source.trim())continue;
    const key=JSON.stringify([job.employer,job.id,job.batch]),previous=versions.get(key);
    if(!previous||when>Date.parse(previous.observedAt))versions.set(key,job);
  }
  const open=[...versions.values()].filter(j=>j.open&&j.cohort===query.cohort&&j.careerIds.includes(query.careerId));
  const cities=[...new Set(query.cities)].map(cityCode=>{
    const rows=open.filter(j=>j.cityCodes.includes(cityCode));
    const samples=rows.filter(j=>j.pay && j.pay.period===(query.period??'month') && j.pay.currency===(query.currency??'CNY') && j.pay.basis===query.payBasis &&
      Number.isFinite(j.pay.low)&&Number.isFinite(j.pay.high)&&j.pay.low>0&&j.pay.high>=j.pay.low);
    const employers=new Set(samples.map(j=>j.employer)).size;
    const midpoints=samples.map(j=>(j.pay!.low+j.pay!.high)/2).sort((a,b)=>a-b);
    const quartiles=midpoints.length>=10&&employers>=3?[.25,.5,.75].map(v=>quantile(midpoints,v)):null;
    const counts=rows.map(r=>r.competition);
    const complete=counts.length>0&&counts.every(c=>c&&c.source.trim()&&c.period&&Number.isSafeInteger(c.applications)&&c.applications>=0&&Number.isSafeInteger(c.seats)&&(c.seats??0)>0) &&
      new Set(counts.map(c=>c?.period)).size===1 && rows.every(r=>r.cityCodes.length===1);
    const applications=counts.reduce((n,c)=>n+(c?.applications??0),0),seats=counts.reduce((n,c)=>n+(c?.seats??0),0);
    return {cityCode,openJobs:rows.length,salaryN:samples.length,employers,excludedSalary:rows.length-samples.length,quartiles,
      competition:complete?{applications,seats,ratio:applications/seats,period:counts[0]!.period}:null};
  });
  return {uniqueOpen:open.length,cities,asOf:query.at,windowDays:90};
}
