import identities from './school-identities.json';
import {schoolNameFilter} from './domain/school-query';

// The standalone journey bundle has no admissions-page globals.
export function schoolPlanFilter(name:string){
  return schoolNameFilter(name,identities);
}
export { getSchoolProfile } from './domain/school-profile';
export { renderSchoolProfile } from './web/school-profile';
export type { DesignationKey, VerificationStatus, SchoolProfileSchool, ProfileSource, DesignationList, ProvincialDesignation, SchoolRegistry, DesignationResult, SchoolProfile } from './domain/school-profile';
