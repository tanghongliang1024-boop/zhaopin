// Public lookup contract for the standalone journey client.
import identities from './school-identities.json';
import {schoolNameFilter} from './domain/school-query';

// The standalone journey bundle has no admissions-page globals.
export function schoolPlanFilter(name:string){
  return schoolNameFilter(name,identities);
}
