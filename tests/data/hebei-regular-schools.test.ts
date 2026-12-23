import {describe,it,expect} from 'vitest'
import {schoolNameFilter} from '../../src/modules/admissions/domain/school-query'
import {createPlanScreen,type PlanRow} from '../../scripts/test/business/admissions-screening'
// 河北考试院 27410、27409 表 A、B 和教育部 2026 名单，限定均保留。
const regular=(which:'h'|'p',schoolCode:string)=>({
 province:'河北',year:2026,type:'admission',batch:'本科批',round:'平行志愿',
 sourceId:'national-hb2026-'+which,schoolCode,category:which==='h'?'历史类':'物理类'
})
const samples=[
 ['h','0939','吉林艺术学院(按高考文化课成绩录取的艺术类专业)[公办]','吉林艺术学院','4122010209'],
 ['p','0068','保定学院(按高考文化课成绩录取的艺术类专业)[公办]','保定学院','4113010096'],
 ['h','1404','山东艺术学院(按高考文化课成绩录取的艺术类专业)[公办]','山东艺术学院','4137010458'],
 ['p','1495','上海交通大学(中外合作办学)[公办]','上海交通大学','4131010248'],
 ['h','0559','海南洛桑旅游大学[中外合作办学]','海南洛桑旅游大学','4146014948'],
 ['p','0166','北师香港浸会大学(珠海市)[内地与港澳台地区合作办学]','北师香港浸会大学','4144016401'],
 ['h','2083','中国石油大学(华东)(青岛市)[公办]','中国石油大学（华东）','4137010425'],
 ['h','2157','河北农业大学现代科技学院(沧州市)[独立学院]','河北农业大学现代科技学院','4113013595'],
 ['p','0603','河北地质大学(地方专项计划)[公办]','河北地质大学','4113010077'],
 ['p','2053','中国矿业大学(北京)[公办]','中国矿业大学（北京）','4111011413'],
 ['h','0595','河北大学(保定市)[公办]','河北大学','4113010075'],
 ['h','0041','安康学院[公办]','安康学院','4161011397']
] as const
describe('河北普通批按科目原表、招生代号和完整题名检索',()=>{
 for(const [side,number,heading,name,code]of samples)it(number+' '+name,()=>{
  const data={name,code},r=regular(side,number),f=schoolNameFilter(name,[data])
  expect(f(heading,r)).toBe(true)
  for(const change of [{schoolCode:'0000'},{schoolCode:code},{schoolCode:undefined},{schoolCode:Number(number)},{province:'江西'},{type:'plan'},{year:2025},{round:'征集志愿'},{batch:'本科提前批B段'},{category:side==='p'?'历史类':'物理类'},{sourceId:'national-hb2026-b-27432'}])
   expect(f(heading,Object.assign({},r,change)),JSON.stringify(change)).toBe(false)
  expect(f(heading.replace('[','(其他)['),r)).toBe(false)
  expect(schoolNameFilter(name,[data,data])(heading,r)).toBe(false)
  expect(schoolNameFilter(name,[{name,code:'4133010000'}])(heading,r)).toBe(false)
  expect(schoolNameFilter(heading,[])(heading)).toBe(true)
 })
 it('既有公办、民办标签也不能借未出版的代号、另一所院校或错误性质',()=>{
  const f=schoolNameFilter('安康学院',[{name:'安康学院',code:'4161011397',ownership:'未标注'}])
  const r=regular('p','0041')
  expect(f('安康学院[公办]',r)).toBe(true)
  expect(f('安康学院[公办]',{...r,schoolCode:'0011'})).toBe(false)
  expect(f('安康学院[民办]',r)).toBe(false)
  expect(schoolNameFilter('三亚学院',[{name:'三亚学院',code:'4146013892',ownership:'民办'}])('三亚学院[民办]',r)).toBe(false)
 })
 it('不得分别用对方的科目表，未知批次、志愿轮次或科类不得解释为已核实',()=>{
  for(const [side,num,b,name,code]of [samples[2],samples[3]]){
   const f=schoolNameFilter(name,[{name,code}]),r=regular(side,num)
   expect(f(b,regular(side==='p'?'h':'p',num))).toBe(false)
   for(const edit of [{category:null},{batch:null},{round:null},{round:undefined},{batch:undefined},{category:undefined}]){
    expect(f(b,Object.assign({},r,edit))).toBe(false)
   }
  }
 })
 for(const [side,num,b,unit,parent,code] of [
  ['h','0083','北京大学医学部[公办]','北京大学医学部','北京大学','4111010001'],
  ['p','0346','东北大学秦皇岛分校[公办]','东北大学秦皇岛分校','东北大学','4121010145'],
  ['p','1492','上海交通大学医学院[公办]','上海交通大学医学院','上海交通大学','4131010248'],
  ['p','1995','浙江大学医学院(中外合作办学)[公办]','浙江大学医学院','浙江大学','4133010335'],
  ['h','2080','中国石油大学(北京)克拉玛依校区[公办]','中国石油大学（北京）克拉玛依校区','中国石油大学（北京）','4111011414']
 ]as const)it('单列招生单位 '+unit,()=>{
  const schools=[{name:parent,code}],r=regular(side,num)
  const f=schoolNameFilter(unit,schools)
  expect(f(b,r)).toBe(true)
  expect(f(b,{...r,schoolCode:'0000'})).toBe(false)
  expect(f(b,{...r,round:'征集志愿'})).toBe(false)
  expect(schoolNameFilter(parent,schools)(b,r)).toBe(false)
 })
 it('哈工大两个校区都可按母校找，也可精确查深圳。不得进入母校关联审核格',()=>{
  const d={name:'哈尔滨工业大学',code:'4123010213'}
  const original:PlanRow={...regular('h','0535'),schoolName:'哈尔滨工业大学(深圳)[公办]',majorName:'经济管理试验班(智能社会治理)',id:'27410-995',majorCode:'01',level:'major',minScore:632}
  const f=schoolNameFilter(d.name,[d])
  const g=schoolNameFilter('哈尔滨工业大学（深圳）',[d])
  expect(f(original.schoolName,original)).toBe(true)
  expect(g(original.schoolName,original)).toBe(true)
  expect(f('哈尔滨工业大学(威海)[公办]',regular('p','0537'))).toBe(true)
  expect(g('哈尔滨工业大学(威海)[公办]',regular('p','0537'))).toBe(false)
  const audit=createPlanScreen([d],['河北'],[2026],[])
  audit.province('河北',[original])
  const chk=audit.finish()
  expect(chk.unlinked).toEqual([original])
  expect(chk.summary.mappedAdmissions).toBe(0)
 })
 it('北师珠海校区不能接到民办珠海分校，矿大北京不能简化为矿大',()=>{
  const raw='北京师范大学(珠海校区)[公办]',r=regular('p','0133')
  const bnu=[{name:'北京师范大学',code:'4111010027'},{name:'北京师范大学珠海分校',code:'4144013177'}]
  expect(schoolNameFilter('北京师范大学',bnu)(raw,r)).toBe(true)
  expect(schoolNameFilter('北京师范大学珠海分校',bnu)(raw,r)).toBe(false)
  expect(schoolNameFilter('中国矿业大学',[{name:'中国矿业大学',code:'4132010290'}])(samples[9][2],regular('p','2053'))).toBe(false)
 })
 for(const reverse of [false,true])it('27410 第2168行不能在缓存复用错误科类 '+String(reverse),()=>{
  const dir={name:'吉林艺术学院',code:'4122010209'}
  const good:PlanRow={...regular('h','0939'),id:'27410-2168',schoolName:samples[0][2],majorName:'艺术管理',level:'major',majorCode:'01',minScore:517}
  const other={...good,category:'物理类',id:'反例'}
  const screen=createPlanScreen([dir],['河北'],[2026],[])
  screen.province('河北',reverse?[other,good]:[good,other])
  const result=screen.finish()
  expect(result.unlinked).toEqual([other])
  expect(result.summary).toMatchObject({unlinkedAdmissions:1,mappedAdmissions:1,resultsWithoutPlan:1})
  expect(result.queue).toMatchObject([{code:dir.code,admissions:1,unmatched:[{id:good.id}]}])
 })
})


describe('省考试院投档行的原题名不可截断为目录同名',()=>{
 const dir={name:'吉林艺术学院',code:'4122010209'}
 const good:PlanRow={...regular('h','0939'),id:'27410-2168',schoolName:samples[0][2],majorName:'艺术管理',level:'major',majorCode:'01',minScore:517}
 for(const [name,patch]of Object.entries({
  题名截断:{},错代号:{schoolCode:'0041'},错科类:{category:'物理类'},错年份:{year:2025},错批次:{batch:'本科提前批B段'},
  错轮次:{round:'征集志愿'},错省份:{province:'江西'},错类型:{type:'plan'},错来源后缀:{sourceId:'national-hb2026-z'}
 }))it('旧原文搜索照常，验收不得接入 '+name,()=>{
   const r={...good,...patch,schoolName:dir.name}
   expect(schoolNameFilter(dir.name,[dir])(dir.name,r)).toBe(true)
   expect(schoolNameFilter(dir.name,[dir],'link')(dir.name,r)).toBe(false)
   const a=createPlanScreen([dir],[r.province],[r.year],[])
   a.province(r.province,[r])
   const result=a.finish()
   expect(result.unlinked).toEqual([r])
   expect(result.observed).toEqual([])
 })
 const hbu={name:'河北大学',code:'4113010075'}
 const hbuRow:PlanRow={province:'河北',year:2026,type:'admission',level:'major',id:'27432-414',sourceId:'national-hb2026-b-27432',
  schoolCode:'0599',schoolName:'河北大学(保定市)(国家专项计划)[公办]',category:'物理类',majorCode:'10',majorName:'数学与应用数学',batch:'本科提前批B段',round:'平行志愿'}
 for(const [k,patch]of Object.entries({
  早批截断:{schoolName:hbu.name},提前批错科:{category:'历史类'},提前批缺科:{category:null},错附件:{sourceId:'national-hb2026-b-27443'},数值校码:{schoolCode:599}
 }))it('提前批同样不能退回原文兜底 '+k,()=>{
  const bad=Object.assign({},hbuRow,patch,{id:'bad'})
  const a=createPlanScreen([hbu],['河北'],[2026],[]);a.province('河北',[bad,hbuRow])
  const result=a.finish()
  expect(result.unlinked).toEqual([bad])
  expect(result.summary).toMatchObject({mappedAdmissions:1,unlinkedAdmissions:1})
 })
 it('提前批查询显式错误科类被拒绝，旧接口可只传已核科目附件',()=>{
   const lookup=schoolNameFilter(hbu.name,[hbu])
   const {category,...old}=hbuRow
   expect(lookup(hbuRow.schoolName,old)).toBe(true)
   expect(lookup(hbuRow.schoolName,{...old,category:'历史类'})).toBe(false)
   expect(lookup(hbuRow.schoolName,{...old,category:null})).toBe(false)
 })
 it('同校原名无省表后缀仍可用于独立学校来源与报考计划',()=>{
   const f=schoolNameFilter(dir.name,[dir],'link')
   expect(f(dir.name,{...good,sourceId:'other-school'})).toBe(true)
   expect(f(dir.name,{...good,sourceId:'other-school',type:'plan'})).toBe(true)
 })
})
