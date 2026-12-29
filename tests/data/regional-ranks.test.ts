import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import type {Fact} from '../../src/modules/admissions/domain/simulation';
import {scoreYear} from '../../src/modules/admissions/domain/score-metrics';
import {rankMatch} from '../../src/modules/admissions/domain/rank';

const db='dist/admissions-db/';
const manifest=JSON.parse(readFileSync(db+'manifest.json','utf8')) as {
  provinces:{province:string;files:{type:string;year:number;file:string}[]}[];
  sources:{id:string;url:string;sha256:string}[];
};
function read(province:string,year:number,category:string):Fact[]{
  return manifest.provinces.find(p=>p.province===province)!.files.filter(f=>f.type==='rank'&&f.year===year)
    .flatMap(f=>(JSON.parse(readFileSync(db+f.file,'utf8')).records as Fact[]).filter(r=>r.category===category));
}
for(const [province,year,category,n,minimum,last,rank,missing] of [
  ['湖北',2024,'物理类',545,150,245038,17613,695],
  ['湖北',2024,'历史类',519,150,124223,2176,667],
  ['湖北',2025,'物理类',662,0,249802,14274,692],
  ['湖北',2025,'历史类',649,0,141436,3166,670],
  ['江西',2024,'物理类',581,100,263429,11186,114],
  ['江西',2024,'历史类',565,100,203926,1984,103],
  ['江西',2025,'物理类',575,100,266425,8985,117],
  ['江西',2025,'历史类',562,100,206055,2199,661]
] as const){
  it(province+' '+year+' '+category+' 原表总人数、边界和 600 分末位',()=>{
    const rows=read(province,year,category).sort((a,b)=>b.score!-a.score!);
    expect(rows).toHaveLength(n);
    expect(rows.at(-1)).toMatchObject({score:minimum,cumulative:last});
    expect(rows.every((r,i)=>r.count!>0&&r.sourceLocator&&(!i||
      (r.score!<rows[i-1]!.score!&&r.count!+rows[i-1]!.cumulative! === r.cumulative)))).toBe(true);
    for(const id of new Set(rows.map(r=>r.sourceId))){
      const record=manifest.sources.find(s=>s.id===id);
      expect(record?.url).toMatch(/^https?:\/\/(www\.hbea\.edu\.cn|jyt\.hubei\.gov\.cn|www\.jxeea\.cn)\//);
      expect(record?.sha256).toMatch(/^[a-f0-9]{64}$/);
    }
    expect(rankMatch(rows,600,null).range?.[1]).toBe(rank);
    expect(rankMatch(rows,missing,null).range).toBeNull();
    if(province==='江西'){
      expect(rows[0]).toMatchObject({isRange:true,scoreLabel:expect.stringMatching(/及以上/)});
      expect(rankMatch(rows,rows[0]!.score!,null).range).toBeNull();
      expect(rankMatch(rows,null,1).range).toBeNull();
    }
    const target=read(province,2026,category);
    const plan:Fact={type:'plan',province,category,year:2026};
    expect(scoreYear(plan,year,{...plan,type:'admission',year,minScore:600},rows,target,18876,600).rank).toBe(rank);
  });
}
