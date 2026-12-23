import {it,expect,describe} from 'vitest'
import {readFileSync} from 'node:fs'
import {annual,retrospective} from '../../scripts/data/hb-annual-2026'
import publications from '../../scripts/data/hebei-annual-2026.json'
import archived from '../../scripts/data/hebei-review-2026.json'
import cases from './annual62-cells.json'
import {namedMembers} from '../../src/modules/admissions/domain/named-members'
const json=(s:string)=>JSON.parse(readFileSync(s,'utf8'))
const manifest=json('dist/admissions-db/manifest.json')
const side=manifest.provinces.find((p:{province:string})=>p.province==='河北')
type Filing={id:string;majorName:string;category:string;schoolCode:string;schoolName:string;type:string;year:number;province:string;sourceId:string}
const rows:Filing[]=side.files.filter((f:{type:string;year:number})=>f.year===2026)
 .flatMap((f:{file:string})=>json('dist/admissions-db/'+f.file).records)
const admissions=rows.filter(r=>r.type==='admission'&&r.schoolCode==='1813'&&r.schoolName==='西交利物浦大学[中外合作办学]')
const schoolSet=['河北农业大学现代科技学院','浙江工业大学之江学院','安徽科技工程大学','中国计量大学现代科技学院','宁波诺丁汉大学','陕西中医药大学']
describe('2026河北年度计划 6所学校 74个有效单元格',()=>{
 it('六校74项符合各自发布的合计数，非空且不同编号，不分摊其他招生来源',()=>{
  const a=annual(publications)
  expect(a.sources).toHaveLength(6);expect(a.records).toHaveLength(74)
  expect(new Set(a.records.map(i=>i.id)).size).toBe(74)
  expect(a.records.reduce((s,x)=>s+x.planCount,0)).toBe(1982)
  expect(a.records.filter(i=>i.category==='历史类').reduce((s,x)=>s+x.planCount,0)).toBe(410)
  for(const [i,n]of schoolSet.entries()){
   const group=a.records.filter(r=>r.schoolName===n)
   expect(group.length).toBe([14,4,16,14,16,10][i])
   expect(group.reduce((s,r)=>s+r.planCount,0)).toBe([1770,25,40,48,80,19][i])
  }
 })
 for(const t of cases)it(t.school+' '+t.category+' '+t.name,()=>{
  const a=annual(publications)
  const found=a.records.filter(r=>r.schoolName===t.school&&r.majorName===t.name&&r.category===t.category)
  expect(found).toHaveLength(1)
  const row=found[0]!
  expect(row).toMatchObject({type:'plan',level:'major',province:'河北',year:2026,educationLevel:'本科',planCount:t.count,sourceLocator:t.sourcePosition})
  expect(row.batch??'').toBe(t.batch);expect(row.campus??'').toBe(t.campus)
  expect(row.studyLength??'').toBe(t.duration);expect(row.subjectRequirements??'').toBe(t.req)
  if(t.direction)expect(row.text).toContain(t.direction)
  expect(row.text).toContain('待核')
  const source=a.sources.find(z=>z.id===row.sourceId)!
  expect(source.sha256).toBe(t.sha);expect(source.url.startsWith('https://')).toBe(true)
  for(const key of ['groupCode','schoolCode','majorCode','universityMajorCode','minScore','admittedCount','applicationMajorCode','round'])expect(row).not.toHaveProperty(key)
  if(t.school==='宁波诺丁汉大学'){
   expect(row.text).toContain('110分');expect(row.text).toContain('原则上不低于115分')
   expect(row.text).toContain('中外合作办学')
   if(t.duration.includes('2+2'))expect(row.text).toContain('英国学费另计')
  }
 })
 for(const [field,v]of Object.entries({name:'其他',code:'4113010001',province:'河南',year:2025,url:'https://invalid.example/',type:'admission',title:'2026河北录取分数',expectedSeats:1800,received:'2026-02-30',charterSha:'a'.repeat(64),assetUrl:'https://x.invalid/p.jpg',round:'征集',schoolCode:'2157'})){
  it('拒绝未核实的新来源 '+field,()=>{
   const modified=structuredClone(publications)
   Object.assign(modified[0]!,{[field]:v})
   expect(()=>annual(modified)).toThrow()
  })
 }
 for(const [field,v]of Object.entries({name:'合计',count:0,locator:'第1行',batch:'本科批',majorCode:'01',schoolCode:'2157',campus:'凤阳',category:'历史类',round:'征集',subjectRequirements:'不提要求',province:'浙江'})){
  it('拒绝添造和更改校表字段 '+field,()=>{
   const modified=structuredClone(publications)
   Object.assign(modified[0]!.rows[0]!,{[field]:v})
   expect(()=>annual(modified)).toThrow()
  })
 }
 it('两个分项互换仍守恒，也不能通过来源验证',()=>{
  const a=structuredClone(publications)
  a[0]!.rows[0]!.count=151;a[0]!.rows[1]!.count=149
  expect(()=>annual(a)).toThrow()
  expect(()=>annual([...publications,publications[0]])).toThrow()
  expect(()=>annual([])).toThrow();expect(()=>annual(archived)).toThrow()
 })
 it('六校正式输入已进入候选实库，按科类和定位能找回原行',()=>{
  const found=rows.filter(r=>r.type==='plan'&&schoolSet.includes(r.schoolName))
  expect(found).toHaveLength(74)
  const written=annual(publications)
  expect(found).toEqual(written.records)
  for(const source of written.sources)expect(manifest.sources.filter((z:{id:string})=>z.id===source.id)).toEqual([source])
 })
 it('电气类20人仍是一行，八个招生专业可反查，改动后不重放成员',()=>{
  const ref=[['081001','土木工程'],['080203','材料成型及控制工程'],['080205','工业设计'],['080601','电气工程及其自动化'],['081002','建筑环境与能源应用工程'],['082001','航空航天工程'],['082502','环境工程'],['081301','化学工程与工艺']]as const
  const cat=new Map<string,{name:string;level:string;code:string}>(ref.map(([code,name])=>[code,{code,name,level:'bachelor'}]))
  const n=rows.filter(r=>r.type==='plan'&&r.schoolName==='宁波诺丁汉大学'&&r.majorName==='电气类')
  expect(n).toHaveLength(1);expect(n[0]).toMatchObject({planCount:20})
  expect(namedMembers(n[0]!,cat)).toEqual(ref.map(([c])=>c))
  for(const change of [{planCount:21},{schoolName:'其他'},{category:'历史类'},{year:2025}])expect(namedMembers({...n[0]!,...change},cat)).toEqual([])
  cat.delete('080205');expect(namedMembers(n[0]!,cat)).toEqual([])
 })
})
describe('西交利物浦回顾口径独立提醒',()=>{
 it('仅保留原投档对应注释，不入计划分片，三行按列名读取而非顺序',()=>{
  const notices=retrospective(archived,admissions)
  expect(retrospective(archived,[...admissions].reverse())).toEqual(notices)
  expect(notices).toHaveLength(3)
  expect(rows.some(x=>x.schoolName==='西交利物浦大学'&&x.type==='plan')).toBe(false)
  for(const [rid,name,seats]of [['h-61856','工商管理类',40],['p-78886','金融学类',24],['p-78887','电子信息类',71]]as const){
   const q=notices.find(z=>z.id==='national-hb2026-'+rid)!
   expect(q.note.text).toContain(name);expect(q.note.text).toContain('计划数 '+seats+' 人')
   expect(q.note.text).toContain('初次计划仍待核');expect(q.note.retrospectiveUrl).toContain('xjtlu.edu.cn')
   expect(q.note).not.toHaveProperty('planCount')
   expect(manifest.sources.find((s:{id:string})=>s.id===q.sid).reviewNotes?.[q.id]).toEqual(q.note)
  }
 })
 it('资料变更、错列错校、同名重复和错误年份都必须复核',()=>{
  expect(()=>retrospective(publications,admissions)).toThrow()
  for(const override of [{year:2025},{seats:41},{kind:'录取数'},{school:'其他'},{province:'湖南'}]){
   const copy=structuredClone(archived);Object.assign(copy[0]!,override)
   expect(()=>retrospective(copy,admissions)).toThrow()
  }
  for(const patch of [{schoolName:'其他'},{schoolCode:'1812'},{majorName:'经济学'},{province:'河南'},{year:2025},{sourceId:'other'},{type:'plan'},{category:'其他'},{id:'new'}]){
   const a=structuredClone(admissions);Object.assign(a[0]!,patch)
   expect(()=>retrospective(archived,a)).toThrow()
  }
  expect(()=>retrospective(archived,[...admissions,admissions[0]!])).toThrow()
  expect(()=>retrospective(archived,[])).toThrow()
 })
})
