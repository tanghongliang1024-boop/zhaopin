import {it,expect,describe} from 'vitest'
import {buildFour} from '../../scripts/data/jiangxi-2025-four'
import data from '../../scripts/data/jiangxi-2025-four.json'
import levels from '../../scripts/data/jiangxi-2025-majors.json'
import audits from './ambiguous-level-34.json'

const {records,sources}=buildFour(data,levels)
const lookup=(id:string)=>{
 const rec=records.find(r=>r.id===id)!
 const src=sources.find(s=>s.id===rec.sourceId)!
 return {rec,src,note:src.reviewNotes?.[id]}
}
describe('两校普通本科与职业本科同名时保留原层次和逐项证据',()=>{
 it.each(audits)('$school $location $name 和同名职业本科 $vocational 不能互换',e=>{
   const {rec,note}=lookup(e.id)
   expect(rec).toMatchObject({majorName:e.name,schoolName:e.school,category:e.cat,planCount:e.total,sourceLocator:e.location,educationLevel:'本科'})
   expect(note?.text).toContain('职业本科')
   expect(note?.text.includes('层次待核')).toBe(e.pending)
   expect(note?.text).not.toContain(e.vocational)
   for(const f of ['majorCode','schoolCode','groupCode','batch','applicationMajorCode'])expect(rec).not.toHaveProperty(f)
   if(e.pending){
     expect(note?.text).toContain('同名')
     expect(note?.text).not.toContain('已确认')
     if(e.name.includes('公费职教'))expect(note?.text).toContain('公费职教')
     if(e.cat==='单独考试')expect(note?.text).toContain('单独考试')
   }else{
     expect(note?.text).toContain('普通本科')
     expect(note?.text).toContain('附件')
     expect(note?.planUrl).toMatch(/^https:\/\/bkzs\.jxstnu\.edu\.cn\/__local\//)
   }
 })
 it('精确到计划ID，22项619人有同年层次说明，12项123人不能跨用一般专业依据',()=>{
    const marked=records.filter(r=>r.schoolName!=='江西财经大学'&&lookup(r.id).note)
    expect(marked.map(r=>r.id).sort()).toEqual(audits.map(t=>t.id).sort())
    const wait=marked.filter(r=>lookup(r.id).note!.text.includes('层次待核'))
    expect(wait).toHaveLength(12);expect(wait.reduce((a,r)=>a+r.planCount,0)).toBe(123)
    expect(marked.reduce((a,r)=>a+r.planCount,0)).toBe(742)
    expect(records.reduce((a,r)=>a+r.planCount,0)).toBe(8034)
 })
 it('音乐表演器种取附件3，视觉传达中外合作按附件2学费行区分，不能用同名普通方向',()=>{
   for(const keyword of ['倍低音提琴','爵士鼓']){
    const r=records.find(r=>r.majorName.includes(keyword))!
    expect(lookup(r.id).note?.text).toContain('附件3')
    expect(lookup(r.id).note?.planUrl).toContain('9B4429E837043BBB418703F15CD')
   }
   const r=records.find(r=>r.majorName==='视觉传达设计(中外合作办学)')!
   expect(r.tuition).toBe('19600')
   expect(lookup(r.id).note?.text).toContain('附件2')
   expect(lookup(r.id).note?.planUrl).toContain('52121754EB5E2722A495A0CE80D')
 })
})
