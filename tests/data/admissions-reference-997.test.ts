import {createHash} from 'node:crypto';
import {readdirSync,readFileSync} from 'node:fs';
import {describe,expect,it} from 'vitest';
import {majorCodeLookup,publishedQuota} from '../../src/modules/admissions/domain/major-query';

type Row=Parameters<typeof publishedQuota>[0] & {
  minRank?:number;minScore?:number;campus?:string;tuition?:string;
  subjectRequirements?:string;universityMajorCode?:string;
};
function records(kind:'plan'|'admission'):Row[]{
  const dir='dist/admissions-db/';
  return readdirSync(dir).filter(f=>new RegExp('^province-(?:33-'+kind+'-202[56]|37-'+kind+'-2025)-').test(f))
    .flatMap(f=>(JSON.parse(readFileSync(dir+f,'utf8')) as {records:Row[]}).records);
}

// Fresh official XLS, 2026-12-14. Sources national-zj2025, national-zj2026,
// national-sd2025 in manifest.json. SHA256 of UTF-8, one line per physical
// data row, no header: 1-based XLS row and columns A:G for Zhejiang.
// Shandong: row, B[:4], B[4:], A[:2], A[2:], C, empty score, D.
// Tabs separate cells, LF terminates EACH line. Keep leading zeros, blank
// ranks and the one non-numeric rank as published. Do not hash generated data
// to update these expected digests.
const original=[
  ['national-zj2025','ce0ce423d053d7ac19ca0a5b14345b60ad79696f8122e35647e7d1b4c0099436'],
  ['national-zj2026','2923f7afde3b30f515a59d61082b9d385d44c337e6f3844e8ae69757cf96a8a5'],
  ['national-sd2025','83d08e632d4277607013c24627f7b0d95cde1fbcd3a139224b7a2a0e739f9f8c'],
] as const;

describe('逐行校验省级投档表，防止等总数下的行错位和人数对调',()=>{
  const admissions=records('admission');
  it.each(original)('%s 原行、两组代号及名称、计划数、分数线和位次吻合', (source,digest)=>{
    const actual=admissions.filter(r=>r.sourceId===source).sort((a,b)=>(a.rawRow??0)-(b.rawRow??0));
    const hash=createHash('sha256');
    expect(actual.filter(r=>!publishedQuota(r)).map(r=>r.id)).toEqual([]);
    for(const r of actual){
      const rank=r.minRank??(r.text?.includes('原表最低位次：前50名')?'前50名':'');
      hash.update([r.rawRow,r.schoolCode,r.schoolName,r.majorCode,r.majorName,r.planCount,r.minScore,rank].join('\t')+'\n');
    }
    expect(hash.digest('hex')).toBe(digest);
  });

  it('浙江 2026 四条人工智能教育关键词结果，前三条为独立专业，第四条属于教育技术学',()=>{
    const classify=majorCodeLookup([{name:'人工智能教育',code:'040117TK'},{name:'教育技术学',code:'040104'}]);
    const hits=admissions.filter(r=>r.sourceId==='national-zj2026'&&r.majorName?.includes('人工智能教育'))
      .sort((a,b)=>(a.rawRow??0)-(b.rawRow??0));
    expect(hits.map(r=>[r.rawRow,r.schoolName,r.majorCode,r.planCount,classify(r)])).toEqual([
      [7621,'江南大学','044',4,'040117TK'],
      [9232,'安徽师范大学','015',2,'040117TK'],
      [10367,'江西科技师范大学','036',2,'040117TK'],
      [16213,'四川师范大学','037',2,'040104'],
    ]);
  });
});

describe('校方原件和投档原件分别保留',()=>{
  const plans=records('plan');
  it('浙江越秀本科原图仅前三个专业带外语标记，选科不限不能抹去英语要求',()=>{
    const marked=plans.filter(r=>r.sourceId==='zjpub49-zyufl261'&&r.text?.includes('外语语种要求为英语'));
    expect(marked.map(r=>[r.majorName,r.planCount,r.subjectRequirements,r.tuition]).sort()).toEqual([
      ['英语',87,'不提科目要求','33800'],['商务英语',96,'不提科目要求','33800'],['翻译',95,'不提科目要求','33800'],
    ].sort());
  });
  it('哈医大六份校方查询中校本部护理学代号01、大庆0Y，校区、培养方向及人数不串用',()=>{
    const nursing=plans.filter(r=>r.schoolName==='哈尔滨医科大学'&&r.majorName?.startsWith('护理学'));
    expect(nursing.map(r=>[r.province,r.year,r.campus,r.universityMajorCode,r.planCount]).sort()).toEqual([
      ['浙江',2025,'校本部','01',1],['浙江',2025,'大庆校区','0Y',3],
      ['浙江',2026,'校本部','01',1],['浙江',2026,'大庆校区','0Y',3],
      ['山东',2025,'校本部','01',3],['山东',2025,'大庆校区','0Y',8],
    ].sort());
    for(const r of nursing){
      expect(r.text).toContain('不招色盲、色弱');
      expect(r.subjectRequirements).toContain('生物');
      expect(r.text?.includes('公共事业管理')).toBe(r.campus==='校本部');
    }
  });
  it('浙外山东专业数保持首发分省表的逐项分布，不能由实录栏或合计倒推',()=>{
    const sd=plans.filter(r=>r.sourceId==='sdpub49-zisu25');
    expect(sd.map(r=>[r.majorName,r.planCount]).sort()).toEqual([
      ['英语',2],['阿拉伯语',4],['土耳其语',1],['意大利语（中外合作办学）',2],
      ['俄语',3],['波兰语',2],['汉语言文学（师范）',2],['旅游管理（全英教学）',4],
      ['科学教育（师范）',2],['数学与应用数学（师范）',6],['金融工程',4],['计算机科学与技术',4],
    ].sort());
    expect(sd.filter(publishedQuota)).toEqual([]);
  });
  // https://zsjy2.ahnu.edu.cn/recruit/viewLngk/enrollmentHistoryProvinceList.html
  // 安徽师范大学校方查询，浙江、普通类，2025 与 2026 分别取证。按原响应 data[]
  // 的 majorName、subject、subjectRequired、planNum 制成制表符分隔行，按字典序排列。
  it('安徽师大浙江计划分年按原表保留，人工智能教育师范不能用上一年的教育技术学代替',()=>{
    const source=[
      [2025,37,78,'教育技术学（师范）','物理(1门科目考生必须选考方可报考)',
        '67b4cc12d128ae09ff193047764397013a0f80f3f6cdc5654fcba2c96df1ebef'],
      [2026,39,83,'人工智能教育（师范）','不提科目要求',
        '191d92c0500d3ca99a03ac37235e291bf9d159feb5c0a9dfd43916bd1052bbdd'],
    ] as const;
    for(const [year,count,total,major,subjects,digest] of source){
      const rows=plans.filter(r=>r.schoolName==='安徽师范大学'&&r.province==='浙江'&&r.year===year);
      expect.soft(rows).toHaveLength(count);
      expect.soft(rows.reduce((sum,r)=>sum+Number(r.planCount),0)).toBe(total);
      expect.soft(rows.filter(r=>r.majorName===major)).toMatchObject([{
        type:'plan',level:'major',planCount:2,category:'综合改革',subjectRequirements:subjects,
      }]);
      const lines=rows.map(r=>[r.majorName,r.category,r.subjectRequirements,r.planCount].join('\t')+'\n');
      expect.soft(createHash('sha256').update(lines.sort().join('')).digest('hex')).toBe(digest);
    }
  });
});
