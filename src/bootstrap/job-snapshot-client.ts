export { mount } from '../modules/job-refresh/web/mount';
export { boardClassification } from '../modules/career-atlas-v4/board-index';
export { applyBoardTimingReview } from '../modules/career-atlas-v4/board-timing';

declare const BOARD_CAREER_OPTIONS: readonly {id:string; name:string}[];
export const careerOptions=BOARD_CAREER_OPTIONS;
