import {it,expect}from 'vitest';
import {schoolNameFilter} from '../../src/modules/admissions/domain/school-query';
const school={name:'河北大学',code:'4113010075',ownership:'未标注'};
const matches=schoolNameFilter(school.name,[school]);
// 省考试院 27409.xlsx 行4196、4246–4263 和 27410.xlsx 行1176–1198，可见学校全称及代号。
for(const subject of ['h','p'])for(const [schoolCode,label]of [
 ['0595',''],['0596','(按高考文化课成绩录取的艺术类专业)'],['0597','(地方专项计划)'],
 ['0598','(国际本科学术互认课程项目)'],['0601','(少数民族预科班)']
]as const)it('两科单列的印刷校名应可查，保留原名称和通道 '+subject+schoolCode,()=>{
 const full='河北大学(保定市)'+label+'[公办]';
 const row={province:'河北',year:2026,schoolCode,sourceId:'national-hb2026-'+subject,type:'admission'};
 expect(matches(full,row)).toBe(true);
 expect(matches(full.replace('保定市','其他校区'),row)).toBe(false);
 expect(matches('河北大学工商学院(保定市)'+label+'[民办]',row)).toBe(false);
 for(const change of [{schoolCode:'595'},{schoolCode:'0599'},{schoolCode:schoolCode==='0595'?'0597':'0595'},
  {sourceId:'other'},{year:2025},{type:'plan'},{province:'江西'}])expect(matches(full,{...row,...change})).toBe(false);
 expect(schoolNameFilter('河北大学',[{...school,code:'4113010076'}])(full,row)).toBe(false);
});
