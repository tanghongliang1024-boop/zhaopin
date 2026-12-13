import type {Facts} from '../graduation';
export type Domain='admissions'|'career';
export type Page='explore'|'admissions'|'study'|'jobs'|'personal'|'staff';
export type Atom=string|number|boolean|null;
export type Value=Atom|Value[]|{[key:string]:Value};
export type Fields=Record<string,Value>;
export interface Entry {id:string;version:number;createdAt?:string;data:Fields;hidden?:boolean;state?:string}
export interface Workspace {revision:number;records:Record<string,Entry[]>;consents:Record<string,boolean>;roles:{role:string;scope:string}[];opportunities:Entry[];notifications:Entry[]}
export interface Command {type:string;id?:string;data?:Fields}
export interface Account {ready():Promise<unknown>;user():{id:string}|null;subscribe(listener:(user:{id:string}|null)=>void):()=>void;login():void;afterErase?():Promise<unknown>;rpc(input:Record<string,unknown>):Promise<unknown>}
export interface Career {id:string;name:string;group:string;duty:string;requirement:string;evidence:string;sourceUrl:string;qualification:string;industry:string;aiSupport:string;onsite:string;directions:readonly {id:string;name:string;href?:string;stageSource?:{id:string;name:string;title:string;url:string;scope:string;checkedAt:string}}[];qualificationSources?:readonly {title:string;url:string;scope:string;checkedAt:string}[];tasks:readonly {id:string;phase:string;action:string;deliverable:string}[]}
export interface City {code:string;name:string;province:string;asOf:string;sourceUrl:string;industry:string;supply:string;salary:string;competition:string;flow:string}
export interface Major {code:string;name:string;level:'bachelor'|'vocational-bachelor'|'college';group:string;version:string;sourceUrl:string}
import type {RecruitmentFields, RecruitmentBasis} from '../career-atlas-v4';
export interface Source extends RecruitmentFields {id:string;careerId:string;regionCode:string;kind:string;title:string;publisher:string;sourceUrl:string;publishedAt:string;scope:string;excerpt:string;status?:string;opensAt?:string;closesAt?:string;validFrom?:string;validThrough?:string;education?:string;cohort?:number;cohorts?:readonly number[];schoolName?:string;majorName?:string;positionCode?:string;school?:string;majorCode?:string;fieldLocator?:string}
export interface Atlas {version:string;regions?:readonly {code:string;name:string;province:string}[];careers:readonly Career[];cities:readonly City[];majors:readonly Major[];sources:readonly Source[];
  exploreMajor(level:Major['level'],code:string):{state:string;matches:readonly {careerId:string;reason:string;sourceUrl:string;kind?:string}[]};skills?(term:string):readonly Career[];coverage?(level:Major['level']):{version:string;total:number;direct:readonly string[];related:readonly string[];pending:readonly string[]}}
export interface Features {recommendations:boolean;transfer:boolean;notifications:boolean;schoolReports:boolean}
export type Policy=Record<'admissions'|'study'|'career',{id:string;ruleVersion:string;phase:string;weights:{P:number;C:number;S:number;R:number}}|null>;
export interface MarketCity {code:string;coverage:string;observedOpen:number;sourceUrls:readonly string[];asOf:string|null;reason:string;searchUrl:string;salaryN:number;excludedSalary:number;quartiles:readonly number[]|null;employers:number;competition:{period:string;applications:number;seats:number;ratio:number}|null}
export interface Services {market?(careerId:string,cohort:number,at:string,regions:string[]):{cities:MarketCity[];uniqueOpen:number;windowDays:number;asOf:string};policy():Promise<Policy>;features():Promise<Features>;account:Account;atlas:Atlas;now():Date;id():string}
export function entries(w:Workspace|undefined,key:string){return w?.records[key]??[];}
export function latest(w:Workspace|undefined,key:string){
  const seen=new Set<string>();
  return entries(w,key).filter(row=>{if(seen.has(row.id))return false;seen.add(row.id);return true;});
}
export function value(row:Entry|undefined,key:string):string{
  const v=row?.data[key];return typeof v==='string'||typeof v==='number'?String(v):'';
}
export interface ViewState {cohort:number;skillTerm:string;careerId:string;region:string;otherRegion:string;majorText:string;majorLevel:Major['level'];majorCode:string}
export interface AdmissionInput {province:string;year:number;subjectGroup:string;majorQuery:string;studentRank:number|null;subjects?:string[];rankByYear?:Record<number,number>;school?:string}
export interface AdmissionOption {id:string;schoolName:string;majorName:string;category:string;level:string;educationLevel?:'bachelor'|'college'|'vocational-bachelor'|null;majorCode?:string|null;catalogMajorCode?:string|null;catalogSourceUrl?:string|null;nationalSourceUrl?:string|null;history?:readonly {year:number;unit:string;scope:string;kind:string;studentRank:number|null;referenceRank:number|null;source:string}[];subjectRequirements:string;sourceUrl:string;qualification:'eligible'|'unknown'|'ineligible';band:{label:string;hits:number|null;years:number[];hitYears?:number[]};reason:string}
export interface Match {score:number|null;factors:Record<string,number|null>;qualification:string;gaps:string[];ruleVersion:string;details?:Record<string,{label:string;points:number|null;weight:number;source:string}[]>}
export interface AcademicDraft {input:AdmissionInput;careerIds:string[];primaryCareer:string;scoreCareer:string;region:string;policyVersion:string;education:'bachelor'|'vocational-bachelor'|'college';mode:string;weights:{P:number;C:number;S:number;R:number};subjectsText:string;constraints:string}
export interface JobOption {id:string;recruitmentBasis?:RecruitmentBasis;timingEvidence?:string;reviewNote?:string;batch:string;version:string;title:string;company:string;location:string;sourceUrl:string;salary:string;shift:string;major:string;certificate:string;status:string;quotes:string[];careerId:string;regionCodes?:readonly string[];inputs?:{key:string;value:string|number|boolean|string[];label:string}[];checks?:(facts:Facts)=>{label:string;status:string;detail:string;priority?:'hard'|'preferred';when?:'application'|'onboarding';keys?:readonly string[]}[];keywords?:{term:string;quote:string;source:string;backed:boolean}[]}
export interface PublicReads {
  admissions(input:AdmissionInput):Promise<readonly AdmissionOption[]>;
  jobs(careerId:string,region:string,cohort:number,at:string):{items:JobOption[];coverage:string;reason:string};
  match?(option:AdmissionOption,draft:AcademicDraft):Match;
}
