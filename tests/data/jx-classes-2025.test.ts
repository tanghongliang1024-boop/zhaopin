import {describe,expect,it} from 'vitest'
import {memberPlanLookup} from '../../src/modules/admissions/domain/major-query'
import {buildFour} from '../../scripts/data/jiangxi-2025-four'
import levelSource from '../../scripts/data/jiangxi-2025-majors.json'
import raw from '../../scripts/data/jiangxi-2025-four.json'

const catalogue=[
 ['080401','材料科学与工程'],['080408','复合材料与工程'],['080407','高分子材料与工程'],
 ['130502','视觉传达设计'],['130505','服装与服饰设计'],['130504','产品设计']
].map(([code,name])=>({code:code!,name:name!,level:'bachelor'}))
const lookup=memberPlanLookup(catalogue)
const {records}=buildFour(raw,levelSource)
describe('江西两校大类仅在原表、原专业和专业层次吻合时可查',()=>{
 it.each([
   ['贵州民族大学','材料类',4,['080401','080408','080407']],
   ['新疆大学','设计学类',3,['130502','130505','130504']]
 ] as const)('%s %s 分专业查询保留大类合计',(school,label,count,codes)=>{
   const group=records.filter(x=>x.schoolName===school&&x.majorName===label)
   expect(group).toHaveLength(1)
   const row=group[0]!
   expect(row.planCount).toBe(count)
   expect(lookup(row)).toEqual(codes)
   for(const mutation of [{province:'河北'},{year:2026},{type:'admission'},{schoolName:'他校'},{planCount:12},{text:''},{category:'单独考试'},{sourceId:'其他文件'},{sourceLocator:'原位置改变'}]){
     expect(lookup({...row,...mutation})).toEqual([])
   }
   expect(memberPlanLookup(catalogue.filter(c=>c.code!==codes[0]))(row)).toEqual([])
   expect(memberPlanLookup(catalogue.map(c=>c.code===codes[0]?{...c,level:'college'}:c))(row)).toEqual([])
 })
 it('其余447条原专业不借用大类关系',()=>{
   const all=records.filter(r=>!['材料类','设计学类'].includes(r.majorName))
   expect(all).toHaveLength(447)
   expect(all.flatMap(lookup)).toEqual([])
 })
})
