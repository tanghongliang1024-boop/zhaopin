import {it,expect} from 'vitest';
import {type Fact} from '../../../src/modules/admissions/domain/simulation.ts';
import {majorYear} from '../../../src/modules/admissions/domain/major-selection.ts';
import {csuHistory} from '../../../src/modules/admissions/adapters/csu-history.ts';

const plan:Fact={type:'plan',province:'湖南',year:2026,category:'物理类',level:'major',batch:'本科批',schoolName:'中南大学',
  admissionType:'国家专项计划',majorName:'精神医学',groupCode:'319',planCount:2};
const point=(year:number,score:number,count:number,cumulative:number):Fact=>({type:'rank',year,province:'湖南',category:'物理类',
  batch:year===2024?'普通高考（含全国性加分）':'普通高考',score,count,cumulative});
const read=(p:Fact,yr:number,extra:Fact[],target:Fact)=>majorYear(p,yr,[...csuHistory('湖南',yr).records,...extra],[target],18876,600);
it('校方 2617 / 3607 的湖南国家专项保留计划与录取两套行号，严格按年份筛选',()=>{
  for(const [year,counts] of [[2024,[19,4]],[2025,[17,2]]] as const){
    const packet=csuHistory('湖南',year);
    for(const type of ['admission','plan']){
      const data=packet.records.filter(x=>x.admissionType==='国家专项计划'&&x.type===type);
      expect(['物理类','历史类'].map(c=>data.filter(x=>x.category===c).length)).toEqual(counts);
      expect(new Set(data.map(x=>x.sourceLocator)).size).toBe(counts[0]+counts[1]);
      for(const r of data){
        expect(r).toMatchObject({province:'湖南',schoolName:'中南大学',year,level:'major'});
        expect(packet.sources.filter(s=>s.id===r.sourceId)).toHaveLength(1);
      }
    }
    expect(packet.records.filter(x=>x.sourceId==='csu-dundee-admission')).toHaveLength(5);
  }
  expect(csuHistory('湖南',2026).records).toEqual([]);
  expect(csuHistory('湖北',2025).records).toEqual([]);
  expect(csuHistory('湖南',2023).records).toEqual([]);
});
it('国家专项精神医学不能沿用 319 组 610、普通类或录取人数',()=>{
  expect(read(plan,2025,[point(2025,618,308,9205)],point(2026,624,339,9258))).toEqual(
    {year:2025,seats:2,score:618,rank:9205,gap:-9671,equivalent:624,delta:24});
  expect(read(plan,2024,[point(2024,606,346,12053)],point(2026,615,384,12395))).toEqual(
    {year:2024,seats:2,score:606,rank:12053,gap:-6823,equivalent:615,delta:15});
  expect(read({...plan,admissionType:'普通类'},2024,[],point(2026,615,384,12395))).toMatchObject({seats:null,score:null});
});
it('邓迪合作项目只接邓迪专区，校方同年明确科类的计划单独计数，蒙纳士和普通土木不得套用',()=>{
  const p={...plan,admissionType:'中外合作办学',majorName:'土木工程（邓迪国际学院）',groupCode:'210',sourceId:'csu-plan'};
  const old={...p,groupCode:'',batch:'',year:2025,admissionType:'本科普通类',planCount:36};
  const rank=point(2026,591,527,23503);
  expect(read(p,2025,[old,point(2025,585,505,23042)],rank)).toEqual(
    {year:2025,seats:36,score:585,rank:23042,gap:4166,equivalent:591,delta:-9});
  expect(read(p,2024,[point(2024,601,372,13821)],point(2026,611,397,13934))).toEqual(
    {year:2024,seats:null,score:601,rank:13821,gap:-5055,equivalent:611,delta:11});
  for(const majorName of ['土木工程（蒙纳士大学）','土木工程','土木工程（中外合作办学）'])
    expect(read({...p,majorName},2025,[old],rank)).toMatchObject({seats:null,score:null});
});
it('中南只规范校名下的标记与全角括号，不裁掉方向名，不混同名专业；武大同码跨班不串',()=>{
  const p={...plan,groupCode:'107',admissionType:'普通类',majorName:'▲计算机类'};
  const prev={...p,type:'admission',year:2025,admissionType:'本科普通类',majorName:'计算机类',minScore:631};
  const rank=point(2026,591,527,23503);
  expect(read(p,2025,[prev],rank).score).toBe(631);
  expect(read(p,2025,[prev,{...prev,minScore:635}],rank).score).toBeNull();
  expect(read(p,2025,[{...prev,majorName:'计算机类（实验班）'}],rank).score).toBeNull();
  const whu={...p,schoolName:'武汉大学',schoolCode:'10486',majorName:'计算机科学与技术(弘毅班)',majorCode:'080901'};
  const hist={...whu,year:2024,majorName:'计算机科学与技术(雷军班)'};
  expect(read(whu,2024,[hist,{...hist,type:'admission',minScore:655}],rank)).toMatchObject({score:null,seats:null});
});
