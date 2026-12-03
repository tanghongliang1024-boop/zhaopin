export type Domain='admissions'|'career';
export type Purpose='transfer'|'operations'|'school'|'calibration';
export type Role='operator'|'editor'|'reviewer'|'publisher'|'counselor'|'schoolAdmin';
export type Data=Record<string,unknown>;
export interface Entry {id:string;version:number;createdAt?:string;data:Data;hidden?:boolean}
export interface ConsentChange {purpose:Purpose|'growth';enabled:boolean;at:string;policyVersion:string}
export interface Workspace {
  consentHistory?:ConsentChange[];
  revision:number;records:Record<string,Entry[]>;consents:Record<Purpose,boolean>;
  roles:{role:Role;scope:string}[]; opportunities:Entry[];notifications:Entry[];
}
export interface Command {type:string;id?:string;data?:Data}
export type Envelope=
  |{op:'read';domain:Domain}
  |{op:'mutate';domain:Domain;commandId:string;expectedRevision:number;command:Command}
  |{op:'legacy.read'}
  |{op:'legacy.save';key:string;value:unknown;expectedRevision:number;commandId:string}
  |{op:'report';audience:'operations'|'school'|'calibration';period:string;scope?:string};
export type ReportStatus='ready'|'observing'|'empty'|'suppressed';
export interface Flow {major:string;career:string;region:string;count:number;}
export interface FlowReport {scope:string;cohort:number|null;status:ReportStatus;total?:number;unknown?:number;rows?:Flow[];}
export interface Report {period:string;flows?:FlowReport;groups:{metric:string;status:'ready'|'observing'|'empty'|'suppressed';numerator?:number;denominator?:number;unknown?:number}[]}

// The server validates fields at the boundary. These names are shared with the browser.
// Fields identifying the owner, verification, roles or authority are never supplied by a caller.
export const entryFields={
  decision:['careerIds','primaryCareer','directionId','region','major','province','rank','score','subjects','weights','scheme','reason','catalogVersion','scoreVersion','rulesVersion','sources','preferences','year','school','education','planIds','constraints','scores','evidence','sourceVersion'],
  admission:['school','major','education','entryMonth','graduationMonth','cohort','decisionId','status'],
  profile:['careerIds','primaryCareer','careerId','directionId','region','term','termCalendar','major','education','phase','stage','cohort','graduationMonth','school','subjects','preferences','reason','previousVersion'],
  plan:['careerId','directionId','term','taskId','title','phase','status','dueDate','note','deliverable','requirementId'],
  evidence:['careerId','directionId','type','title','contribution','verification','verificationMethod','url','occurredOn','term','taskId','requirementId'],
  assessment:['planId','evidenceId','profileId'],
  subscription:['eventId','version','leadHours'],
  offer:['careerId','title','employer','region','salary','benefits','shift','expiresAt','status','applicationId','origin','salaryPeriod'],
  application:['careerId','directionId','jobId','batch','version','title','stage','origin','sourceUrl','region','reason','profileId','profileVersion','keywords','intent','terms','scoreVersion','interviewAt'],
  outcome:['status','careerId','directionId','region','month','origin','applicationId','employer','cohort'],
  primary:['applicationId','cohort'],
  warning:['objectId','context','category','ruleVersion'],
  choice:['objectId','context','warningId','replacementId'],
  opportunity:['organizer','venue','cohort','term','title','careerId','region','startAt','endAt','sourceUrl','status','kind','version'],
  correction:['objectId','sourceUrl','reason','status'],
  calibration:['phase','weights','title','reason','sourceUrl','ruleVersion','baseline','holdout','validation','evidence','cohort','previousVersion','releaseId']
} as const;
export type EntryGroup=keyof typeof entryFields;
export const deletable:readonly EntryGroup[]=['profile','plan','evidence','subscription','offer','opportunity','primary'];
export const purposes:readonly Purpose[]=['transfer','operations','school','calibration'];
export const transferable=['major','region','careerIds','primaryCareer','directionId','education','province','subjects','school'] as const;
