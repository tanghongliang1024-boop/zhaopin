import type {CoverageCell,Query} from './types';
import type {Directory} from './query';
import {selectJobs} from './query';
import {timestamp} from './openings';

export interface Review {
  id:string; batch:string; version:string; careerId:string; regionCodes:string[]; reviewedAt:string; confirmed:boolean;
}
type OpsQuery=Pick<Query,'careerId'|'regionCode'|'province'|'at'|'cohort'> & {month?:string};
function counts(cells:CoverageCell[]) {
  return {planned:cells.length,complete:cells.filter(c=>c.state==='complete').length,partial:cells.filter(c=>c.state==='partial').length,
    unavailable:cells.filter(c=>c.state==='unavailable').length,unreviewed:cells.filter(c=>c.state==='unreviewed').length};
}
const localMonth=(ms:number)=>new Date(ms+8*3600000).toISOString().slice(0,7);
export function summarizePublic(input:OpsQuery, catalog:Directory, reviews:Review[]) {
  const {items}=selectJobs(input,catalog);
  const now=timestamp(input.at), month=input.month??localMonth(now);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error('统计月份无效');
  const area=new Set(catalog.regions.filter(r=>(!input.province || input.province===r.province) &&
    (!input.regionCode || input.regionCode===r.code)).map(r=>r.code));
  const cells=catalog.cells.filter(c=>c.cohort===input.cohort && area.has(c.regionCode) &&
    (!input.careerId||c.careerId===input.careerId) && Date.parse(c.asOf+'T00:00:00+08:00')<=now);
  const groups=counts(cells);
  const byCareer=[...new Set(cells.map(c=>c.careerId))].map(careerId=>({careerId,...counts(cells.filter(c=>c.careerId===careerId))}));
  const byRegion=[...new Set(cells.map(c=>c.regionCode))].map(regionCode=>({regionCode,...counts(cells.filter(c=>c.regionCode===regionCode))}));
  const reviewed=new Map<string,boolean>();
  for(const r of reviews){
    const at=timestamp(r.reviewedAt);
    if(!Number.isFinite(at)||at>now||localMonth(at)!==month)continue;
    if(input.careerId && r.careerId!==input.careerId)continue;
    if((input.province||input.regionCode) && !r.regionCodes.some(c=>area.has(c)))continue;
    const key=JSON.stringify([r.id,r.batch,r.version]);
    reviewed.set(key,r.confirmed || reviewed.get(key)===true);
  }
  const confirmed=[...reviewed.values()].filter(Boolean).length;
  return {
    plannedCells:groups.planned,completeCells:groups.complete,partialCells:groups.partial,unreviewedCells:groups.unreviewed,unavailableCells:groups.unavailable,
    openJobs:items.filter(r=>r.eligible).length,closedJobs:items.filter(r=>r.status==='closed').length,
    withdrawnJobs:items.filter(r=>r.status==='withdrawn').length,unknownJobs:items.filter(r=>r.status==='unknown').length,
    unknownWorkplaceJobs:items.filter(r=>!r.job.regionCodes.length).length,byCareer,byRegion,
    corrections:{month,reviewed:reviewed.size,confirmed,rate:reviewed.size ? confirmed/reviewed.size : null}
  };
}
