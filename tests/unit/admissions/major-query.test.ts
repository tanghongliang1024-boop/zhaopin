import {expect, it} from 'vitest';
import {readFileSync} from 'node:fs';
import {catalogueMajorName, directMajorName, summarizeMajorPlans} from '../../../src/modules/admissions/domain/major-query';

it('matches the major name column with annotations, never a similar subject or a training direction',()=>{
  for (const label of ['人工智能教育','人工智能教育（师范类）','人工智能教育(智能教育卓越人才实验班)'])
    expect(catalogueMajorName(label)).toBe('人工智能教育');
  for (const other of ['人工智能','教育技术学(按人工智能教育方向培养)(师范)','计算机类','人工智能教育学','人工智能教育（师范）试验班',null])
    expect(catalogueMajorName(other)).not.toBe('人工智能教育');
});

it('rejects known junior college, grouped rows and ambiguous labels, keeping individual major names',()=>{
  const base={majorName:'人工智能教育(师范)',level:'major',schoolName:'测试大学'};
  expect(directMajorName(base)).toBe('人工智能教育');
  expect(directMajorName({...base,educationLevel:'专科'})).toBe('');
  expect(directMajorName({...base,batch:'高职（专科）批'})).toBe('');
  expect(directMajorName({...base,level:'group'})).toBe('');
  expect(directMajorName({...base,majorName:'人工智能教育（师范）与数学（双学位）'})).not.toBe('人工智能教育');
});

it('keeps a university admission result and an unrelated major out of the plan links',()=>{
  const record={province:'甲地',year:2026,type:'plan',schoolName:'甲校',level:'major',majorName:'电子信息工程'};
  const result=summarizeMajorPlans([{code:'080701',name:'电子信息工程'}],[
    record,{...record,year:2025,type:'admission'},{...record,province:'乙地',majorName:'电子信息类'},
    {...record,province:'丙地',majorName:'电子信息工程（创新班）',schoolName:'丙校'}]);
  expect(result['080701']).toEqual([['甲地',2026,1,['甲校']],['丙地',2026,1,['丙校']]]);
});

it('only interprets the documented medical exam marker on the CSU plan and preserves the source',()=>{
  const marked={year:2026,province:'湖南',type:'plan',schoolName:'中南大学',level:'major',sourceId:'csu-plan',
    majorName:'▲临床医学（五年制）',text:'按专业招生无需分流；含特色班；▲体检要求；详见章程'};
  expect(directMajorName(marked)).toBe('临床医学');
  expect(marked.majorName).toBe('▲临床医学（五年制）');
  for(const row of [{...marked,schoolName:'其他高校'},{...marked,sourceId:'other'},{...marked,text:''},
    {...marked,majorName:'★临床医学（五年制）'},{...marked,type:'admission'}]){
    expect(directMajorName(row)).not.toBe('临床医学');
  }
  expect(summarizeMajorPlans([{name:'临床医学',code:'100201K'}],[marked])['100201K']).toEqual([['湖南',2026,1,['中南大学']]]);
});

it('only recognizes the published Fujian 2024 track suffix in the specified advance batch tables',()=>{
  const raw={type:'plan',province:'福建',year:2024,level:'major',schoolName:'国防科技大学(男)',
    sourceId:'pubfj-2024-5-document-000',majorName:'英语[军事(非指挥)类]'};
  expect(directMajorName(raw)).toBe('英语');
  expect(directMajorName({...raw,sourceId:'pubfj-2024-2-document-000',majorName:'信息安全(武警内卫总队执勤分队指挥)[军事(指挥)类]'})).toBe('信息安全');
  for(const row of [{...raw,year:2025},{...raw,province:'湖南'},{...raw,sourceId:'other'},
    {...raw,majorName:'英语[未知]'}, {...raw,majorName:'英语(未闭合[军事(非指挥)类]'}]){
    expect(directMajorName(row)).not.toBe('英语');
  }
});

it('includes the five individually named plans from the two 2026 provincial publications, separate from admissions and remarks',()=>{
  const index=JSON.parse(readFileSync('dist/major-coverage.json','utf8'));
  const manifest=JSON.parse(readFileSync('dist/admissions-db/manifest.json','utf8'));
  expect(index.version).toEqual(manifest.version);
  const rows=index.byCode['040117TK'];
  expect(rows).toContainEqual(['黑龙江',2026,2,['安徽师范大学','江南大学']]);
  expect(rows).toContainEqual(['福建',2026,3,['北京师范大学','宁夏大学','安徽师范大学']]);
});
