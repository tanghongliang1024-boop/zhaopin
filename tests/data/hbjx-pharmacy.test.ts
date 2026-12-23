import {describe,it,expect} from 'vitest'
import {memberPlanLookup} from '../../src/modules/admissions/domain/major-query'
import {readPublishedTables} from '../../scripts/data/hbjx-annual-65.ts'
import snapshot from '../../scripts/data/hbjx-annual-65.json'
const ordinary=[
  {code:'100703TK',name:'临床药学',level:'bachelor'},
  {code:'100701',name:'药学',level:'bachelor'},
  {code:'100702',name:'药物制剂',level:'bachelor'}
]
const catalogue=[...ordinary,{code:'520301',name:'药学',level:'college'},{code:'320301',name:'药学',level:'vocational-bachelor'},
  {code:'290206',name:'药物制剂',level:'vocational-bachelor'}]
const {records}=readPublishedTables(snapshot)
const exact=records.find(r=>r.schoolName==='天津医科大学'&&r.majorName==='药学类')!
const lookup=memberPlanLookup(catalogue)
describe('天津医科大学普通本科章程药学类与江西计划表相互核对',()=>{
  it('章程列三种本科专业，分省计划仅1人',()=>{
    expect(exact.planCount).toBe(1)
    expect(lookup(exact)).toEqual(['100703TK','100701','100702'])
    expect(records.flatMap(lookup)).toHaveLength(3)
  })
  it('临床药学培优班单列，不能误当作药学类成员计划',()=>{
    const selected=records.filter(r=>r.majorName==='临床药学（培优班）')
    expect(selected).toHaveLength(1)
    expect(selected[0]?.planCount).toBe(2)
    expect(selected.flatMap(lookup)).toEqual([])
  })
  it('缺少成员、变更层次或原件关键字段不延用映射',()=>{
    for(const patch of [{id:'wrong'},{category:'其他'},{year:2026},{province:'河北'},{schoolName:'其他'},{educationLevel:'职业本科'},
      {planCount:3},{sourceId:'wrong'},{sourceLocator:'原位置有变'},{text:''},{majorName:'药学'},{type:'admission'}]){
      expect(lookup({...exact,...patch})).toEqual([])
    }
    expect(memberPlanLookup(catalogue.slice(1))(exact)).toEqual([])
    expect(memberPlanLookup(catalogue.map(x=>x.code==='100701'?{...x,level:'college'}:x))(exact)).toEqual([])
  })
})
