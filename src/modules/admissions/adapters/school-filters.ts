import {getSchoolProfile,type SchoolProfileSchool} from '../domain/school-profile';
import registry from './school-designations.json';

export function resolveSchool(school:SchoolProfileSchool){
  const {ownership,category,featureTags}=getSchoolProfile(school,registry);
  return {ownership,category,features:featureTags.map(t=>t.label)};
}
