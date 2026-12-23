import {describe,expect,it} from 'vitest'
import frozen from '../../scripts/data/hbjx-tables-67.json'
import {readCrossTables} from '../../scripts/data/hbjx-tables-67.ts'
describe('经核对的校表边界',()=>{
 it('同校本专科与艺术类来源不互相替代，不修改原件',()=>{
  const raw=structuredClone(frozen),x=readCrossTables(raw)
  expect(raw).toEqual(frozen);expect(x.records).toHaveLength(247)
  const count=(name:string,level:string)=>x.records.filter(t=>t.schoolName===name&&t.educationLevel===level).reduce((n,r)=>n+r.planCount,0)
  expect(count('南宁职业技术大学','职业本科')).toBe(10)
  expect(count('南宁职业技术大学','专科')).toBe(30)
  expect(count('大连艺术学院','本科')).toBe(257)
  expect(count('大连艺术学院','专科')).toBe(50)
  expect(x.records.filter(t=>t.schoolName==='西南大学').every(t=>t.category==='艺术类')).toBe(true)
  expect(x.records.filter(t=>t.schoolName==='河北民族师范学院'&&t.admissionType==='优师专项').reduce((n,t)=>n+t.planCount,0)).toBe(153)
 })
 it('物理历史列不按通常顺序猜，声乐器乐不得合并为两个40人',()=>{
   const a=readCrossTables(frozen).records.filter(t=>t.schoolName==='河北民族师范学院')
   expect(a.filter(t=>t.majorName==='汉语言文学').map(t=>[t.category,t.planCount]).sort()).toEqual([['历史类',85],['物理类',5]])
   expect(a.filter(t=>t.majorName==='音乐学').map(t=>[t.category,t.planCount])).toEqual([['艺术不分文理（声乐）',30],['艺术不分文理（器乐）',10]])
 })
 it('不把艺术合列计划拆分，不推定科类、报考代号和专业组',()=>{
   const all=readCrossTables(frozen).records
   expect(all.filter(t=>t.schoolName==='大连艺术学院'&&t.category.endsWith('合列'))).toHaveLength(41)
   expect(all.filter(t=>t.category==='未列科类')).toHaveLength(7)
   expect(all.filter(t=>t.universityPrintedCode)).toHaveLength(13)
   expect(all.find(t=>t.schoolName==='厦门软件职业技术学院')).toMatchObject({year:2025,planCount:15,majorName:'软件技术（程序设计）'})
 })
 for(const [name,key] of [['相同地名旧版','夏'],['省份列被换序','二315'],['跨页表的选科变动','二387'],['物理历史合并栏顺序','二5'],['列数值变负','三47'],['未核实章程','二328'],['校码不一致','二203'],['缺少合并单元格依据','三3']] as const){
  it('拒收未审新版本 '+name,()=>{
   const data=structuredClone(frozen),s=data.find(t=>t.key===key)!
   if(key==='夏')s.year=2023
   if(key==='二315')s.pages[0]![2]![12]='湖北'
   if(key==='二387')s.pages[0]![13]![0]='历史类合计'
   if(key==='二5')s.pages[0]![1]![4]='省内计划数(历史科目/物理科目)'
   if(key==='三47')s.pages[0]![4]![4]='-6'
   if(key==='二328')s.policy={}
   if(key==='二203')s.code='0000000000'
   if(key==='三3')s.spans=[]
   expect(()=>readCrossTables(data)).toThrow(/未核实/)
  })
 }
 it('拒收空表及重复校方来源',()=>{
   for(const input of [[],null,[...frozen,frozen[0]]])expect(()=>readCrossTables(input)).toThrow(/未核实/)
 })
})
