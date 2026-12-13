export type EducationLevel = 'bachelor' | 'vocational-bachelor' | 'college';
export type Phase = 'foundation' | 'project' | 'internship' | 'job';
export type Batch = 'v3' | 'planned' | 'added';
export interface LearningTask {
  id:string;
  phase:Phase;
  action:string;
  deliverable:string;
}
export interface QualificationSource {title:string;url:string;scope:string;checkedAt:string}
export interface AtlasCareer {
  id:string;
  name:string;
  group:string;
  batch:Batch;
  duty:string;
  requirement:string;
  evidence:string;
  qualification:string;
  qualificationSources:readonly QualificationSource[];
  industry:string;
  aiSupport:string;
  onsite:string;
  sourceUrl:string;
  sourceTitle:string;
  sourceScope:string;
  directions:readonly {id:string;name:string;href?:string;stageSource?:{id:string;name:string;title:string;url:string;scope:string;checkedAt:string}}[];
  tasks:readonly LearningTask[];
}
export interface AtlasMajor {
  level:EducationLevel;
  code:string;
  name:string;
  group:string;
  category:string;
  version:string;
  sourceUrl:string;
  locator:string;
}
export interface MajorMatch {kind:"direct"|"related";careerId:string;reason:string;sourceUrl:string}
export interface MajorExploration {
  state:'direct'|'related'|'pending';
  matches:MajorMatch[];
}
export interface AtlasCity {
  code:string; name:string; province:string; asOf:string; sourceUrl:string;
  industry:string; supply:string; salary:string; competition:string; flow:string;
}
export type SourceKind='school'|'certificate'|'enterprise'|'public-recruitment'|'city'|'opportunity';
import type {RecruitmentFields} from './domain/recruitment';
export interface PilotSource extends RecruitmentFields {
  id:string; careerId:string; regionCode:string; kind:SourceKind; status:'reference'|'historical'|'dated-opening';
  title:string; publisher:string; sourceUrl:string; publishedAt:string; asOf:string; scope:string; excerpt:string;
  qualification?:string;
  opensAt?:string; closesAt?:string; school?:string; majorCode?:string; validFrom?:string; validThrough?:string;
  archiveUrl?:string; fieldLocator?:string; employer?:string; sourceType?:string; education?:string;
}
