import {boardReviewInstant,reviewedPositionFor,type BoardPosition} from './board-index';

export interface BoardTimingRow extends BoardPosition {
  verifiedAt?:string|null;
  deadlineAt?:string|null;
  deadline?:string|null;
  time?:string|null;
  deadlineTime?:string|null;
  opens?:string|null;
  sourceStatus?:string|null;
  archived?:boolean;
  closed?:boolean;
}

const reviewTime=Date.parse(boardReviewInstant);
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
  const review=reviewedPositionFor(row);
  if(!Number.isFinite(now)||now<reviewTime||!review)return row;
  if(!review.closesAt&&!review.sourceClosed)return row;
  if(beijingTime(row.verifiedAt??'')>reviewTime)return row;
  const closesAt=review.sourceClosed&&(!review.closesAt||beijingTime(review.closesAt,true)>reviewTime)
    ?boardReviewInstant:review.closesAt!;
  const closedByReview=beijingTime(closesAt,true)<=now;
  if(!closedByReview && (row.closed||row.archived||['closed','已结束','已截止','原岗位页已下线'].includes(row.sourceStatus??'')||oldCutoff(row)<=now))return row;
  const time=closesAt.slice(11,19);
  return {...row,...(review.opensAt&&{opens:review.opensAt}),deadlineAt:closesAt,deadline:closesAt.slice(0,10),
    deadlineTime:time,time,verifiedAt:boardReviewInstant,
    ...(closedByReview?{sourceStatus:'已截止'}:review.observedOpen?{sourceStatus:'open'}:{})};
}
