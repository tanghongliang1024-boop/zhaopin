import {readFileSync} from 'node:fs';
import {it,expect} from 'vitest';
import {makeAdmissionOptions} from '../../src/modules/journey-match-v4/domain/admissions';

const input={year:2026,province:'福建',subjectGroup:'物理类',school:'南方科技大学',majorQuery:'物理学',studentRank:null};
const plan={year:2026,province:'福建',category:'物理类',type:'plan',level:'major',schoolName:'南方科技大学(综合评价)',
  majorName:'物理学',id:'p',schoolCode:'3420',sourceId:'pubfj-2026-0-document-001',groupCode:'500',subjectRequirements:'物理+化学'};
const source={id:plan.sourceId,url:'https://www.eeafj.cn/gkptgkgsgg/20260624/14715.html'};

it('finds the printed track by the ministry name while keeping qualification and history keyed to the exact unit',()=>{
  const history=[2023,2024,2025].map(year=>({...plan,year,id:'h'+year,schoolName:input.school,type:'admission',minRank:900}));
  const rows=[plan,...history,{...plan,schoolCode:'3421'},{...plan,sourceId:'other'},{...plan,schoolName:input.school+'(其他校区)'},
    {...plan,category:'历史类'},{...plan,year:2025},{...plan,province:'广东'}];
  const found=makeAdmissionOptions(input,rows,[source]);
  expect(found).toHaveLength(1);
  expect(found[0]).toMatchObject({id:'p',schoolName:plan.schoolName,history:[],qualification:'unknown',catalogMajorCode:null});
  expect(makeAdmissionOptions({...input,school:plan.schoolName},[plan],[source])).toEqual(found);
  expect(makeAdmissionOptions({...input,school:'南方科技'},rows,[source])).toEqual([]);
  const scoped={...input,subjects:['物理','化学'],majorQuery:''};
  const withBatch=[plan,...history,{...history[0],schoolName:plan.schoolName,year:2025,id:'original',minRank:5321}]
    .map(r=>({...r,batch:'普通本科'}));
  const same=makeAdmissionOptions(scoped,withBatch,[source]);
  expect(same).toHaveLength(1);
  expect(same[0]?.qualification).toBe('eligible');
  expect(same[0]?.history.map(h=>[h.year,h.referenceRank])).toEqual([[2025,5321]]);
  expect(makeAdmissionOptions(input,[plan],[])[0]?.qualification).toBe('unknown');
});

it('does not borrow another campus when normalizing full width brackets',()=>{
  const rows=['中国地质大学(武汉)','中国地质大学(北京)','中国地质大学(武汉)(其他)'].map(schoolName=>({...plan,id:schoolName,schoolName}));
  const result=makeAdmissionOptions({...input,school:'中国地质大学（武汉）'},rows,[source]);
  expect(result.map(r=>r.schoolName)).toEqual(['中国地质大学(武汉)']);
  expect(makeAdmissionOptions({...input,school:''},rows,[source])).toHaveLength(3);
});

it('uses the three Fujian prospectuses in the plan-comparison path, without dropping printed labels',()=>{
  const db=(file:string)=>JSON.parse(readFileSync('dist/admissions-db/'+file,'utf8'));
  const manifest=db('manifest.json');
  const province=manifest.provinces.find((r:{province:string})=>r.province==='福建');
  const all=province.files.filter((f:{type:string})=>f.type==='plan').flatMap((f:{file:string})=>db(f.file).records);
  const read=(year:number,school:string,majorQuery:string)=>makeAdmissionOptions({...input,school,year,majorQuery},all,manifest.sources);
  for(const year of [2024,2025,2026]){
    expect(read(year,'上海科技大学','')).toHaveLength(8);
    const sustech=read(year,'南方科技大学','');
    expect(sustech.filter(r=>r.schoolName==='南方科技大学(综合评价)')).toHaveLength(1);
    expect(sustech.filter(r=>r.schoolName==='南方科技大学(综合评价)(中外合作)')).toHaveLength(year===2024?0:2);
  }
  expect(read(2026,'南方科技大学','物理学').map(r=>r.majorName)).toEqual(['物理学']);
  expect(read(2026,'深圳大学','').filter(r=>r.schoolName==='深圳大学(中外合作)')).toHaveLength(3);
});

it('ships exactly the admission directory identities, including ownership and campus labels, to the offline comparison',()=>{
  const offline=JSON.parse(readFileSync('src/modules/admissions/school-identities.json','utf8'));
  const site=readFileSync('dist/admissions-data.js','utf8');
  const list=JSON.parse(site.split(' = ')[1]!.trim().replace(/;$/,'')).schools;
  expect(offline).toHaveLength(2952);
  expect(offline).toEqual(list.map(({name,code,ownership}:{name:string;code:string;ownership:string})=>({name,code,ownership})));
});
