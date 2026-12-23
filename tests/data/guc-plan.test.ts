import {it,expect,describe} from 'vitest'
import {readFileSync} from 'node:fs'
import {schoolNameFilter} from '../../src/modules/admissions/domain/school-query'
import {majorCodeLookup,memberPlanLookup} from '../../src/modules/admissions/domain/major-query'
import official from './guc-oracle.json'

type Row={id:string,sourceId:string,schoolName:string,province:string,year:number,category:string,
 level:string,educationLevel:string,majorName:string,planCount?:number,type:string,sourceLocator:string}
type Source={id:string,url:string,sha256:string,reviewNotes?:Record<string,{text:string,planUrl:string}>}
const read=(path:string):unknown=>JSON.parse(readFileSync('dist/admissions-db/'+path,'utf8'))
const mf=read('manifest.json') as {sources:Source[],provinces:{province:string,files:{file:string,type:string,year:number}[]}[]}
const sources=new Map(mf.sources.map(s=>[s.id,s]))
const school='吉利学院'
const accepted=schoolNameFilter(school,[{name:school,code:'4111012802',ownership:'民办'}])
const seen:Row[]=[]
for(const p of mf.provinces)for(const f of p.files)if(f.year===2026&&f.type==='plan'){
 for(const r of (read(f.file)as {records:Row[]}).records)if(r.schoolName.includes(school)){
  if(r.province!==p.province||r.year!==2026)throw Error(r.id)
  seen.push(r)
 }
}
const fresh=seen.filter(x=>x.sourceId.startsWith('guc-2026-'))
const old=seen.filter(x=>!x.sourceId.startsWith('guc-2026-'))
const cat=official.rows.filter(x=>x.code).map(x=>({name:x.name.split('（')[0]!,code:x.code,level:'bachelor'}))
cat.push({name:'人工智能教育',code:'040117TK',level:'bachelor'})
const direct=majorCodeLookup(cat),members=memberPlanLookup(cat)
const sum=(a:Row[])=>a.reduce((v,r)=>v+(r.planCount??0),0)
describe('校表逐行核对吉利学院2026年 · 保留三省省表与全国不分省说明',()=>{
 it('已有31条保留原文，含两条黑龙江运动康复，不能将全国名额记在省内',()=>{
  expect(old).toHaveLength(31)
  expect(old).toEqual(official.prior)
  for(const r of old)expect(accepted(r.schoolName,r),r.id).toBe(true)
  expect(sum(old)).toBe(134)
  expect(old.filter(q=>q.planCount===undefined).map(q=>q.majorName)).toEqual(['运动康复','运动康复'])
 })
 it('补28地，不重复三省，不用省代码待定代替编号，实际查询须可按校名找到',()=>{
  expect(fresh).toHaveLength(331)
  expect(sum(fresh)).toBe(4095)
  expect(new Set(seen.map(r=>r.id)).size).toBe(362)
  expect(new Set(seen.map(r=>r.province)).size).toBe(31)
  expect(new Set(fresh.map(r=>r.sourceId)).size).toBe(28)
  for(const [pr,n,q]of [['河北',15,60],['江西',12,46],['四川',71,2758],['重庆',24,380],['贵州',11,28]] as const){
   const rows=fresh.filter(x=>x.province===pr)
   expect(rows).toHaveLength(n)
   expect(sum(rows)).toBe(q)
  }
 })
 it('组号、批次、专业方向、选科、名额和原图定位逐一核实。大类不代推成员，单专业方向保留全名',()=>{
  const byId=new Map(fresh.map(r=>[r.id,r]))
  for(const t of official.rows){
   const r=byId.get(t.id)
   expect(r,t.id).toBeDefined()
   if(!r)throw Error(t.id)
   expect(r).toMatchObject({schoolName:school,province:t.province,year:2026,type:'plan',level:'major',
    educationLevel:'普通本科',majorName:t.name,batch:t.batch,category:t.category,planCount:t.n,
    sourceLocator:t.pic+' · '+t.province+' · 第'+t.row+'条（不计表头）'})
   expect(accepted(school,r)).toBe(true)
   for(const key of ['majorCode','applicationMajorCode','tuition','duration','minScore','maxScore'])
     expect(r).not.toHaveProperty(key)
   for(const [k,v]of Object.entries({schoolCode:t.school==='待定'?'':t.school,subjectRequirements:t.subjects,groupCode:t.group})){
    if(v)expect(r).toHaveProperty(k,v)
    else expect(r).not.toHaveProperty(k)
   }
   const meta=sources.get(r.sourceId)!
   const link=t.province==='四川'?official.photos.四川省计划:official.photos.川外计划
   expect(meta.url).toBe(link.url);expect(meta.sha256).toBe(link.sha)
   const note=meta.reviewNotes?.[r.id]!
   expect(note.planUrl).toBe(link.url)
   if(!t.subjects)expect(note.text).toContain('选考要求留空')
   if(t.school==='待定')expect(note.text).toContain('招生代码待定')
   if(t.batch.includes('专项')||t.batch.includes('对口'))expect(note.text).toContain('资格')
   expect(direct(r),t.id).toBe(t.code||undefined)
   expect(members(r)).toEqual([])
  }
  expect(fresh.filter(x=>direct(x)).length).toBe(273)
 })
})
