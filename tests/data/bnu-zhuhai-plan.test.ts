import {describe,it,expect} from 'vitest'
import {readFileSync} from 'node:fs'
import {schoolNameFilter} from '../../src/modules/admissions/domain/school-query'
import {majorCodeLookup,memberPlanLookup} from '../../src/modules/admissions/domain/major-query'
import oracle from './bnu-zhuhai-oracle.json'

// 独立依据是北京师大2026分省表第1页的珠海校区、章程第4条、优师计划简章、
// 本研衔接公费师范生任教范围，与教育部本科目录。物理行从3行表头后计，跳过装饰线。
type Entry={id:string,schoolName:string,province:string,year:number,type:string,level:string,majorName:string,
 sourceId:string,sourceLocator:string,admissionType:string,category:string,batch:string,planCount:number,
 subjectRequirements?:string,educationLevel:string,text:string,schoolCode?:string,groupCode?:string,
 majorCode?:string,tuition?:string,duration?:string}
type Src={id:string,url:string,sha256:string,reviewNotes?:Record<string,{text:string,planUrl:string}>}
type Manifest={sources:Src[],provinces:{province:string,files:{file:string,year:number,type:string}[]}[]}
const read=(path:string):unknown=>JSON.parse(readFileSync('dist/admissions-db/'+path,'utf-8'))
const mf=read('manifest.json') as Manifest
const sources=new Map(mf.sources.map(x=>[x.id,x]))
const raw:Entry[]=[]
for(const area of mf.provinces)for(const f of area.files)if(f.type==='plan'&&f.year===2026){
 const part=read(f.file) as {records:Entry[]}
 for(const x of part.records)if(x.schoolName.includes('北京师范大学'))raw.push(x)
}
const campus='北京师范大学(珠海校区)',parent='北京师范大学',other='北京师范大学珠海分校'
const catalogue=[{name:parent,code:'4111010027'},{name:other,code:'4400000001'}]
const find=schoolNameFilter(parent,catalogue),link=schoolNameFilter(parent,catalogue,'link')
const only=schoolNameFilter('北京师范大学（珠海校区）',catalogue),wrong=schoolNameFilter(other,catalogue)
const faculty=Object.entries(oracle.codes).map(([code,name])=>({name,code,level:'bachelor'}))
const members=memberPlanLookup(faculty),major=majorCodeLookup(faculty)
const isCampus=(r:Entry)=>r.schoolName.startsWith(campus)
const inSource=raw.filter(r=>r.sourceId.startsWith('bnu-zhuhai-2026-'))
describe('北师大珠海校区仅以校方分省计划补齐空缺，不混入北京校区',()=>{
 it('31地珠海校区合计2067人，原有3地的32条不重录，两个校区共4191人',()=>{
   expect(new Set(inSource.map(x=>x.province)).size).toBe(28)
   expect(inSource.length).toBe(436)
   expect(new Set(inSource.map(r=>r.id)).size).toBe(436)
   expect(inSource.reduce((n,r)=>n+r.planCount,0)).toBe(1995)
   const classified=raw.filter(r=>sources.get(r.sourceId)?.url==='https://admission.bnu.edu.cn/docs/2026-06/cc4eb595b65f409f95f790227880ce5d.pdf')
   const separate=new Set(classified.map(t=>t.id))
   const provincial=raw.filter(r=>!separate.has(r.id))
   expect(provincial.filter(isCampus)).toHaveLength(468)
   expect(provincial.filter(r=>isCampus(r)&&['福建','黑龙江','西藏'].includes(r.province))).toHaveLength(32)
   expect(provincial.filter(isCampus).reduce((n,r)=>n+r.planCount,0)).toBe(2067)
   expect(provincial).toHaveLength(1304)
   expect(provincial.reduce((n,r)=>n+r.planCount,0)).toBe(4191)
   expect(classified).toHaveLength(24)
   expect(separate.size).toBe(24)
   expect(classified.filter(isCampus)).toHaveLength(18)
   expect(raw.filter(isCampus)).toHaveLength(486)
   expect(raw.filter(isCampus).reduce((n,r)=>n+r.planCount,0)).toBe(2099)
   expect(raw).toHaveLength(1328)
   expect(raw.reduce((n,r)=>n+r.planCount,0)).toBe(4233)
 })
 it('总校入口展示两校区，单独校区入口不带北京校区，不用总校计划核销，不串珠海分校',()=>{
   for(const r of raw){
    expect(find(r.schoolName,r),r.id).toBe(true)
    expect(only(r.schoolName,r),r.id).toBe(isCampus(r))
    expect(wrong(r.schoolName,r)).toBe(false)
    if(isCampus(r))expect(link(r.schoolName,r)).toBe(false)
   }
   expect(find(other)).toBe(false)
 })
 it('仅在正确的原始来源、校名、年份、生源省份和计划类型下允许父校检索',()=>{
   const x=raw.find(r=>r.sourceId==='pubprov-heilongjiang-2026-physics'&&isCampus(r))!
   expect(find(x.schoolName,x)).toBe(true)
   for(const r of raw.filter(isCampus)){
    for(const mutation of [{schoolCode:'9999'},{province:'不在目录'},{sourceId:'未知'},{year:2025},{type:'admission'}]){
     expect(find(r.schoolName,{...r,...mutation}),r.id).toBe(false)
    }
    expect(find(r.schoolName+'（新类型）',r)).toBe(false)
    expect(schoolNameFilter(parent,[{name:parent,code:'4111010028'}])(r.schoolName,r)).toBe(false)
   }
 })
 it('不把联合项目的人工智能、专业方向或双学位说明当作独立招生人数',()=>{
   const e=inSource.filter(x=>x.majorName.startsWith('教育学（'))
   expect(e).toHaveLength(7)
   for(const r of e){expect(major(r)).toBe('040101');expect(members(r)).toEqual([])}
   expect(inSource.filter(x=>members(x).includes('080717T'))).toHaveLength(19)
   expect(inSource.filter(x=>members(x).includes('040117TK'))).toHaveLength(0)
   expect(inSource.filter(x=>!!major(x))).toHaveLength(375)
   expect(inSource.reduce((n,x)=>n+members(x).length,0)).toBe(240)
 })
 for(const t of oracle.plans){
  it(t.province+' 珠海表 '+t.row+' '+t.style+' '+t.major+' '+t.category,()=>{
   const ids=inSource.filter(r=>r.province===t.province&&r.sourceLocator==='第1页珠海校区表 · 第'+t.row+'行（含三行表头，不计装饰线）· 2026年招生计划')
   expect(ids).toHaveLength(1)
   const r=ids[0]!,s=sources.get(r.sourceId)!
   expect(s.url).toBe(t.source);expect(s.sha256).toBe(t.sha)
   expect(r).toMatchObject({schoolName:campus,year:2026,type:'plan',level:'major',educationLevel:'普通本科',majorName:t.major,admissionType:t.style,batch:t.batch,category:t.category,planCount:t.slots})
   expect(r.subjectRequirements??'').toBe(t.requirement)
   for(const key of ['tuition','schoolCode','groupCode','majorCode','duration'])expect(r).not.toHaveProperty(key)
   const tip=s.reviewNotes?.[r.id]!
   expect(tip.text).toContain('珠海校区')
   expect(tip.planUrl).toMatch(/^https:\/\/admission\.bnu\.edu\.cn\//)
   if(t.style==='优师计划'){expect(tip.text).toContain('定向');expect(tip.text).toContain('6年')}
   if(t.style.includes('高校专项'))expect(tip.text).toContain('资格')
   if(t.region){expect(tip.text).toContain(t.region);expect(tip.text).toContain('本研衔接')}
   if(t.major==='英语')expect(tip.text).toContain('口试')
   if(t.major==='体育教育')expect(tip.text).toContain('80分')
   if(t.style==='艺术类'){expect(tip.text).toContain('90%');expect(tip.text).toContain('统考')}
   if(t.codes.length===1){expect(major(r)).toBe(t.codes[0]);expect(members(r)).toHaveLength(0)}
   else{
    expect(major(r)).toBeUndefined()
    expect(members(r).sort()).toEqual([...t.codes].sort())
    expect(members({...r,planCount:r.planCount+1})).toHaveLength(0)
    expect(members({...r,schoolName:parent})).toHaveLength(0)
   }
  })
 }
})
