export type RecruitmentKind = 'graduate' | 'internship' | 'traineeship' | 'experienced' | 'unknown';
export type Status = 'open' | 'closed' | 'withdrawn' | 'upcoming' | 'unknown';
export type Coverage = 'unreviewed' | 'partial' | 'complete' | 'unavailable';
export interface Condition {key:string; operator:'equals'|'atLeast'|'oneOf'; value:string|number|boolean|string[];openList?:boolean}
export interface Requirement {id:string; origin?:'source'|'summary'|'editorial'; quote:string; priority:'hard'|'preferred'; when:'application'|'onboarding'; mode:'any'|'all'; conditions:Condition[]}
export interface Fact {value:string|number|boolean; source:'self'|'verified'; detail?:string}
export type Facts = Readonly<Record<string,Fact>>;
export interface Job {
  recruitmentTrack?:'enterprise'|'public-recruitment';
  reviewNote?:string;
  id:string; batch:string; version:string; versionAt:string; verifiedAt:string; careerIds:string[]; title:string; company:string; location:string; regionCodes:string[]; provinces?:string[];
  kind:RecruitmentKind; cohorts:number[]; sourceUrl:string; opensAt?:string; closesAt?:string; dateOffset?:string; withdrawn?:boolean; reopened?:boolean; openEvidenceAt?:string; headcount?:number;
  timingEvidence:string; requirements:Requirement[]; education:string; major:string; experience:string; certificate:string; shift:string; salary:string; learningTask?:string; legacyKeys?:string[];
  training?:string; onsite?:string; classificationEvidence?:string;
}
export interface Career {id:string;name:string;group:string;evidence:string;sourceUrl:string;onsite?:string;aiSupport?:string}
export interface CoverageCell {careerId:string;regionCode:string;cohort:number;state:Coverage;asOf:string;reason:string;sourceUrls:string[]}
export interface Query {careerId?:string;regionCode?:string;province?:string;cohort:number;at:string;kind?:RecruitmentKind;openOnly?:boolean}
export interface Result {items:{job:Job;status:Status;eligible:boolean}[];openCount:number;coverage:Coverage;asOf:string;catalogVersion:string;coverageReason:string;searchUrl:string;coverageSources:string[];lastCheckedAt:string|null}
export interface Assessment {summary:string;items:{requirement:Requirement;label:string;detail:string}[]}
