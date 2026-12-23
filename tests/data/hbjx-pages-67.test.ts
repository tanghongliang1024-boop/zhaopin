import {expect,it} from 'vitest'
import {applyAnnualPages} from '../../scripts/data/apply-pages-67.ts'
import pages from '../../scripts/data/hbjx-pages-67.json'
import src from '../../scripts/data/hbjx-tables-67.json'
it('将五个汇总栏替换为60条非零明细，原表不变',()=>{
 const orig=structuredClone(pages)
 const result=applyAnnualPages(src,orig)
 expect(pages).toEqual(orig)
 expect(result.records).toHaveLength(302)
 expect(result.records.reduce((n,t)=>n+t.planCount,0)).toBe(3261)
 expect(result.records.filter(t=>t.schoolName==='河北民族师范学院').reduce((n,t)=>n+t.planCount,0)).toBe(2590)
 expect(result.sources).toHaveLength(17)
})
it('不把缺页、错年、错定向区县或漏章程套用到旧校表',()=>{
 for(const i of [0,1,2,3,4]){
   const x=structuredClone(pages)
   if(i===0)x.counties.pop()
   if(i===1)x.counties[1]!.year=2025
   if(i===2)x.counties[0]!.grid[4]![5]='其他县'
   if(i===3)x.policies.pop()
   if(i===4)x.counties[1]!.grid[7]![3]='1/0'
   expect(()=>applyAnnualPages(src,x)).toThrow(/未核实/)
 }
})
it('普通收费栏只列类别，不把理科计划都判定为每年7000元或误套中外合作标准',()=>{
 const d=applyAnnualPages(src,pages)
 const a=d.records.filter(t=>t.schoolName==='上海电力大学')
 expect(a).toHaveLength(8)
 for(const t of a){
  expect(t).not.toHaveProperty('tuition')
  expect(t.campus).toBe('临港校区')
  const note=d.sources.find(s=>s.id===t.sourceId)?.reviewNotes?.[t.id]
  expect(note?.text).toContain('6500')
  expect(note?.text).toContain('7000')
  expect(note?.text).toContain('收费类别待核')
 }
})
it('两项本研衔接公费师范有明确类型，四项普通艺术计划不得误挂',()=>{
 const result=applyAnnualPages(src,pages)
 const a=result.records.filter(t=>t.schoolName==='西南大学')
 expect(a.filter(t=>t.admissionType==='本研衔接公费师范').map(t=>t.majorName).sort()).toEqual(['美术学（本研衔接公费师范）','音乐学（本研衔接公费师范）'].sort())
 expect(a.filter(t=>!t.admissionType)).toHaveLength(4)
})
