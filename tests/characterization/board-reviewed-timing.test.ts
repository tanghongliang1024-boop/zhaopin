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

describe('job page validity is not the employer application deadline',()=>{
  const at=Date.parse('2026-12-12T20:27:00+08:00');
  // Original public wording explicitly identifies the university page's expiration.
  const notices=rows.filter(row=>(row as {requirements?:string}).requirements?.includes('截止日期为四川大学职位页有效期。'));
  it('keeps all three original notices but removes their platform cutoffs from job status and reminders',()=>{
    expect(notices.map(r=>r.title).sort()).toEqual(['软件研发（C/C++/JAVA/H5/Python等）','硬件工程师','嵌入式软件工程师'].sort());
    for(const raw of notices){
      const input=Object.freeze({...raw});
      const reviewed=applyBoardTimingReview(input,at);
      expect(reviewed.source).toBe(input.source);
      expect(input.deadline).toBe('2026-12-30');
      expect(Deadlines.info(reviewed,at)).toMatchObject({state:'unknown',listed:true,canCalendar:false,cutoff:null});
      expect(Deadlines.info(reviewed,at).display).toContain('职位页有效期');
      expect(Deadlines.calendar(reviewed,at)).toBe('');
      expect(Deadlines.info(reviewed,Date.parse('2027-01-01T00:00:00+08:00')).state).toBe('unknown');
    }
  });
  it('does not turn a metadata refresh into a deadline or lose the platform date on a second pass',()=>{
    for(const raw of notices){
      const refreshed=applyBoardTimingReview({...raw,verifiedAt:'2026-12-09'},at);
      expect(Deadlines.info(refreshed,at).state).toBe('unknown');
      expect(applyBoardTimingReview(refreshed,at).timingNote).toContain('2026-12-30');
    }
  });
  it.each([
    {deadlineTime:'23:59:00'},
    {deadlineAt:'2026-12-30T23:59:00+08:00'},
    {deadlineAt:'2026-12-30T15:59:00Z'},
    {deadlineAt:'2026-12-30 23:59'}
  ])('treats a re-encoded university expiration as the same instant after a refresh %o',change=>{
    expect(notices).toHaveLength(3);
    for(const raw of notices){
      const row=Object.freeze({...raw,verifiedAt:'2026-12-09',...change});
      const reviewed=applyBoardTimingReview(row,at);
      expect(Deadlines.info(reviewed,at)).toMatchObject({state:'unknown',listed:true,canCalendar:false,cutoff:null});
      expect(Deadlines.calendar(reviewed,at)).toBe('');
      expect(reviewed.source).toBe(row.source);
      expect(reviewed.requirements).toBe(row.requirements);
      expect(reviewed.timingNote).toContain('职位页有效期');
      const updated={...row,deadlineAt:'2026-12-30T18:00:00+08:00'};
      expect(applyBoardTimingReview(updated,at)).toBe(updated);
      expect(Deadlines.info(updated,at)).toMatchObject({state:'open',canCalendar:true});
    }
  });
  it('preserves newer employer corrections, unrelated notices and explicit closures',()=>{
    const row=notices.find(r=>r.title==='嵌入式软件工程师')!;
    expect(row).toBeDefined();
    const later={...row,deadline:'2027-01-08',deadlineAt:'2027-01-08T12:00:00+08:00',verifiedAt:'2026-12-09'};
    expect(applyBoardTimingReview(later,at)).toBe(later);
    expect(Deadlines.info(later,at)).toMatchObject({state:'open',canCalendar:true});
    for(const extra of [{archived:true},{closed:true},{sourceStatus:'已截止'}]){
      const current=applyBoardTimingReview({...row,...extra},at);
      expect(Deadlines.info(current,at)).toMatchObject({state:'closed',canCalendar:false});
    }
    const other={...row,source:'https://example.test/corrected',batch:'另一批次'};
    expect(applyBoardTimingReview(other,at)).toBe(other);
  });
});

describe('reviewed dates and the recruiting board',()=>{
  // All six corrected publication times that differ from the shipped board snapshot.
  it.each([
    ['221723853682902517','2027-07-30','2026-12-01T12:39:12+08:00'],
    ['221723851115988469','2027-07-30','2026-12-01T12:39:29+08:00'],
    ['221723850059023861','2027-07-30','2026-12-01T12:39:39+08:00'],
    ['217158527993512943','2026-12-06','2026-12-02T10:30:50+08:00'],
    ['225413387322917926','2027-01-31','2026-12-02T15:02:14+08:00'],
    ['218191542152594982','2026-11-30','2026-12-02T16:42:40+08:00']
  ])('keeps the corrected cutoff for %s after a metadata refresh, but accepts a new deadline',(code,prior,end)=>{
    const at=Date.parse('2026-12-12T20:27:00+08:00');
    const refreshed=Object.freeze({...original(code),verifiedAt:'2026-12-09'});
    expect(refreshed.deadlineAt).toBe(prior+'T23:59:59+08:00');
    for(const input of [refreshed,{...refreshed,deadlineAt:prior+'T15:59:59Z'},{...refreshed,deadlineAt:'',deadlineTime:'23:59:59'}]){
      const reviewed=applyBoardTimingReview(input,at);
      expect(Deadlines.info(reviewed,at)).toMatchObject({state:'closed',listed:false,canCalendar:false,cutoff:Date.parse(end)});
      expect(Deadlines.calendar(reviewed,at)).toBe('');
      expect(reviewed.source).toBe(input.source);
    }
    for(const change of [{source:'https://example.org/replacement'},{batch:'下一批'},{deadlineAt:'2027-02-01T16:00:00+08:00'}]){
      const updated={...refreshed,...change};
      expect(applyBoardTimingReview(updated,at)).toBe(updated);
    }
  });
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
