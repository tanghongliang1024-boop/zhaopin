import {boardReviewInstant,reviewedPositionFor,type BoardPosition} from './board-index';
import previousCutoffs from './data/board-superseded-cutoffs.json';

export interface BoardTimingRow extends BoardPosition {
  verifiedAt?:string|null;
  deadlineAt?:string|null;
  deadline?:string|null;
  time?:string|null;
  deadlineTime?:string|null;
  opens?:string|null;
  sourceStatus?:string|null;
  requirements?:string|null;
  timingNote?:string|null;
  archived?:boolean;
  closed?:boolean;
}

const reviewTime=Date.parse(boardReviewInstant);
const universityExpiration=Date.parse('2026-12-30T23:59:00+08:00');
// The previous deadlines come from the raw board snapshot, before the Dec 6 source review.
const superseded=new Map(Object.entries(previousCutoffs).map(([id,end])=>[id,Date.parse(end)]));
const dateOnly=/^\d{4}-\d{2}-\d{2}$/;

// Older board data uses Beijing local dates or timestamps without an offset.
function beijingTime(value:string,throughDay=false) {
  if(dateOnly.test(value))return Date.parse(value+'T00:00:00+08:00')+(throughDay?86400000:0);
  const stamp=value.replace(' ','T');
  return Date.parse(/(?:Z|[+-]\d\d:\d\d)$/.test(stamp)?stamp:stamp+'+08:00');
}
function oldCutoff(row:BoardTimingRow) {
  const end=beijingTime(row.deadlineAt??'',true);
  if(Number.isFinite(end))return end;
  const time=row.deadlineTime||row.time;
  return beijingTime(row.deadline&&time?row.deadline+'T'+time:row.deadline??'',true);
}

/** Apply a published source observation to its exact board row before employer aliases. */
export function applyBoardTimingReview<T extends BoardTimingRow>(row:T,now:number):BoardTimingRow&T {
  if(!Number.isFinite(now)||now<reviewTime)return row;
  const newer=beijingTime(row.verifiedAt??'')>reviewTime;
  const review=reviewedPositionFor(row);
  // The three original notices in positions.js date the university posting, not the application.
  // Retain the source wording and platform time, but do not feed them to the deadline parser.
  if(!review?.closesAt&&!review?.sourceClosed){
    const platformOnly=review?.id==='board-wtd-2027-embedded' ||
      (row.source?.startsWith('https://jy.scu.edu.cn/index/index/employjobdetail.html?') &&
       row.requirements?.includes('截止日期为四川大学职位页有效期。'));
    if(!platformOnly||(!row.deadlineAt&&!row.deadline))return row;
    // A refresh of verifiedAt alone leaves the original university expiration unchanged.
    if(newer&&oldCutoff(row)!==universityExpiration)return row;
    const original=row.deadlineAt||[row.deadline,row.deadlineTime||row.time].filter(Boolean).join(' ');
    return {...row,deadlineAt:'',deadline:'',deadlineTime:'',time:'',
      timingNote:'报名期限待核实。四川大学职位页有效期'+(original?'为 '+original:'')+'，用人单位未明确报名截止时间。'};
  }
  // The exact job identity already matched. Re-importing a superseded instant is not
  // a new deadline even if its verification timestamp or timezone representation changed.
  if(newer&&oldCutoff(row)!==superseded.get(review.id))return row;
  const closesAt=review.sourceClosed&&(!review.closesAt||beijingTime(review.closesAt,true)>reviewTime)
    ?boardReviewInstant:review.closesAt!;
  const closedByReview=beijingTime(closesAt,true)<=now;
  if(!closedByReview && (row.closed||row.archived||['closed','已结束','已截止','原岗位页已下线'].includes(row.sourceStatus??'')||oldCutoff(row)<=now))return row;
  const time=closesAt.slice(11,19);
  return {...row,...(review.opensAt&&{opens:review.opensAt}),deadlineAt:closesAt,deadline:closesAt.slice(0,10),
    deadlineTime:time,time,verifiedAt:boardReviewInstant,
    ...(closedByReview?{sourceStatus:'已截止'}:review.observedOpen?{sourceStatus:'open'}:{})};
}
