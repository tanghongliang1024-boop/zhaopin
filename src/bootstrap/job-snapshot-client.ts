export { mount } from '../modules/job-refresh/web/mount';
export { careerIdsForPosition } from '../modules/career-atlas-v4/board-mapping';

declare const BOARD_CAREER_OPTIONS: readonly {id:string; name:string}[];
export const careerOptions=BOARD_CAREER_OPTIONS;
