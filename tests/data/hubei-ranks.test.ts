import {readFileSync} from 'node:fs';
import {it,expect,describe} from 'vitest';
import {scoreYear} from '../../src/modules/admissions/domain/score-metrics';
import type {Fact} from '../../src/modules/admissions/domain/simulation';

const read=(file:string)=>JSON.parse(readFileSync('dist/admissions-db/'+file,'utf8'));
type FileEntry={year:number;type:string;file:string;records:number};
type Entry={province:string;files:FileEntry[];counts:{rank:number}};
const db=read('manifest.json') as {provinces:Entry[];sources:{id:string;sha256:string;url:string}[]};
const hb=db.provinces.find(p=>p.province==='湖北')!;
const rows=(type:string):Fact[]=>hb.files.filter(f=>f.type===type&&f.year===2026).flatMap(f=>read(f.file).records as Fact[]);
const points=rows('rank');
// Direct checks against the Education Department's original w1..w5 and l1..l5 images.
// 2026-06-25 t20260625_5964816. The upper tail has intentionally missing scores.
describe('湖北 2026 一分一段与普通本科平行投档组线',()=>{
  it('十张原图可追溯，累计人数衔接，未列分数不插值',()=>{
    expect(hb.counts.rank).toBe(3454);
    expect(points).toHaveLength(1079);
    const sources=new Set(points.map(r=>r.sourceId));
    expect(sources.size).toBe(10);
    for(const id of sources){
      const source=db.sources.find(s=>s.id===id);
      expect(source?.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(source?.url).toMatch(/^https:\/\/jyt\.hubei\.gov\.cn\/.+\.jpg$/);
    }
    for(const [category,size,top,tail,first] of [['物理类',553,710,241587,[710,705,700,699,698,697]],['历史类',526,680,146584,[680,677,674,673,671,670]]] as const){
      const list=points.filter(p=>p.category===category).sort((a,b)=>b.score!-a.score!);
      expect(list).toHaveLength(size);
      expect(list.slice(0,6).map(r=>r.score)).toEqual(first);
      expect(list[0]?.score).toBe(top);
      expect(list.at(-1)).toMatchObject({score:150,cumulative:tail});
      expect(list.every((r,i)=>r.batch==='普通高考'&&!!r.sourceLocator&&r.count!>0&&(!i||
        (list[i-1]!.score!>r.score!&&list[i-1]!.cumulative!+r.count! === r.cumulative)))).toBe(true);
    }
    for(const [category,score,count,cumulative] of [
      ['物理类',710,1,21],['物理类',606,500,20256],['物理类',600,569,23608],['物理类',399,541,176008],
      ['历史类',680,2,12],['历史类',606,121,2548],['历史类',600,141,3275]
    ] as const)expect(points.find(p=>p.category===category&&p.score===score)).toMatchObject({count,cumulative});
  });
  it('全表 5331 组有效分，只有未列的历史类 672 无位次，27 个空格不得造分',()=>{
    const groups=rows('admission').filter(r=>r.level==='group'&&r.batch==='本科普通批'&&r.round==='平行志愿');
    expect(groups).toHaveLength(5358);
    const results=groups.map(g=>scoreYear(g,2026,g,points,points,g.category==='物理类'?23608:3275,600));
    expect(results.filter(r=>r.score===null)).toHaveLength(27);
    expect(results.filter(r=>r.score!==null&&r.rank===null)).toEqual([
      {year:2026,score:672,seats:null,rank:null,gap:null,equivalent:null,delta:null}
    ]);
    expect(results.filter(r=>r.rank!==null&&r.equivalent===r.score&&r.delta!==null&&r.gap!==null)).toHaveLength(5330);
    expect(results[groups.findIndex(g=>g.schoolName==='北京科技大学'&&g.groupName==='北京科技大学第10组')])
      .toMatchObject({score:606,rank:20256,gap:-3352,equivalent:606,delta:6});
  });
});
