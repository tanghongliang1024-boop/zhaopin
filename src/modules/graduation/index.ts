import type {Query,Result} from './domain/types';
import {nationalRegions} from '../regions';
import {careers,coverageCells,jobs,catalogVersion,dataAsOf} from './data/catalog';
import {selectJobs} from './domain/query';
export type * from './domain/types';
export {careers,coverageCells,jobs,catalogVersion,dataAsOf};
export {nationalRegions,regions as priorityRegions} from '../regions';
export {assessRequirements} from './domain/eligibility';

export function queryJobs(input:Query, records=jobs, cells=coverageCells):Result {
  return selectJobs(input,{jobs:records,cells,careers,regions:nationalRegions,version:catalogVersion,asOf:dataAsOf});
}
