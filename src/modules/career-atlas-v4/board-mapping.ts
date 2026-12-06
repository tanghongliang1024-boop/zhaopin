import type {Job, RecruitmentKind, Requirement} from '../graduation';
import {boardReviewInstant,type BoardPosition} from './board-index';
export {careerIdsForPosition} from './board-index';
export type {BoardPosition} from './board-index';
import identities from './data/board-identities.json';
import details from './data/board-reviewed.json';

export {boardReviewInstant};

interface ReviewedPosition extends Required<Pick<BoardPosition, 'company' | 'title' | 'unit' | 'source' | 'batch'>> {
  code: string;
  id: string;
  careerIds: string[];
  evidence: string;
  employer: string;
  location: string;
  regionCodes: string[];
  provinces: string[];
  kind: RecruitmentKind;
  education: string;
  major: string;
  experience: string;
  certificate?: string;
  onsite?: string;
  shift?: string;
  minimumEducation?: string;
  educationQuote?: string;
  cohorts: number[];
  opensAt?: string;
  closesAt?: string;
  sourceClosed?: boolean;
  observedOpen?: boolean;
  headcount?: number;
  legacyKeys?: string[];
  timingNote?: string;
}

const postingDetails=new Map(details.map(row=>[row.id,row]));
const reviewed:ReviewedPosition[]=identities.map(identity=>{
  const detail=postingDetails.get(identity.id);
  if (!detail) throw new Error('缺少已核实岗位条款: '+identity.id);
  return {...identity,...detail,kind:detail.kind as RecruitmentKind};
});

function reviewedJob(row: ReviewedPosition): Job {
  const {id,batch,careerIds,title,location,regionCodes,provinces,kind,cohorts,education,major,experience}=row;
  const closedAtReview=row.sourceClosed && (!row.closesAt || row.closesAt>boardReviewInstant);
  const closesAt=closedAtReview ? boardReviewInstant : row.closesAt;
  const timingEvidence=row.timingNote ?? (row.sourceClosed ? '国聘职位详情已结束报名。' :
    row.observedOpen ? '按国聘职位详情的报名状态及起止时间核对。' : '原文未明确报名起止时间。');
  const requirements:Requirement[]=[];
  if (row.minimumEducation && row.educationQuote) {
    requirements.push({id:'minimum-education',quote:row.educationQuote,priority:'hard',when:'application',mode:'all',
      conditions:[{key:'education',operator:'atLeast',value:row.minimumEducation}]});
  }
  requirements.push({id:'source-conditions',quote:'请核对用人单位原文的学历、专业、经验及其他适用条件。',priority:'hard',when:'application',mode:'all',conditions:[]});
  return {
    id,batch,careerIds,title,location,regionCodes,provinces,kind,cohorts,
    version:'board-20261206',versionAt:boardReviewInstant,verifiedAt:'2026-12-06',
    sourceUrl:row.source,company:row.employer,classificationEvidence:row.evidence,
    dateOffset:'+08:00',timingEvidence,education,major,experience,
    certificate:row.certificate ?? '详见原文',shift:row.shift ?? '详见原文',salary:'详见原文',
    requirements,
    ...(row.onsite && {onsite:row.onsite}),
    ...(row.opensAt && {opensAt:row.opensAt}),
    ...(closesAt && {closesAt}),
    ...(row.observedOpen && {openEvidenceAt:boardReviewInstant}),
    ...(row.headcount!==undefined && {headcount:row.headcount}),
    ...(row.legacyKeys && {legacyKeys:row.legacyKeys})
  };
}

/** Includes corrective revisions with empty careerIds for old assignments lacking duty evidence. */
export const verifiedBoardJobs: readonly Job[]=reviewed.map(reviewedJob);

