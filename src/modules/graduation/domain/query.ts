import type {Career, Coverage, CoverageCell, Job, Query, Result} from './types';
import {currentVersions,openingStatus,timestamp} from './openings';

export interface Directory {
  jobs:Job[];
  careers:Career[];
  regions:readonly {code:string;province:string}[];
  cells:CoverageCell[];
  version:string;
  asOf:string;
}
function coverageFor(cells:CoverageCell[], careerCount:number, regionCount:number):Coverage {
  if (!cells.length || cells.every(c=>c.state === 'unreviewed')) return 'unreviewed';
  const full = cells.length === careerCount*regionCount;
  if (full && cells.every(c=>c.state === 'complete')) return 'complete';
  if (full && cells.every(c=>c.state === 'unavailable')) return 'unavailable';
  return 'partial';
}
const lookupUrl='https://www.ncss.cn/student/jobs/index.html';
export function selectJobs(input:Query, directory:Directory):Result {
  const now=timestamp(input.at);
  if (!Number.isFinite(now) || !Number.isInteger(input.cohort)) throw new Error('请选择有效届别和核验时点');
  const regions = directory.regions.filter(r=>(!input.regionCode || r.code === input.regionCode) && (!input.province || r.province === input.province));
  const regionSet = new Set(regions.map(r=>r.code));
  const useRegion = !!input.regionCode || !!input.province;
  const items=currentVersions(directory.jobs,now)
    .filter(j=>!j.cohorts.length || j.cohorts.includes(input.cohort))
    .filter(j=>(!input.careerId || j.careerIds.includes(input.careerId)) && (!input.kind || input.kind === j.kind))
    .filter(j=> !useRegion || j.regionCodes.some(code=>regionSet.has(code)) ||
      (!input.regionCode && !!input.province && j.provinces?.includes(input.province)))
    .map(job=>{
      const status=openingStatus(job,now);
      const eligible=status==='open' && job.kind==='graduate' && job.cohorts.includes(input.cohort);
      return {job,status,eligible};
    })
    .filter(row=>!input.openOnly || row.eligible)
    .sort((a,b)=>Number(b.eligible)-Number(a.eligible)||a.job.title.localeCompare(b.job.title,'zh-CN')||a.job.id.localeCompare(b.job.id));
  const cells=directory.cells.filter(c=>c.cohort===input.cohort && regionSet.has(c.regionCode) && (!input.careerId || c.careerId===input.careerId)
    && Date.parse(c.asOf+'T00:00:00+08:00')<=now);
  const career=directory.careers.find(c=>c.id===input.careerId);
  let coverage=coverageFor(cells,input.careerId?1:directory.careers.length,regions.length);
  if (coverage==='unreviewed' && items.some(i=>i.job.verifiedAt && i.job.cohorts.includes(input.cohort))) coverage='partial';
  const coverageSources=[...new Set([...cells.flatMap(c=>c.sourceUrls),...items.filter(i=>i.job.verifiedAt).map(i=>i.job.sourceUrl)])];
  const dates=[...cells.filter(c=>c.state!=='unreviewed'&&c.state!=='unavailable').map(c=>c.asOf),...items.map(i=>i.job.verifiedAt).filter(Boolean)].sort();
  const explanations:Record<Coverage,string>={
    complete:'本站已核验本次盘点所列来源。',
    partial:'盘点未完成，可查看已收录的职位与原文。',
    unavailable:'关键来源暂不可读，请到原文查找。',
    unreviewed:'该职业、地区与届别组合尚未盘点。'
  };
  return {items,openCount:items.filter(i=>i.eligible).length,coverage,asOf:directory.asOf,catalogVersion:directory.version,
    coverageReason:cells.length===1 ? cells[0]!.reason : explanations[coverage],searchUrl:career?.sourceUrl??lookupUrl,
    coverageSources,lastCheckedAt:dates.at(-1)??null};
}
