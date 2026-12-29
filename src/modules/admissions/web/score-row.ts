import type {ScoreYear} from '../domain/score-metrics.ts';
import type {Trend} from '../domain/hn-trend.ts';

export function trendYear(r:Trend['rows'][number]):ScoreYear{
  return {year:r.year,seats:r.seats,score:r.score,rank:r.rank,gap:r.rankDelta,equivalent:r.equivalent,
    delta:r.scoreDelta===null?null:Number(r.scoreDelta.toFixed(1))};
}

export function scoreRow(doc:Document,s:ScoreYear,level:'group'|'major'|'school',style:'rec-year'|'md-year'|'vs-year'){
  const row=doc.createElement('div');
  row.className='score-year '+style;
  row.dataset.year=String(s.year);
  row.dataset.level=level;
  const gap=style==='rec-year'?' ':'';
  const amount=(n:number|null,unit:string)=>n===null?'—':n+gap+unit;
  const signed=(d:number|null,more:string,less:string,tie:string,unit:string)=>
    d===null?'—':d===0?tie:(d>0?more:less)+gap+amount(Math.abs(d),unit);
  const cells=[
    [String(s.year).slice(-2)+'年招生',amount(s.seats,'人')],
    ['最低分',amount(s.score,'分')],['最低位次',amount(s.rank,'名')],
    ['比我位次',signed(s.gap,'靠后','靠前','同位次','名')],
    ['等效分',amount(s.equivalent,'分')],['等效分差',signed(s.delta,'高','低','同分','分')]
  ] as const;
  for(const [label,value] of cells){
    const cell=doc.createElement('span'),number=doc.createElement('b');
    number.textContent=value;
    cell.append(label+(style==='vs-year'?' ':''),number);row.append(cell);
  }
  if(s.comparisonNote){
    const note=doc.createElement('small');
    note.className='rec-comparison';
    note.textContent=s.comparisonNote;
    note.style.gridColumn='1 / -1';
    note.style.whiteSpace='normal';
    row.append(note);
  }
  if(s.rankConflict){
    const note=doc.createElement('small');
    note.className='rec-warning';
    note.textContent=s.year+' 年位次与适用的分段口径不符，暂停换算。';
    note.style.gridColumn='1 / -1';
    row.append(note);
  }
  return row;
}
