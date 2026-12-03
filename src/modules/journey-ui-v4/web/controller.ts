import type {Facts} from '../../graduation';
import type {Command,Domain,Entry,Features,Policy,Fields,Page,Services,ViewState,Workspace} from '../contracts';
export interface AdmissionInput {province:string;year:number;subjectGroup:string;majorQuery:string;studentRank:number|null;subjects?:string[];rankByYear?:Record<number,number>;school?:string}
export interface AdmissionOption {id:string;schoolName:string;majorName:string;category:string;level:string;educationLevel?:'bachelor'|'college'|'vocational-bachelor'|null;majorCode?:string|null;subjectRequirements:string;sourceUrl:string;qualification:'eligible'|'unknown'|'ineligible';band:{label:string;hits:number|null;years:number[];hitYears?:number[]};reason:string}
export interface Match {score:number|null;factors:Record<string,number|null>;qualification:string;gaps:string[];ruleVersion:string;details?:Record<string,{label:string;points:number|null;weight:number;source:string}[]>}
export interface AcademicDraft {input:AdmissionInput;careerIds:string[];primaryCareer:string;region:string;policyVersion:string;education:'bachelor'|'vocational-bachelor'|'college';mode:string;weights:{P:number;C:number;S:number;R:number};subjectsText:string;constraints:string}
export interface JobOption {id:string;batch:string;version:string;title:string;company:string;location:string;sourceUrl:string;salary:string;shift:string;major:string;certificate:string;status:string;quotes:string[];careerId:string;inputs?:{key:string;value:string|number|boolean|string[];label:string}[];checks?:(facts:Facts)=>{label:string;status:string;detail:string}[];keywords?:{term:string;quote:string;source:string;backed:boolean}[]}
export interface PublicReads {
  admissions(input:AdmissionInput):Promise<readonly AdmissionOption[]>;
  jobs(careerId:string,region:string,cohort:number,at:string):{items:JobOption[];coverage:string;reason:string};
  match?(option:AdmissionOption,draft:AcademicDraft):Match;
}
export interface FormContext {
  features:Features;policy:Policy;  svc:Services & PublicReads; view:ViewState; work:Partial<Record<Domain,Workspace>>;
  owner:string; page:Page; render():void; say(text:string,error?:boolean):void; login():void;
  write(domain:Domain,cmd:Command):Promise<boolean>; read(domain:Domain):Promise<boolean>;
  request(input:Record<string,unknown>):Promise<unknown>;
  active(owner:string):boolean; currentTicket():number;
  confirm(message:string):boolean; askLogin():string;
}
export interface Screen {render(c:FormContext):string;submit?(c:FormContext,kind:string,f:FormData):void|Promise<void>;click?(c:FormContext,act:string,id:string):void|Promise<void>;change?(c:FormContext,name:string,value:string):void;clear():void}
export const list=(obj:Fields,key:string):string[]=>Array.isArray(obj[key])?(obj[key] as unknown[]).filter((x):x is string=>typeof x==='string'):[];
export const human=(entry:Entry,key:string,otherwise='待核实')=>{const value=entry.data[key];return typeof value==='string'&&value||otherwise;};
