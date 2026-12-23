import {it, expect} from 'vitest'
import {readFileSync} from 'node:fs'
import {readHenu} from '../../scripts/data/henu-2026'
const raw=readFileSync('scripts/data/henu-2026.json','utf8')
// 逐行抄自河南大学招生网按省筛选后的原表，保留河北第45和46行的空位。
const hb=[6,6,5,4,2,3,8,3,4,3,4,4,3,3,12,5,13,8,10,5,4,11,5,7,6,6,5,2,5,6,18,3,5,8,12,3,12,10,12,5,5,2,2,2,1,1,4,6]
const jx=[2,4,4,10,8,3,6,5,5,4,3,2,4,5,8,18,10,10,10,10,6,3]
it('核对两省各行人数、原表编号及来源，保留两条相同音乐学待核',()=>{
 const {records,held,sources}=readHenu(raw)
 expect(held.map(x=>[x.row,x.majorName,x.planCount])).toEqual([[45,'音乐学（师范）',1],[46,'音乐学（师范）',1]])
 expect(records).toHaveLength(68)
 expect(new Set(records.map(x=>x.id)).size).toBe(68)
 expect(sources.map(s=>s.id)).toEqual(['henu-2026-13','henu-2026-36'])
 for (const [p,code,reference] of [['河北',13,hb],['江西',36,jx]] as const){
  const rows=records.filter(x=>x.province===p)
  const expected=reference.flatMap((v,i)=>code===13&&(i===44||i===45)?[]:[[i+1,v]])
  expect(rows.map(x=>[x.id,x.planCount])).toEqual(expected.map(([n,c])=>['henu-2026-'+code+'-r'+n,c]))
  expect(rows.reduce((z,x)=>z+x.planCount,0)).toBe(code===13?277:140)
  expect(rows.every(x=>x.schoolName==='河南大学'&&x.year===2026&&x.sourceId==='henu-2026-'+code&& !('majorCode'in x)&& !('schoolCode'in x))).toBe(true)
  expect(rows.every(x=>sources.find(s=>s.id===x.sourceId)?.reviewNotes[x.id]?.text.includes('校区'))).toBe(true)
 }
})
it('保护组号、分方向、联合项目、选科和备注，不拆分大类名额',()=>{
 const {records,sources}=readHenu(raw)
 expect(records.filter(x=>x.province==='江西').map(x=>x.groupCode)).toEqual('101 101 102 103 104 501 502 502 502 502 502 502 502 504 505 506 506 507 508 508 509 510'.split(' '))
 expect(records.filter(x=>x.province==='河北').every(x=>!('groupCode'in x))).toBe(true)
 expect(records.find(x=>x.id==='henu-2026-13-r14')).toMatchObject({majorName:'人工智能',subjectRequirements:'物理+化学',batch:'本科批',planCount:3})
 expect(records.filter(x=>x.majorName.startsWith('音乐学')).map(x=>x.majorName)).toEqual(['音乐学（器乐）（师范）','音乐学（声乐）（师范）'])
 expect(records.filter(x=>x.majorName.startsWith('软件工程')&&x.province==='江西')).toHaveLength(4)
 expect(records.find(x=>x.id==='henu-2026-36-r12')?.majorName).toBe('计算机类（信息安全、数据科学与大数据技术、计算机科学与技术）')
 expect(sources[0]?.reviewNotes['henu-2026-13-r42']?.text).toContain('只招中国舞、芭蕾舞、现代舞种')
 expect(sources[1]?.reviewNotes['henu-2026-36-r20']?.text).toContain('建筑工程学院')
})
it('拒绝替换省份、改人数、缺行及未复核的输入',()=>{
 for(const t of [raw.replace('"河北"','"河南"'),raw.replace('"18"','"19"'),raw.slice(0,-1),'{}'])expect(()=>readHenu(t)).toThrow(/复核/)
})

it('学费、学制和校区须写入独立字段，不能只在备注出现',()=>{
 const {records}=readHenu(raw)
 expect(records.find(x=>x.id==='henu-2026-13-r13')).toMatchObject({majorName:'临床医学',duration:'五年',tuition:'6320',campus:'开封校区'})
 expect(records.find(x=>x.id==='henu-2026-13-r14')).toMatchObject({majorName:'人工智能',duration:'四年',tuition:'5750',campus:'郑州龙子湖校区'})
 expect(records.find(x=>x.id==='henu-2026-36-r21')).toMatchObject({tuition:'40000',campus:'开封校区'})
})
