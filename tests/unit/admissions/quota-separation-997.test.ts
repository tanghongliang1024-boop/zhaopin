import {describe,expect,it} from 'vitest';
import {
  hasFilingTable, majorCodeLookup, majorPlanIndex, publishedQuota,
} from '../../../src/modules/admissions/domain/major-query';

type Row = Parameters<typeof publishedQuota>[0];
// Row numbers are 1-based, as printed in the archived examination authority XLS.
// 浙江 tdx2025 A17891:G17891 and tdx2026 A18544:G18544. 山东 A21383:D21383.
// The next physical rows in tdx2026 are a blank and a footnote, not major rows.
const law = {type:'admission',level:'major',province:'浙江',category:'综合改革',
  schoolCode:'9034',schoolName:'中国人民公安大学',majorCode:'001',majorName:'法学',
  batch:'普通类第一段',round:'平行志愿'} as const;
const last25 = {...law,sourceId:'national-zj2025',year:2025,planCount:4,rawRow:17891};
const last26 = {...law,sourceId:'national-zj2026',year:2026,planCount:6,rawRow:18544};
const lastSd = {type:'admission',level:'major',province:'山东',category:'综合改革',
  year:2025,schoolName:'厦门大学',schoolCode:'Y030',majorCode:'MP',
  majorName:'自动化(厦门大学马来西亚分校招生专业)',batch:'普通类常规批',
  round:'第1次志愿',sourceId:'national-sd2025',rawRow:21383,planCount:2};

describe('浙鲁投档表的省年、原件和行号边界',()=>{
  it.each([
    ['浙江',['','2025','2026']], ['山东',['','2025']], ['湖南',[]], ['',[]],
  ] as const)('生源省 %j 可选年份与原件清单一致，空年份表示全部年度', (province,years)=>{
    const choices=['','2024','2025','2026','2027','2025.0',' 2025','2025年'];
    expect(choices.filter(year=>hasFilingTable(province,year))).toEqual(years);
  });
  it.each([
    [17892,last25],[18545,last26],[18546,last26],[21384,lastSd],
  ] as const)('最后一行能查，行号 %i 不能指向专业', (next,last)=>{
    expect(publishedQuota(last)).toBe(true);
    expect(publishedQuota({...last,rawRow:next})).toBe(false);
  });
  it('山东第三行是首条数据，标题、表头、无效行号和替用轮次必须拒绝',()=>{
    const first={...lastSd,schoolName:'北京大学',schoolCode:'A001',majorCode:'17',
      majorName:'文科试验班类(不限选考科目类专业)',planCount:22,rawRow:3};
    expect(publishedQuota(first)).toBe(true);
    for(const rawRow of [-1,0,1,2,3.5,NaN,Infinity,Number.MAX_SAFE_INTEGER+1]){
      expect(publishedQuota({...first,rawRow})).toBe(false);
    }
    for(const delta of [{round:'第2次志愿'},{batch:'普通类提前批'},{year:2026},
      {province:'浙江'},{category:'艺术类'},{sourceId:'national-zj2025'},
      {sourceId:'national-sd2025-copy'},{sourceId:null},{level:'group'},{type:'rank'}]){
      expect(publishedQuota({...first,...delta})).toBe(false);
    }
  });
  it('无可靠名额或身份标识时不能显示投档计划数',()=>{
    const invalid:Row[]=[{planCount:0},{planCount:NaN},{planCount:Infinity},
      {planCount:Number.MAX_SAFE_INTEGER+1},{majorName:'　'},{schoolName:'\t'},
      {schoolCode:' '},{majorCode:'　'},{round:null},{batch:null}];
    expect(invalid.filter(change=>publishedQuota({...last26,...change}))).toEqual([]);
  });
  it('浙江两年同校同代号也不能交换来源或年份',()=>{
    expect(publishedQuota({...last26,sourceId:last25.sourceId})).toBe(false);
    expect(publishedQuota({...last25,year:2026})).toBe(false);
  });
});

describe('投档人数和目录关联的职责分离',()=>{
  const majors=[{name:'法学',code:'030101K'},{name:'教育技术学',code:'040104'},
    {name:'人工智能教育',code:'040117TK'}];
  it('校表与投档即使同名同人数，也只计一条独立计划',()=>{
    const plan={...law,sourceId:'fixture-university',type:'plan',year:2026,planCount:6};
    expect(publishedQuota(plan)).toBe(false);
    const {byCode}=majorPlanIndex(majors,[last25,last26,plan]);
    expect(byCode).toEqual({'030101K':[['浙江',2026,1,['中国人民公安大学']]]});
  });
  it('关键词命中培养方向或师范附注，分别按主名关联，省代号不作为目录代码',()=>{
    const lookup=majorCodeLookup(majors);
    const base={level:'major',type:'plan',educationLevel:'普通本科'};
    expect(lookup({...base,schoolName:'四川师范大学',majorCode:'037',
      majorName:'教育技术学(按人工智能教育方向培养)(师范)'})).toBe('040104');
    expect(lookup({...base,schoolName:'安徽师范大学',majorCode:'015',
      majorName:'人工智能教育(师范)'})).toBe('040117TK');
  });
});
