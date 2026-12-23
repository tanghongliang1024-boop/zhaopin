import {it,expect,describe} from 'vitest'
import {readFileSync} from 'node:fs'
import {readCampus} from '../../scripts/data/bnu-zhuhai-2026.ts'
import input from '../../scripts/data/bnu-zhuhai-2026.json'
const original=readFileSync('scripts/data/bnu-zhuhai-2026.json','utf8')
describe('原件更新须重新核准校区、批次、专业、限制和名额',()=>{
 it('分省表按珠海校区逐行导出，只从新疆的文史理工栏换算科类',()=>{
   const {records,sources}=readCampus(original)
   expect(records.length).toBe(436)
   expect(sources.length).toBe(28)
   expect(records.filter(r=>r.province==='新疆'&&r.category==='文史'&&!r.subjectRequirements)).toHaveLength(5)
   expect(records.filter(r=>r.province==='新疆'&&r.category==='理工'&&!r.subjectRequirements)).toHaveLength(8)
   expect(records.some(r=>r.subjectRequirements==='文史'||r.subjectRequirements==='理工')).toBe(false)
   expect(records.reduce((s,r)=>s+r.planCount,0)).toBe(1995)
   expect(new Set(records.map(r=>r.id)).size).toBe(436)
 })
 for(const f of ['id','province','url','sha','line','kind','category','subject','batch','program','seats','note','删除省','同表重复行','更换附件']){
  it(f+' 发生变化即拒绝',()=>{
   const data=structuredClone(input),p=data.pages[0]!,t=p.sheet[0]!
   if(f==='删除省')data.pages.pop()
   else if(f==='同表重复行')p.sheet.push(t)
   else if(f==='更换附件')data.teacherAttachment[0]='https://example.invalid/new.pdf'
   else if(Object.hasOwn(p,f))Object.assign(p,{[f]:'内容不同'})
   else Object.assign(t,{[f]:f==='seats'?t.seats+1:'内容不同'})
   expect(()=>readCampus(JSON.stringify(data)+'\n')).toThrow(/重新核对/)
  })
 }
})
