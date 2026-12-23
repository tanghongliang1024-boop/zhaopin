import {expect,it} from 'vitest'
import {readFileSync} from 'node:fs'
import {readGuc} from '../../scripts/data/guc-2026.ts'
import expected from './guc-oracle.json'
const raw=readFileSync('scripts/data/guc-2026.json','utf8')
it('双图计划按来源分开，共331条，不把列位置当专业代码，也不跨地合并专业组',()=>{
 const {records,sources}=readGuc(raw)
 expect(new Set(records.map(r=>r.id))).toEqual(new Set(expected.rows.map(x=>x.id)))
 expect(records.map(r=>r.planCount)).toEqual(expected.rows.map(r=>r.n))
 expect(sources).toHaveLength(28)
 expect(records.filter(r=>r.groupCode)).toHaveLength(59)
 expect(records.filter(r=>!r.subjectRequirements)).toHaveLength(24)
 expect(records.filter(r=>r.schoolCode==='0A09')).toHaveLength(8)
 const hb=records.filter(r=>r.province==='河北')
 expect(hb.map(r=>r.planCount)).toEqual([2,2,2,2,4,3,2,3,3,4,2,2,15,6,8])
 expect(hb[11]?.majorName).toBe('计算机科学与技术（AI拔尖人才班）')
 expect(records.filter(r=>!r.schoolCode).map(r=>r.province)).toEqual(expect.arrayContaining(['吉林','广西','广东']))
 expect(records.filter(r=>r.province==='浙江')[7]?.majorName).toBe('新能源汽车工程')
 expect(records.filter(r=>r.province==='新疆')[5]?.category).toBe('理工')
 expect(records.filter(r=>r.province==='新疆')[6]?.category).toBe('理工（单列类）')
})
it('原图地址、专业、名额或待定值改动必须先复核。阻断重复、丢行及篡改',()=>{
 for(const [from,to]of [['设计学类','设计'],['河北','山西'],['待定','1234'],['川外计划','四川省计划'],['https:','http:'],['244','243'],['0A09','A09']]){
  const v=raw.replace(from!,to!)
  expect(v).not.toBe(raw);expect(()=>readGuc(v)).toThrow(/复核/)
 }
 const d=JSON.parse(raw)
 for(const rows of [d.rows.slice(1),d.rows.concat([d.rows[0]])])expect(()=>readGuc(JSON.stringify({...d,rows}))).toThrow(/复核/)
})

it('合并组按边线，批次按原字，不由相邻省份或合计推断',()=>{
 const a=readGuc(raw).records
 const sc=a.filter(r=>r.province==='四川'&&r.groupCode==='503')
 expect(sc.map(r=>[r.majorName,r.planCount])).toEqual([['汽车服务工程',38],['机械设计制造及其自动化',190],['机器人工程',82]])
 expect(a.filter(r=>r.province==='四川'&&r.groupCode==='502').map(r=>r.planCount)).toEqual([244,92,159])
 expect(a.filter(r=>r.province==='辽宁').map(r=>r.batch)).toEqual(['普通类本科批','普通类本科批','艺术类本科批'])
 expect(a.find(r=>r.province==='新疆'&&r.majorName==='设计学类')?.batch).toBe('本科提前批(艺术统考美术与设计类)')
})
