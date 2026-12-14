import {readFileSync,readdirSync} from 'node:fs';
import {expect,it} from 'vitest';
import type {PlanRow} from '../../../scripts/test/business/admissions-screening';
import {publishedQuota as ok} from '../../../src/modules/admissions/domain/major-query';

type Row=PlanRow & {rawRow?:number};
const row:Row={type:'admission',id:'national-zj2025-1',sourceId:'national-zj2025',schoolName:'浙江大学',level:'major',year:2025,province:'浙江',batch:'普通类第一段',round:'平行志愿',category:'综合改革',majorCode:'001',majorName:'人文科学试验班',schoolCode:'0001',planCount:73,rawRow:2};
it('只列考试院原表明确公布的专业计划数，不用投档人数或分数代填',()=>{
  expect(ok).toBeTypeOf('function');
  expect(ok(row)).toBe(true);
  for(const diff of [{type:'plan'},{province:'山东'},{year:2026},{sourceId:'other'},{level:'group'},{level:'school'},{round:'征求志愿'},{batch:'提前批'},{category:'体育类'},{schoolCode:''},{schoolName:''},{majorName:''},{majorCode:''},{planCount:null,minScore:632},{planCount:-1},{planCount:2.5},{rawRow:1}])expect(ok({...row,...diff})).toBe(false);
});
it('浙鲁三张原表的分专业行号唯一、人数与原件列和相符',()=>{
  expect(ok).toBeTypeOf('function');
  const dir='dist/admissions-db/';
  for(const [prefix,id,n,total]of [['33-admission-2025','national-zj2025',17890,183091],['33-admission-2026','national-zj2026',18543,185742],['37-admission-2025','national-sd2025',21381,261089]]as const){
    const all=readdirSync(dir).filter(f=>f.startsWith('province-'+prefix+'-')).flatMap(f=>JSON.parse(readFileSync(dir+f,'utf8')).records as Row[]);
    const picked=all.filter(ok);
    expect(picked.every(r=>r.sourceId===id)).toBe(true);
    expect(picked).toHaveLength(n);
    expect(new Set(picked.map(r=>r.rawRow)).size).toBe(n);
    expect(picked.reduce((sum,r)=>sum+Number(r.planCount),0)).toBe(total);
  }
});
