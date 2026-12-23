import {describe,it,expect} from 'vitest'
import {schoolNameFilter} from '../../src/modules/admissions/domain/school-query'
const early=(id:string,schoolCode:string)=>({
 sourceId:'national-hb2026-b-'+id,province:'河北',year:2026,type:'admission',batch:'本科提前批B段',round:'平行志愿',schoolCode
})
// 省考试院各附件 A、B 两列与教育部名录逐项核查。院校代号保留前导零。
const cases=[
 ['27443','0599','河北大学(保定市)(国家专项计划)[公办]','河北大学','4113010075'],
 ['27434','0595','河北大学(保定市)[公办]','河北大学','4113010075'],
 ['27434','0692','河南工业大学(郑州市)[公办]','河南工业大学','4141010463'],
 ['27437','0692','河南工业大学(郑州市)[公办]','河南工业大学','4141010463'],
 ['27432','2054','中国矿业大学(北京)(高校专项计划)[公办]','中国矿业大学（北京）','4111011413'],
 ['27432','0954','暨南大学(国家专项计划)[公办]','暨南大学','4144010559'],
 ['27441','0953','暨南大学[公办]','暨南大学','4144010559'],
 ['27436','0166','北师香港浸会大学(珠海市)[内地与港澳台地区合作办学]','北师香港浸会大学','4144016401']
] as const
describe('2026 河北提前 B 段按完整院校名和单独招生单位筛选',()=>{
 for(const [doc,id,text,name,code] of cases){
  it(doc+' 全称 '+text,()=>{
   const school={name,code}
   const accept=schoolNameFilter(name,[school])
   const r=early(doc,id)
   expect(accept(text,r)).toBe(true)
   for(const d of [{schoolCode:'0000'},{year:2025},{province:'江西'},{batch:'本科批'},{round:'征集志愿'},{sourceId:'other'},{type:'plan'}]){
    expect(accept(text,{...r,...d})).toBe(false)
   }
   expect(schoolNameFilter(name,[{name,code:'4123456789'}])(text,r)).toBe(false)
   expect(schoolNameFilter(name,[school,school])(text,r)).toBe(false)
   expect(accept(text.replace('[','(另一校区)['),r)).toBe(false)
  })
 }
 it('同一所大学的专项、普通与艺术投档代号不得互借',()=>{
  const ok=schoolNameFilter('暨南大学',[{name:'暨南大学',code:'4144010559'}])
  expect(ok('暨南大学(国家专项计划)[公办]',early('27432','0953'))).toBe(false)
  expect(ok('暨南大学(国家专项计划)[公办]',early('27441','0954'))).toBe(false)
  expect(ok('暨南大学[公办]',early('27432','0954'))).toBe(false)
  expect(schoolNameFilter('中国矿业大学',[{name:'中国矿业大学',code:'4132010290'}])(cases[4][2],early('27432','2054'))).toBe(false)
 })
 for(const [doc,id,text,unit,parent,code] of [
  ['27432','0084','北京大学医学部(国家专项计划)[公办]','北京大学医学部','北京大学','4111010001'],
  ['27432','1358','山东大学威海分校(国家专项计划)[公办]','山东大学威海分校','山东大学','4137010422'],
  ['27432','2081','中国石油大学(北京)克拉玛依校区(高校专项计划)[公办]','中国石油大学（北京）克拉玛依校区','中国石油大学（北京）','4111011414'],
  ['27434','1248','内蒙古科技大学包头师范学院[公办]','内蒙古科技大学包头师范学院','内蒙古科技大学','4115010127']
 ] as const)it('招考单位单独检索并保留原称 '+unit,()=>{
   const arr=[{name:parent,code}]
   expect(schoolNameFilter(unit,arr)(text,early(doc,id))).toBe(true)
   expect(schoolNameFilter(parent,arr)(text,early(doc,id))).toBe(false)
   expect(schoolNameFilter(unit,arr)(text,early(doc,'0000'))).toBe(false)
   expect(schoolNameFilter(unit,arr)(text.replace('[公办]','[民办]'),early(doc,id))).toBe(false)
 })
})

for(const [id,code,name,school,doc] of [
 ['0041','4161011397','安康学院','安康学院[公办]','27436'],
 ['0595','4113010075','河北大学','河北大学(保定市)[公办]','27434']
]as const)for(const side of ['h','p'])it(name+' 不把提前批、征集当作本科批平行志愿 '+side,()=>{
 const ok=schoolNameFilter(name,[{name,code,ownership:'未标注'}])
 const b=early(doc,id),regular={...b,sourceId:'national-hb2026-'+side}
 expect(ok(school,b)).toBe(true)
 expect(ok(school,{...regular,batch:'本科批'})).toBe(true)
 expect(ok(school,regular)).toBe(false)
 expect(ok(school,{...regular,batch:'本科批',round:'征集志愿'})).toBe(false)
 expect(schoolNameFilter(school,[])(school,regular)).toBe(true)
})
