import {it,expect} from 'vitest'
import {readPublishedTables} from '../../scripts/data/hbjx-annual-65.ts'
import tables from '../../scripts/data/hbjx-annual-65.json'

const result=readPublishedTables(tables)
const all=result.records.filter(r=>r.schoolName==='辽宁理工职业大学'&&r.year===2025&&r.province==='江西')
const us=all.filter(r=>r.educationLevel==='职业本科')
const vs=all.filter(r=>r.educationLevel==='专科')
it('辽宁理工在江西的专科与本科分见两张表，同校同年不能只保留其中一份',()=>{
  expect(us).toHaveLength(7)
  expect(us.reduce((n,r)=>n+r.planCount,0)).toBe(56)
  expect(vs).toHaveLength(7)
  expect(vs.reduce((n,r)=>n+r.planCount,0)).toBe(35)
  expect(new Set(all.map(s=>s.sourceId)).size).toBe(2)
  expect(vs.filter(r=>r.category==='历史学科类').reduce((n,r)=>n+r.planCount,0)).toBe(6)
  expect(vs.filter(r=>r.category==='物理学科类').reduce((n,r)=>n+r.planCount,0)).toBe(29)
})
it.each([
 ['工业机器人技术','物理学科类',10],['汽车技术服务与营销','历史学科类',2],['汽车技术服务与营销','物理学科类',6],
 ['测绘地理信息技术','历史学科类',2],['测绘地理信息技术','物理学科类',6],['工程造价','历史学科类',2],['工程造价','物理学科类',7]
] as const)('外省专科表 %s %s %i 人，不能用总计划数覆盖学科名额',(majorName,category,planCount)=>{
  const hit=vs.filter(r=>r.majorName===majorName&&r.category===category)
  expect(hit).toHaveLength(1)
  expect(hit[0]).toMatchObject({majorName,category,planCount,educationLevel:'专科'})
  const paper=result.sources.find(x=>x.id===hit[0]?.sourceId)
  expect(paper?.url).toBe('https://www.lnvut.edu.cn/enro/zsjh/wszkjh.htm')
  expect(paper?.sha256).toBe('7b99cd7002af162d157f7df7fa6cb93cee6dafa71c7ed8acb3f5a2082b6fd5bc')
})
it('分隔符不能作为名额，不能多读下一省，也不能倒填省编组号',()=>{
  expect(vs.some(r=>r.majorName==='工业机器人技术'&&r.category==='历史学科类')).toBe(false)
  expect(vs.some(r=>r.majorName==='汽车制造与试验技术')).toBe(false)
  expect(all.every(r=>!('groupCode'in r))).toBe(true)
})
