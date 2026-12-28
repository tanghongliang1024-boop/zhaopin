import {describe,expect,it} from 'vitest';
import {examYearChoices} from '../../../src/modules/admissions/domain/exam-years.ts';

const fall2026 = [
  ['2027','高三2027年高考'],['2028','高二2028年高考'],['2029','高一2029年高考'],
  ['2026','往届2026年高考']
];
describe('所属年级与高考年份',()=>{
  it('2026 秋季用本学年的三届，不以 2026 演练库年份为高三',()=>{
    expect(examYearChoices(Date.parse('2026-12-28T15:39:00+08:00'))).toEqual(fall2026);
  });
  it('按北京时间 9 月 1 日换届，临界点前后及元旦不偏一年',()=>{
    expect(examYearChoices(Date.parse('2026-08-31T15:59:59.999Z'))).toEqual([
      ['2026','高三2026年高考'],['2027','高二2027年高考'],['2028','高一2028年高考']
    ]);
    for(const t of ['2026-08-31T16:00:00Z','2026-12-31T16:00:00Z','2027-08-31T15:59:59.999Z']){
      expect(examYearChoices(Date.parse(t)),t).toEqual(fall2026);
    }
  });
  it('下一学年 2029 成为高二，原 2026 和 2027 仍能按高考年份回显',()=>{
    expect(examYearChoices(Date.parse('2027-09-01T00:00:00+08:00'))).toEqual([
      ['2028','高三2028年高考'],['2029','高二2029年高考'],['2030','高一2030年高考'],
      ['2027','往届2027年高考'],['2026','往届2026年高考']
    ]);
  });
  it('无效时间不能构造虚假年份',()=>{
    for(const time of [NaN,Infinity,Number.MAX_VALUE])expect(()=>examYearChoices(time)).toThrow(RangeError);
  });
});
