import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {describe,expect,it} from 'vitest';
import {getSchoolProfile, type SchoolProfileSchool, type SchoolRegistry} from '../../src/modules/admissions';

const context={window:{} as {GaojiuAdmissionsData:{schools:(SchoolProfileSchool & {code:string})[]}}};
runInNewContext(readFileSync('dist/admissions-data.js','utf8'),context);
const schools=context.window.GaojiuAdmissionsData.schools;
const introductions=JSON.parse(readFileSync('src/modules/admissions/adapters/school-introductions.json','utf8'));
const registry:SchoolRegistry={verifiedAt:'',lists:{},sources:[],introductions};
describe('全国普通高校目录的百科介绍',()=>{
 it('covers every catalogue identity exactly once with a traceable school-specific fact',()=>{
  expect(schools).toHaveLength(2952);
  expect(Object.keys(introductions).sort()).toEqual(schools.map(s=>s.code).sort());
  const rows=new Set<string>(),sources=new Set<string>();
  for(const school of schools){
    const record=introductions[school.code];
    expect(record.name,school.code).toBe(school.name);
    const intro=getSchoolProfile(school,registry).introduction!;
    expect(intro.text,school.name).toContain(school.name);
    expect(intro.text,school.name).not.toMatch(/未标注|待核实|undefined|null|\[\d|<[^>]+>|收起|展开全部/);
    expect(intro.text,school.name).not.toMatch(/[、，]{2}|“[、，]|[、，]”/);
    expect(intro.text.length,school.name).toBeGreaterThan(30);
    const url=new URL(intro.url);
    expect(url.origin).toBe('https://baike.baidu.com');
    expect(decodeURIComponent(url.pathname.split('/')[2]!)).toBe(school.name);
    expect(Boolean(record.year || record.motto || record.detail || record.faculties?.length || record.alias),school.name).toBe(true);
    const locator=record.lemma?'lemma:'+record.lemma:'archive:'+record.archiveRow;
    expect(rows.has(locator),school.name+' '+locator).toBe(false);
    rows.add(locator);sources.add(intro.url);
  }
  expect(sources.size).toBe(2952);
 });
 it('keeps the documented campus separate from the city in the directory',()=>{
   const intro=getSchoolProfile(schools.find(s=>s.code==='4151014262')!,registry).introduction!;
   expect(intro.text).toContain('金堂县');
   expect(intro.archiveUrl).toContain('xiaoshuo.json#L1284');
 });
 // Independently read from the named Baike articles, not derived from the production renderer.
 it.each([
   ['4143010533','中南大学','2000年','143850'],
   ['4111013630','北京金融科技学院','2004年','57169043'],
   ['4143010827','长沙民政职业技术学院','1984年','369618'],
   ['4142011072','江汉大学','武汉市','343825'],
   ['4145011671','桂林师范学院','1938年','63383631'],
   ['4114014955','忻州现代康养职业学院','2026年','66336295'],
   ['4165014977','胡杨河职业技术学院','2024年开工','64699803'],
   ['4113014953','辛集应用技术职业学院','辛集市','66930968'],
   ['4134012218','民办万博科技职业学院','新桥校区','9539280'],
   ['4136013438','江西师范大学科学技术学院','共青城市','3959056'],
   ['4161010966','陕西农林职业技术大学','杨凌','64942935'],
   ['4165014947','新疆理工职业大学','草湖市','65763794']
 ])('checks %s against the school article, including renames and disambiguation',(code,name,fact,lemma)=>{
    const intro=getSchoolProfile(schools.find(s=>s.code===code)!,registry).introduction!;
    expect(intro.text).toContain(name);expect(intro.text).toContain(fact);
    expect(intro.url).toBe('https://baike.baidu.com/item/'+encodeURIComponent(name)+'/'+lemma);
 });
});
