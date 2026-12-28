import {readFileSync,readdirSync} from 'node:fs';
import {describe,it,expect} from 'vitest';
import {majorFacts} from '../../../src/modules/admissions/domain/major-facts.ts';
import {type Fact,filingReferences,recommend,specialPlans} from '../../../src/modules/admissions/domain/simulation.ts';

// Source rows transcribed by the independent source reviewer, before the web
// enrichment table existed. The crosswalk deliberately does not use record IDs.
const source=readFileSync('docs/testing/major-dialog-426-sources.tsv','utf8')
  .trim().split(/\r?\n/).slice(1).map(line=>line.split('\t'));
const rows:Fact[]=readdirSync('dist/admissions-db').filter(f=>/^province-43-(admission|plan)-2026-\d+\.json$/.test(f))
  .flatMap(f=>JSON.parse(readFileSync('dist/admissions-db/'+f,'utf8')).records);
const lines=filingReferences(rows,'湖南','2026','物理类','').filter(r=>r.batch==='本科批'&&r.round==='第一次投档');
const ordinary=recommend({province:'湖南',year:'2026',track:'新高考选科',subjects:['物理','化学','生物'],score:'600'},rows).items;
const special=lines.flatMap(line=>specialPlans(rows,line));
const offers=[...ordinary.map(i=>i.plan),...special];
it('three-school scope has 105 independent source records and 22 distinct school/group combinations',()=>{
  expect(source.length).toBe(105);
  expect(new Set(source.map(r=>r[0]+':'+r[1])).size).toBe(22);
  expect(new Set(source.map(r=>r[0]+':'+r[7])).size).toBe(105);
});
describe('湖南 2026 物理类按原表复核专业与首投，区分招生代号和目录代码',()=>{
  for(const [school,group,locator,requirement,name,seats,codeRow,code,feeBasis,fee,duration,filingRow,line] of source){
    it(school+' '+group+' '+code+' '+locator+' / 参考行 '+codeRow+' / 收费 '+feeBasis+' / 首投 '+filingRow,()=>{
      const found=offers.filter(p=>p.schoolName===school&&p.groupCode===group&&p.majorName===name);
      expect(found).toHaveLength(1);
      const item=found[0]!;
      expect(item.planCount).toBe(Number(seats));
      expect(item.subjectRequirements).toBe(requirement);
      const matches=lines.filter(r=>r.schoolName===school&&r.groupCode===group);
      expect(matches.map(r=>r.minScore)).toEqual([Number(line)]);
      expect(ordinary.some(x=>x.plan===item)).toBe(!matches[0]!.groupName?.includes('专项'));
      const info=majorFacts(item);
      expect(info.auxiliary).toBe(true);
      expect(info.code).toBe(code);
      expect(info.fee).toBe(fee);
      if(duration)expect(info.duration).toBe(duration+'年');
      expect(info.sources.some(s=>s.url.includes('555edu.com'))).toBe(true);
      if(fee)expect(info.sources.some(s=>/^https:\/\/.+\.edu\.cn\//.test(s.url))).toBe(true);
      expect(majorFacts({...item,year:2027}).auxiliary).toBe(false);
      expect(majorFacts({...item,subjectRequirements:'变更'}).auxiliary).toBe(false);
    });
  }
});
it('特殊收费、培养限制和冲突不可省略或误用至同校相近专业',()=>{
  function facts(school:string,group:string,name:string){
    const p=offers.find(x=>x.schoolName===school&&x.groupCode===group&&x.majorName===name);
    if(!p)throw new Error(name);
    return majorFacts(p);
  }
  const joint=facts('华南理工大学','216','工业设计（中外合作办学）');
  expect(joint.notice).toMatch(/千叶大学.*不可转专业/);
  expect(joint.notice).not.toMatch(/色盲/);
  expect(facts('武汉大学','212','建筑学(中外合作办学)').notice).toMatch(/第5年.*邓迪大学/);
  expect(facts('中南大学','319','法医学').notice).toMatch(/色盲/);
  expect(facts('中南大学','319','预防医学').notice).not.toMatch(/色盲.*不录/);
  const drug=offers.find(x=>x.schoolName==='武汉大学'&&x.groupCode==='213')!;
  expect(majorFacts({...drug,tuition:'7000'})).toMatchObject({fee:'',conflict:true});
  expect(majorFacts({...drug,applicationMajorCode:'wrong'})).toMatchObject({code:'',conflict:true});
});

it('校方目录码和权威专业名同时匹配才扩大学科筛选，专业类不绑定某个具体专业',async()=>{
  const {directionDiscipline}=await import('../../../src/modules/admissions/domain/major-facts.ts');
  const summary={code:'020101',category:'经济学类',name:'经济学',discipline:'经济学',levelLabel:'普通本科'};
  const group=offers.find(r=>r.schoolName==='武汉大学'&&r.groupCode==='107'&&r.majorName==='经济学类')!;
  const direction=offers.find(r=>r.schoolName==='武汉大学'&&r.groupCode==='107'&&r.majorName==='经济学(数智经济与管理创新班)')!;
  expect(directionDiscipline(group,[summary])).toBe('经济学');
  expect(directionDiscipline(direction,[summary])).toBe('经济学');
  for(const patch of [{majorCode:'031'},{sourceId:'unverified'},{schoolName:'异校'},{majorCode:'020102'},{majorName:'经济学(未核方向)'}])
    expect(directionDiscipline({...direction,...patch},[summary])).toBeUndefined();
  expect(directionDiscipline(group,[{...summary,levelLabel:'职业本科'}])).toBeUndefined();
  expect(directionDiscipline(direction,[summary,{...summary,discipline:'其他学科'}])).toBeUndefined();
});
