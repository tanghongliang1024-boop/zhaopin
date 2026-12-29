import type {Fact} from './simulation.ts';

export function grouped(province: string, track: string): boolean {
  return ['湖南','湖北','江西'].includes(province) && track === '新高考选科';
}

// Scope by province, year and category before looking up a score or reversing a rank.
export function rankMatch(scoped:readonly Fact[],scoreInput:number|null,rankInput:number|null) {
  const points = scoped.filter(r => r.type==='rank' && r.batch==='普通高考' && !r.isRange && !r.scoreLabel
    && Number.isInteger(r.score) && r.score!>=0 && r.score!<=750 && Number.isSafeInteger(r.count) && Number.isSafeInteger(r.cumulative)
    && r.count!>0 && r.cumulative!>=r.count!);
  const ranks=points.filter(r=> (scoreInput!==null ? r.score===scoreInput : rankInput!==null && rankInput<=r.cumulative! && rankInput>r.cumulative!-r.count!));
  const row = ranks.length===1 ? ranks[0] : undefined;
  const range: [number,number]|null = row ? [row.cumulative!-row.count!+1,row.cumulative!] : null;
  return {row,range,points};
}
