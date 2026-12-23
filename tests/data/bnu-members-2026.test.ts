import {describe,expect,it} from 'vitest'
import {memberPlanLookup,majorCodeLookup,majorPlanIndex} from '../../src/modules/admissions/domain/major-query'
import original from './bnu-members-2026.json'

// 北师大 2026 校表北京校区。含三行表头，去装饰线，page 指表内行。
// 黑龙江物理册 PDF 260 页 1010 组006 专业20/21与校表第35/33行分别复核。
const {directory,rows}=original
const majors=Object.entries(directory).map(([code,name])=>({code,name,level:'bachelor'}))
const member=memberPlanLookup(majors),direct=majorCodeLookup(majors)
const records=rows.map(x=>x.record)
describe('北京师范大学 2026 北京校区大类',()=>{
  it('校方及省表 225 条的名额只统计一次，专业入口 870 次',()=>{
    expect(rows).toHaveLength(225)
    expect(new Set(records.map(r=>r.id)).size).toBe(225)
    expect(records.reduce((n,r)=>n+r.planCount,0)).toBe(859)
    expect(majors).toHaveLength(44)
    const t=majorPlanIndex(majors,[...records,...records])
    expect(Object.keys(t.byCode)).toHaveLength(0)
    expect(Object.values(t.byMember).flat().reduce((n,v)=>n+v[2],0)).toBe(870)
    expect(t.byMember['040117TK']?.map(([p,y,n])=>[p,y,n]).sort()).toEqual([
      ['河北',2026,3],['贵州',2026,2],['重庆',2026,2],['辽宁',2026,2],['山东',2026,1],['浙江',2026,1]
    ].sort())
  })
  it('三个大类未列其分流明细，双学位说明不会增加独立专业名额',()=>{
    const cases=rows.filter(w=>w.officialName.startsWith('理科试验班（含化学'))
    expect(cases.length).toBeGreaterThan(0)
    for(const c of cases){
      expect(member(c.record).map(k=>directory[k as keyof typeof directory]).sort()).toEqual(['生物科学','环境工程','地理科学','化学','碳中和科学与工程','心理学'].sort())
      expect(member(c.record)).not.toContain('080717T')
    }
    const other=rows.filter(w=>w.officialName.includes('PPE<'))
    expect(other.length).toBeGreaterThan(0)
    for(const c of other){
      expect(member(c.record)).toContain('030205T')
      expect(member(c.record)).not.toContain('040117TK')
    }
  })
  it('已核实成员在目录缺失、改名、层次变化时都停止关联',()=>{
    const ai=rows.filter(t=>t.codes.includes('040117TK'))
    expect(ai).toHaveLength(11)
    for(const catalog of [majors.filter(m=>m.code!=='040117TK'),
        majors.map(m=>m.code!=='040117TK'?m:{...m,name:'人工智能'}),
        majors.map(m=>m.code!=='040117TK'?m:{...m,level:'college'})]){
      const query=memberPlanLookup(catalog)
      for(const t of ai)expect(query(t.record)).toEqual([])
    }
  })
  for(const {record:r,codes} of rows){
    it(r.id+' 逐计划对原件且同一大类不能成为单招',()=>{
      expect(direct(r)).toBeUndefined()
      expect(member(r).sort()).toEqual([...codes].sort())
      for(const changed of [
        {year:2025},{province:'不存在的省'},{schoolName:'北京师范大学(珠海校区)'},
        {planCount:r.planCount+1},{category:'其他'},{id:r.id+'-另行'},
        {sourceId:'不同来源'},{sourceLocator:'另行'},{majorName:r.majorName+'（待核）'},
        {batch:'其他批次'},{admissionType:'其他类别'},{type:'admission'}
      ])expect(member({...r,...changed})).toEqual([])
    })
  }
})
