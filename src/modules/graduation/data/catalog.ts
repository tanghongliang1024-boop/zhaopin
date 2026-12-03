import type {Career,CoverageCell,Job} from '../domain/types';
import {regions} from '../../regions';
import rawCareers from './careers.json';
import rawJobs from './jobs.json';
import archive from './legacy-jobs.json';

export const careers:Career[]=rawCareers;
const verifiedJobs:Job[]=rawJobs as Job[];
export const jobs:Job[]=[...verifiedJobs,...archive as Job[]];
export const catalogVersion='graduation-2026-12-03.1';
export const dataAsOf='2026-12-03';
export const coverageCells:CoverageCell[]=careers.flatMap(career=>regions.map(region=>{
  const samples=verifiedJobs.filter(j=>j.careerIds.includes(career.id) && j.regionCodes.includes(region.code) && (j.cohorts.includes(2027) || !j.cohorts.length));
  const undetermined=verifiedJobs.filter(j=>j.careerIds.includes(career.id) && !j.regionCodes.length && j.cohorts.includes(2027));
  const sources=[...new Set([...samples,...undetermined].map(j=>j.sourceUrl))];
  const reason=samples.length ? '已核对下列本站来源，仍需补充当届招聘范围。' : undetermined.length ?
    '已核对招聘公告，具体工作地待定，不能计入本地区。' : '尚未完成该职业在本地区的当届来源盘点。';
  return {careerId:career.id,regionCode:region.code,cohort:2027,state:sources.length?'partial':'unreviewed',
    asOf:dataAsOf,reason,sourceUrls:sources};
}));
