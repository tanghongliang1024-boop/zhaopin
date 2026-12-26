import {describe,expect,it} from 'vitest';
import {renderSchoolProfile,getSchoolProfile} from '../../../src/modules/admissions';

const school={name:'甲大学',province:'湖南',city:'长沙市',level:'本科',code:'4143000021',supervisor:'湖南省'};
const source={name:'甲大学',lemma:'12345',year:1953,motto:'求真、力行',category:'理工'};
const withEntry=(entry:{name:string})=>({verifiedAt:'',lists:{},sources:[],introductions:{'4143000021':entry}});
const html=(item:{name:string;year?:number;archiveRow?:number;motto?:string;lemma?:string})=>renderSchoolProfile(school,withEntry(item));
describe('校名、标识码和百科证据共同决定院校介绍',()=>{
 it('shows distinct facts, escapes text and links to the exact lemma without promoting a badge',()=>{
  const output=html({...source,motto:'求真 & <b>力行</b>'});
  expect(output).toContain('data-school-introduction');
  expect(output).toContain('1953年');
  expect(output).toContain('求真 &amp; &lt;b&gt;力行&lt;/b&gt;');
  expect(output).not.toContain('<b>力行</b>');
  expect(output).toContain('https://baike.baidu.com/item/'+encodeURIComponent(school.name)+'/12345"');
  expect(output).toContain('rel="noopener noreferrer"');
  expect(output).not.toContain('data-designation=');
 });
 it('distinguishes archived dates from current facts and does not invent an article ID',()=>{
  const output=html({name:'甲大学',archiveRow:10,year:1953});
  expect(output).toContain('1953年');
  expect(output).toContain('2022');
  expect(output).toContain('第 10 条');
  expect(output).toContain('scripts/data/xiaoshuo.json#L11"');
  expect(output).toContain('https://baike.baidu.com/item/'+encodeURIComponent(school.name)+'"');
  expect(output).not.toContain('/10"');
 });
 it.each([{...school,name:'甲大学独立学院'},{...school,code:'4143000022'},{...school,code:''}])('never transfers a parent profile to %o',candidate=>{
   const output=renderSchoolProfile(candidate,withEntry(source));
   expect(output).not.toMatch(/1953年|求真|baike\.baidu/);
 });
 it.each([{...source,lemma:'12?next=evil'},{...source,lemma:'../other'},{...source,lemma:'0'},{name:'甲大学',year:1953},{name:'甲大学',year:1953,archiveRow:-1}])('omits invalid or untraceable source %o',bad=>{
   expect(html(bad)).not.toMatch(/1953年|求真|baike\.baidu/);
 });
 it('keeps missing facts unknown and never prints placeholder claims in the paragraph',()=>{
   const output=renderSchoolProfile({code:school.code,name:school.name},withEntry(source));
   expect(output).toContain('1953年');
   expect(output).not.toMatch(/公办|待核实|未标注|undefined/);
   expect(getSchoolProfile(school,withEntry(source)).designations.every(row=>row.status==='unknown')).toBe(true);
 });
});
