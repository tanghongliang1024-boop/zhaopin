import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {describe,expect,it} from 'vitest';
import {applyBoardTimingReview,type BoardTimingRow} from '../../src/modules/career-atlas-v4/board-timing';
import {loadLegacy} from './legacy-harness';

const context=vm.createContext({window:{POSITIONS:[] as BoardTimingRow[]}});
for(const name of ['jobs.js','positions.js','workbook.js'])vm.runInContext(readFileSync('dist/'+name,'utf8'),context);
const rows=context.window.POSITIONS as BoardTimingRow[];
function original(code:string) {
  const role=rows.find(r=>r.code===code);
  if(!role)throw Error('Missing shipped board row '+code);
  return role;
}
const now=Date.parse('2026-12-06T20:15:00+08:00');
const {Deadlines}=loadLegacy('deadlines.js');

describe('reviewed dates and the recruiting board',()=>{
  it.each([
    ['221723853682902517','2026-12-01T12:39:12+08:00'],
    ['221723851115988469','2026-12-01T12:39:29+08:00'],
    ['221723850059023861','2026-12-01T12:39:39+08:00'],
    ['217158527993512943','2026-12-02T10:30:50+08:00'],
    ['225413387322917926','2026-12-02T15:02:14+08:00']
  ])('removes %s from the offline in-recruitment count and calendar at review publication',(code,end)=>{
    const row=original(code), before=applyBoardTimingReview(row,now-1);
    expect(before).toBe(row);
    expect(Deadlines.info(before,now-1)).toMatchObject({state:'open',listed:true});
    const current=applyBoardTimingReview(row,now);
    expect(current.deadlineAt).toBe(end);
    expect(current.source).toBe(row.source);
    expect(Deadlines.info(current,now)).toMatchObject({state:'closed',listed:false,canCalendar:false,cutoff:Date.parse(end)});
  });
  it('preserves changed or newer job-specific observations and only overrides an older one',()=>{
    const job=original('221723853682902517');
    const stale={...job,verifiedAt:'2026-12-05',sourceStatus:'open',applyUrl:'https://example.org/jobs/apply'};
    const corrected=applyBoardTimingReview(stale,now);
    expect(corrected).toMatchObject({deadlineAt:'2026-12-01T12:39:12+08:00',verifiedAt:'2026-12-06T20:15:00+08:00',source:stale.source,applyUrl:stale.applyUrl});
    for(const verifiedAt of ['2026-12-07','2026-12-06T12:16:00Z']){
      const fresh={...stale,verifiedAt,deadlineAt:'2026-12-10T18:00:00+08:00'};
      expect(applyBoardTimingReview(fresh,Date.parse('2026-12-07T15:00:00+08:00'))).toBe(fresh);
    }
    for(const changed of [{source:'https://example.org/other'},{code:'other'},{batch:'其他批次'}]){
      const other={...stale,...changed};
      expect(applyBoardTimingReview(other,now)).toBe(other);
    }
  });
  it('reads the corrected open period but never revives a withdrawn or already expired job',()=>{
    const job=original('217493866691953940');
    const open=applyBoardTimingReview({...job,deadlineAt:'2027-01-31T23:59:59+08:00'},now);
    expect(open).toMatchObject({deadlineAt:'2026-12-07T23:59:59+08:00',opens:'2026-09-09T00:00:00+08:00'});
    expect(Deadlines.info(open,Date.parse('2026-12-07T23:59:59+08:00')).listed).toBe(false);
    for(const extra of [{sourceStatus:'closed'},{archived:true},{closed:true},{deadlineAt:'2026-12-05T18:00:00+08:00'},{deadlineAt:'',deadline:'2026-12-05',time:''}]){
      const removed={...job,...extra};
      expect(Deadlines.info(applyBoardTimingReview(removed,now),now).listed).toBe(false);
    }
  });
});
