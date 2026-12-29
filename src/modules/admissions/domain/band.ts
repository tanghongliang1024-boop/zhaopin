/** The practice thresholds are shared. Each caller supplies its own verified benchmark. */
export function practiceBand(delta:number|null){
  return delta===null||!Number.isFinite(delta)?'待核':delta < -20?'高风险':delta<0?'冲':delta<10?'稳':'保';
}
export function professionalBand(score:number|null,row:{score:number|null;rankConflict?:boolean}){
  if(score===null||score<0||score>750||row.score===null||row.score<=0||row.score>750||row.rankConflict)return '待核';
  return practiceBand(score-row.score);
}
