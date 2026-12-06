import type {Job, RecruitmentKind} from '../graduation';
import rows from './data/board-reviewed.json';

export const boardReviewInstant='2026-12-06T20:15:00+08:00';

export interface BoardPosition {
  company?: string;
  title?: string;
  unit?: string;
  source?: string;
  batch?: string;
  code?: string | number;
}

interface ReviewedPosition extends Required<Omit<BoardPosition, 'code'>> {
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
  cohorts: number[];
  opensAt?: string;
  closesAt?: string;
  sourceClosed?: boolean;
  observedOpen?: boolean;
  headcount?: number;
  legacyKeys?: string[];
  timingNote?: string;
}

function positionKey(row: BoardPosition): string {
  return JSON.stringify([row.company, row.unit, row.title, row.batch, String(row.code ?? ''), row.source]);
}
const reviewed=rows as ReviewedPosition[];
const careerIndex=new Map(reviewed.map(row=>[positionKey(row),row.careerIds]));

/** Match the published board row before display aliases are applied. A notice can contain many jobs. */
export function careerIdsForPosition(row: BoardPosition): readonly string[] {
  return careerIndex.get(positionKey(row)) ?? [];
}

function reviewedJob(row: ReviewedPosition): Job {
  const {id,batch,careerIds,title,location,regionCodes,provinces,kind,cohorts,education,major,experience}=row;
  const closedAtReview=row.sourceClosed && (!row.closesAt || row.closesAt>boardReviewInstant);
  const closesAt=closedAtReview ? boardReviewInstant : row.closesAt;
  const timingEvidence=row.timingNote ?? (row.sourceClosed ? '国聘职位详情已结束报名。' :
    row.observedOpen ? '按国聘职位详情的报名状态及起止时间核对。' : '原文未明确报名起止时间。');
  return {
    id,batch,careerIds,title,location,regionCodes,provinces,kind,cohorts,
    version:'board-20261206',versionAt:boardReviewInstant,verifiedAt:'2026-12-06',
    sourceUrl:row.source,company:row.employer,classificationEvidence:row.evidence,
    dateOffset:'+08:00',timingEvidence,education,major,experience,
    certificate:row.certificate ?? '详见原文',shift:'详见原文',salary:'详见原文',
    requirements:[{id:'source-conditions',quote:'请核对用人单位原文的学历、专业、经验及其他适用条件。',priority:'hard',when:'application',mode:'all',conditions:[]}],
    ...(row.opensAt && {opensAt:row.opensAt}),
    ...(closesAt && {closesAt}),
    ...(row.observedOpen && {openEvidenceAt:boardReviewInstant}),
    ...(row.headcount!==undefined && {headcount:row.headcount}),
    ...(row.legacyKeys && {legacyKeys:row.legacyKeys})
  };
}

/** Includes corrective revisions with empty careerIds for old assignments lacking duty evidence. */
export const verifiedBoardJobs: readonly Job[]=reviewed.map(reviewedJob);

