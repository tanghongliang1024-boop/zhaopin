import type {Query,Result} from './domain/types';
import {nationalRegions} from '../regions';
import {careers,coverageCells,jobs,catalogVersion,dataAsOf} from './data/catalog';
import {selectJobs} from './domain/query';
import {summarizePublic} from './domain/operations';
import reviewLedger from './data/classification-reviews.json';
export {jobWithSourceTerms,requirementOrigin} from './domain/requirement-origin';
export type * from './domain/types';
export {careers,coverageCells,jobs,catalogVersion,dataAsOf};
export {nationalRegions,regions as priorityRegions} from '../regions';
export {selectJobs} from './domain/query';
export {assessRequirements} from './domain/eligibility';
export {currentVersions,reviewedWindow,timestamp,hasSource} from './domain/openings';

export function queryJobs(input:Query, records=jobs, cells=coverageCells):Result {
  return selectJobs(input,{jobs:records,cells,careers,regions:nationalRegions,version:catalogVersion,asOf:dataAsOf});
}
export function publicOperations(input:Parameters<typeof summarizePublic>[0],
  directory:Parameters<typeof summarizePublic>[1]={jobs,cells:coverageCells,careers,regions:nationalRegions,version:catalogVersion,asOf:dataAsOf}) {
  return summarizePublic(input,directory,reviewLedger);
}
