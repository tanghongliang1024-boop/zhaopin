import {it,expect} from 'vitest';
import {makeAdmissionOptions,parseSubjectRequirement,deriveMatch,extractJobKeywords,compareOffers,changedFields} from '../../src/modules/journey-match-v4';
const input={province:'湖南',year:2026,subjectGroup:'物理类',majors:['电气自动化技术'],majorQuery:'电气',subjects:['物理','化学'],studentRank:1400,rankByYear:{2023:900,2024:1000,2025:1100},school:'甲校'};
const record={id:'p',type:'plan',sourceId:'p-source',province:'湖南',year:2026,category:'物理类',batch:'专科批',level:'major',schoolName:'甲校',majorName:'电气自动化技术',subjectRequirements:'物理+化学'};
const source={id:'p-source',url:'https://example.edu.cn/historical'};
it('maps three exact historic major lines for the same province, category and batch without borrowing a school/group rank',()=>{
  const history=[2023,2024,2025].map((year,i)=>({...record,year,type:'admission',id:'h'+year,minRank:[900,1100,950][i]}));
  const options=makeAdmissionOptions(input,[record,...history,{...record,province:'湖北',id:'different'}],[source]);
  expect(options[0]).toMatchObject({educationLevel:'college',level:'major'});
  expect(makeAdmissionOptions(input,[{...record,batch:'普通批'}],[source])[0]?.educationLevel).toBeNull();
  expect(options).toHaveLength(1);expect(options[0]).toMatchObject({id:'p',qualification:'eligible',sourceUrl:source.url,band:{label:'历史偏稳',hits:2}});
  const mixed=makeAdmissionOptions(input,[record,...history.slice(0,2),{...history[2]!,level:'group'}],[source]);
  expect(mixed[0]!.band.hits).toBeNull();
  expect(makeAdmissionOptions({...input,rankByYear:{}},[record,...history],[source])[0]!.band.hits).toBeNull();
});
it('treats missing, alternative, compound and opaque subject constraints independently',()=>{
  expect(parseSubjectRequirement('物理+化学',['物理','历史'])).toBe('ineligible');
  expect(parseSubjectRequirement('物理+化学',[])).toBe('unknown');
  expect(parseSubjectRequirement('化学或生物',['生物'])).toBe('eligible');
  expect(parseSubjectRequirement('物理、化学任选一门',['化学'])).toBe('eligible');
  expect(parseSubjectRequirement('物理、化学任选一门',['历史'])).toBe('ineligible');
  expect(parseSubjectRequirement('专业组另有规定',['物理','化学'])).toBe('unknown');
  expect(parseSubjectRequirement('不限',[])).toBe('eligible');
  expect(parseSubjectRequirement('单列项目不招历史类（物理或历史）',['历史'])).toBe('unknown');
  expect(parseSubjectRequirement('物理1组；（物理+化学）',['物理','化学'])).toBe('eligible');
});
it('withholds historical bands when score-to-rank conversions lack an identifiable source',()=>{
  const years=[2023,2024,2025];
  const lines=years.map(year=>({...record,type:'admission',year,minScore:450}));
  const ranks=years.map(year=>({...record,type:'rank',year,score:450,cumulative:1500,sourceId:'absent'}));
  expect(makeAdmissionOptions(input,[record,...lines,...ranks],[source])[0]?.band.hits).toBeNull();
  expect(makeAdmissionOptions(input,[record,...lines,...ranks],[source,{...source,id:'absent'}])[0]?.band.hits).toBe(3);
});
it('derives scores from recorded facts and explicit preferences, unknown evidence does not yield a ranking',()=>{
  const o=deriveMatch({stage:'admissions',careerSelected:true,careerAlignment:'direct',citySelected:true,cityEvidence:'产业依据',programEvidence:'认证',programAlignment:'certified',risk:'clear',riskEvidence:'已核对两项声明偏好',programSource:'院校资料',careerSource:'职业目录',gates:[]});
  expect(o.factors).toEqual({P:100,C:100,S:100,R:100});expect(o.score).toBe(100);
  expect(deriveMatch({stage:'admissions',careerSelected:true,careerAlignment:'direct',citySelected:true,cityEvidence:'',programEvidence:'认证',programAlignment:'certified',risk:'unknown',riskEvidence:'',careerSource:'职业目录',programSource:'院校资料',gates:[]}).score).toBeNull();
});
it('extracts only actual job terms and shows changed fields between saved values including explicit empty',()=>{
  const terms=extractJobKeywords([{id:'1',quote:'具有电气识图和设备点检经验',source:'公告原文'}],['设备点检']);
  expect(terms.find(x=>x.term==='设备点检')).toMatchObject({backed:true,quote:'具有电气识图和设备点检经验',source:'公告原文'});
  expect(terms.some(x=>x.term==='教师资格')).toBe(false);
  expect(changedFields({city:'长沙',major:'甲'},{city:'株洲',major:'甲'})).toEqual([{key:'city',before:'长沙',after:'株洲'}]);
  expect(compareOffers([{id:'a',city:'长沙',salary:'月薪面议'},{id:'b',city:'株洲',salary:''}]).find(x=>x.key==='salary')?.values).toEqual(['月薪面议','未明确']);
});

it.each(['物理+生物', '', null])('does not borrow a rank from a changed or unverifiable subject scope %s',subjects=>{
  const history=[2023,2024,2025].map(year=>({...record,year,type:'admission',id:'h'+year,
    subjectRequirements:year===2024?subjects:record.subjectRequirements,minRank:1000}));
  const [option]=makeAdmissionOptions(input,[record,...history],[source]);
  expect(option?.qualification).toBe('eligible');
  expect(option?.band).toMatchObject({label:'无法分层',hits:null});
});

it.each(['待核实','未知','详见招生章程'])('identical unresolved requirements do not prove a comparable history: %s',subjectRequirements=>{
  const plan={...record,subjectRequirements};
  const history=[2023,2024,2025].map(year=>({...plan,year,type:'admission',id:'h'+year,minRank:1200}));
  const [option]=makeAdmissionOptions(input,[plan,...history],[source]);
  expect(option?.qualification).toBe('unknown');
  expect(option?.band).toMatchObject({label:'无法分层',hits:null});
});

it('国家和高校专项选科相符仍须核专项资格，选科不符不得改成待核',()=>{
  for(const type of ['国家专项计划','高校专项计划','国家专项','高校专项']){
    const row={...record,batch:'本科批',groupCode:'319',admissionType:type};
    const [candidate]=makeAdmissionOptions(input,[row],[source]);
    expect(candidate?.qualification).toBe('unknown');
    expect(candidate?.reason).toContain(type);
    expect(candidate?.reason).toContain('319');
    expect(candidate?.reason).toContain('资格');
    expect(makeAdmissionOptions({...input,subjects:['物理','地理']},[row],[source])[0]?.qualification).toBe('ineligible');
    expect(makeAdmissionOptions(input,[{...record,batch:'本科批（'+type+'）'}],[source])[0]?.qualification).toBe('unknown');
  }
  expect(makeAdmissionOptions(input,[record],[source])[0]?.qualification).toBe('eligible');
});
