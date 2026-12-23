import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {schoolNameFilter} from '../../../src/modules/admissions/domain/school-query';
import {directMajorName} from '../../../src/modules/admissions/domain/major-query';
const schools=[
  {name:'深圳大学',code:'4144010590',ownership:'未标注'},
  {name:'齐齐哈尔大学',code:'4123010232',ownership:'未标注'},
  {name:'三亚学院',code:'4146013892',ownership:'民办'}
];
const hb={province:'河北',year:2026,type:'admission',sourceId:'national-hb2026-p',schoolCode:'1526',category:'物理类',batch:'本科批',round:'平行志愿'};
const fj={province:'福建',year:2026,type:'plan',sourceId:'pubfj-2026-0-document-004'};
const xz={province:'西藏',year:2025,type:'plan',sourceId:'pubprov-xizang-initial-2025'};
it('uses publisher labels only in their original school, source and plan type',()=>{
  const szu=schoolNameFilter('深圳大学',schools);
  // 河北考试院本科批物理组合原表，学校代号 1526。只认该表实际题头。
  expect(szu('深圳大学[公办]',hb)).toBe(true);
  const {schoolCode,...partial}=hb;
  for(const row of [partial,{...hb,schoolCode:''},{...hb,schoolCode:'1527'},{...hb,category:'历史类'}])
    expect(szu('深圳大学[公办]',row)).toBe(false);
  expect(szu('深圳大学(中外合作)',fj)).toBe(true);
  expect(schoolNameFilter('齐齐哈尔大学',schools)('齐齐哈尔大学(组2)',fj)).toBe(true);
  expect(schoolNameFilter('三亚学院',schools)('三亚学院(民办)',xz)).toBe(true);
  for(const other of [undefined,fj,{...hb,year:2025},{...hb,type:'plan'},{...hb,sourceId:'other'}])
    expect(szu('深圳大学[公办]',other)).toBe(false);
  expect(szu('深圳大学(民办)',xz)).toBe(false);
  expect(szu('深圳大学[民办]',hb)).toBe(false);
  expect(szu('深圳大学(珠海校区)(组1)',fj)).toBe(false);
  expect(szu('深圳大学(组1)',{...fj,sourceId:'other'})).toBe(false);
  expect(schoolNameFilter('深圳大学',schools.concat(schools))('深圳大学[公办]',hb)).toBe(false);
});
it('restores only verified annotation variants on the original rows',()=>{
  const db=(name:string)=>JSON.parse(readFileSync('dist/admissions-db/'+name,'utf8'));
  const expected=new Map([
    ['pubfj-2026-0-document-001-p11-r15','探测制导与控制技术'],
    ['pubfj-2026-0-document-001-p11-r17','探测制导与控制技术'],
    ['pubfj-2026-0-document-001-p17-r54','网络空间安全'],
    ['pubprov-heilongjiang-2025-physics-p150-t1-r19','物理学']
  ]);
  for(const p of db('manifest.json').provinces)for(const f of p.files)
    if(f.type==='plan'&&((p.province==='福建'&&f.year===2026)||(p.province==='黑龙江'&&f.year===2025)))
      for(const row of db(f.file).records)if(expected.has(row.id)){
        expect(directMajorName(row)).toBe(expected.get(row.id));
        expect(directMajorName({...row,sourceId:'other'})).toBe(row.majorName);
        expect(directMajorName({...row,majorName:'物理学〔未验证〕'})).toBe('物理学〔未验证〕');
        expected.delete(row.id);
      }
  expect(expected.size).toBe(0);
});
