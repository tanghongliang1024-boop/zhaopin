import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import type {Fact} from '../../../src/modules/admissions/domain/simulation.ts';
import {historySizes,layoutEntry,measureYear,type NoteLayout} from '../../../src/modules/admissions/adapters/major-layout.ts';

const load=(year:number)=>JSON.parse(readFileSync('dist/admissions-db/province-43-plan-'+year+'-01.json','utf8')).records as Fact[];
const seed=load(2026).find(p=>p.id==='univ-4146010589-2026-18-45')!;
const old=load(2025).find(p=>p.id==='univ-4146010589-2025-18-41')!;
const prior:Fact={...old,id:'2024-seed',year:2024};
const data:NoteLayout={version:'v1',notes:{}};

it('跨校区长说明仅留下换行用的形状，不包含校名、年份、位次或分数',()=>{
  const result={...data,notes:measureYear([seed],[old],2025)};
  const note='同名专业参考。校区标注为 2025 年一年级在海甸校区，二、三、四年级在三亚崖州湾科教园，2026 年一年级在儋州校区，二、三、四年级在三亚崖州校区。';
  const shape=layoutEntry(result,'v1',seed,2025);
  expect(Object.keys(result.notes)).toHaveLength(1);
  expect(shape).toHaveLength(note.length);
  expect(shape).toMatch(/^文+。文+ 0000 文+，文、文、文+，0000 文+，文、文、文+。$/);
  expect(JSON.stringify(Object.values(result.notes))).not.toMatch(/海甸|儋州|26282|579|2025/);
  expect(layoutEntry(result,'v1',seed,2024)).toBeUndefined();
  expect(layoutEntry(result,'v0',seed,2025)).toBeUndefined();
  for(const change of [{id:'elsewhere'},{province:'湖北'},{year:2027}])
    expect(layoutEntry(result,'v1',{...seed,...change},2025)).toBeUndefined();
});
it('缺失或多条同名历史计划不能推测校区，年度互不污染',()=>{
  expect(measureYear([seed],[],2025)).toEqual({});
  expect(measureYear([seed],[old,{...old,id:'ambiguous'}],2025)).toEqual({});
  expect(measureYear([seed,seed],[old],2025)).toEqual({});
  const result={...data,notes:measureYear([seed],[prior],2024)};
  expect(layoutEntry(result,'v1',seed,2024)).toMatch(/^文+。文+ 0000 /);
  expect(layoutEntry(result,'v1',seed,2025)).toBeUndefined();
  expect(data.notes).toEqual({});
});
it('同一年度无说明的正常分数不产生空白行',()=>{
  const drug=load(2026).find(p=>p.id==='univ-4146010589-2026-18-40')!;
  const priorDrug=load(2025).find(p=>p.id==='univ-4146010589-2025-18-21')!;
  expect(drug.majorName).toBe('药学');
  expect(priorDrug.campus).toBe(drug.campus);
  expect(measureYear([drug],[priorDrug],2025)).toEqual({});
});

const whu=load(2026);
const law=whu.find(p=>p.id==='whu-whu-plan-18-2026-da39a3-15')!;
const drug=whu.find(p=>p.id==='whu-whu-plan-18-2026-da39a3-74')!;
function sizesFor(plans:Fact[],history:Fact[],year:number){
  const sizes:NonNullable<NoteLayout['sizes']>={};
  const notes=measureYear(plans,history,year,sizes);
  return {...data,notes,sizes};
}

it('预留空间根据实际发布版本、年度和完整计划定位，排序或筛选不应把武大药学的空行给法学',()=>{
  const history=load(2025);
  const layout=sizesFor([drug,seed,law],history,2025);
  const current=[law,drug,seed];
  const size=historySizes(layout,'v1',current);
  expect(size({...drug},2025)).toBe('compact');
  expect(size(law,2025)).toBe('normal');
  expect(size(seed,2025)).toBe('normal');
  expect(layoutEntry(layout,'v1',seed,2025)).toMatch(/0000/);
  expect(size(law,2024)).toBeUndefined();
  expect(size({...law,id:'other'},2025)).toBeUndefined();
  expect(size({...law,province:'湖北'},2025)).toBeUndefined();
  expect(size({...law,year:2027},2025)).toBeUndefined();
  expect(historySizes(layout,'v0',current)(seed,2025)).toBeUndefined();
  expect(historySizes(layout,'v1',[law])(law,2025)).toBeUndefined();
  expect(historySizes(layout,'v1',[law,law,drug])(law,2025)).toBeUndefined();
  expect(historySizes(data,'v1',current)(law,2025)).toBeUndefined();
  expect(JSON.stringify(layout.sizes)).not.toMatch(/武汉大学|法学|药学|2614|647|whu-plan/);
});

it('桂电跨年位次冲突预留警告行，不能预填或外泄录取数值',()=>{
  const loadFile=(file:string)=>JSON.parse(readFileSync('dist/admissions-db/'+file,'utf8')).records as Fact[];
  const plan=loadFile('province-43-plan-2026-06.json').find(p=>p.id==='hn26-near-guet-0-r8')!;
  expect(plan.majorName).toBe('计算机科学与技术');
  const ranks=loadFile('province-43-rank-2024-01.json');
  const layout=sizesFor([law,plan,drug],ranks,2024);
  const read=historySizes(layout,'v1',[drug,law,plan]);
  expect(read(plan,2024)).toBe('warning');
  expect(read(drug,2024)).toBe('compact');
  expect(read(plan,2025)).toBeUndefined();
  expect(JSON.stringify(layout.sizes)).not.toMatch(/桂林电子|17928|591|计算机/);
});

it('预留行同样核对本年省首投证据，缺失或错科类时不替未核实别名添加专业说明',()=>{
  const select=(id:string)=>whu.find(p=>p.id===id)!;
  const ocean=select('univ-4137010423-2026-18-53'),bio=select('pubuni-whut-3384');
  const math=select('cnu-2026-3d49500391-43-7'),medical=select('pubuni-ncu-plan-4167c2717fba5cdee3-40');
  const plans=[ocean,bio,math,medical];
  const groups=[1,2,4].flatMap(i=>
    (JSON.parse(readFileSync('dist/admissions-db/province-43-admission-2026-0'+i+'.json','utf8')).records as Fact[])
      .filter(r=>['hn-2026-undergraduate-first-r4114','hn-2026-undergraduate-first-r4426',
        'hn-2026-undergraduate-first-r2123','hn-2026-undergraduate-first-r3959'].includes(r.id||'')));
  const history=load(2025);
  expect(groups).toHaveLength(4);
  const check=(lines:Fact[])=>{
    const sizes:NonNullable<NoteLayout['sizes']>={};
    const notes=measureYear(plans,history,2025,sizes,lines);
    return {...data,notes,sizes};
  };
  const layout=check(groups),read=historySizes(layout,'v1',plans);
  expect(read(ocean,2025)).toBe('normal');
  expect(read(bio,2025)).toBe('normal');
  expect(read(math,2025)).toBe('normal');
  expect(layoutEntry(layout,'v1',math,2025)).toHaveLength(26);
  expect(layoutEntry(layout,'v1',medical,2025)).toHaveLength(41);
  for(const patch of [{year:2025},{category:'历史类'},{province:'湖北'},{round:'第一次征集投档'}]){
    const none=check(groups.map(g=>({...g,...patch})));
    expect(layoutEntry(none,'v1',math,2025)).toBeUndefined();
    expect(layoutEntry(none,'v1',medical,2025)).toBeUndefined();
    expect(historySizes(none,'v1',plans)(ocean,2025)).toBe('compact');
  }
  expect(ocean.batch).toBeUndefined();
  expect(math.admissionType).toBe('普通');
});
