import {describe,it,expect} from 'vitest'
import {readFileSync} from 'node:fs'
import {schoolNameFilter} from '../../src/modules/admissions/domain/school-query'
import {majorCodeLookup,memberPlanLookup} from '../../src/modules/admissions/domain/major-query'
import official from './classes-oracle.json'

type Row={id:string,sourceId:string,year:number,type:string,schoolName:string,category:string,
 level:string,educationLevel:string,province:string,admissionType:string,majorName:string,
 sourceLocator:string,planCount:number,text:string}
type Manifest={sources:{id:string,url:string,sha256:string,reviewNotes?:Record<string,{text:string,planUrl:string}>}[],
 provinces:{province:string,files:{file:string,type:string,year:number}[]}[]}
const read=(path:string):unknown=>JSON.parse(readFileSync('dist/admissions-db/'+path,'utf8'))
const mf=read('manifest.json') as Manifest
const bySrc=new Map(mf.sources.map(s=>[s.id,s]))
const root='北京师范大学',campus=root+'(珠海校区)',other=root+'珠海分校'
const schools=[{code:'4111010027',name:root},{code:'4400000001',name:other}]
const parent=schoolNameFilter(root,schools),solo=schoolNameFilter(root+'（珠海校区）',schools)
const link=schoolNameFilter(root,schools,'link')
const cat=Object.entries(official.classes).map(([code,name])=>({code,name,level:'bachelor'}))
cat.push({name:'生物科学',code:'071001',level:'bachelor'})
const direct=majorCodeLookup(cat),members=memberPlanLookup(cat)
const known:Row[]=[]
for(const p of mf.provinces)for(const f of p.files)if(f.year===2026&&f.type==='plan'){
 const a=read(f.file) as {records:Row[]}
 for(const r of a.records)if(r.schoolName.startsWith(root))known.push(r)
}
const classes=known.filter(r=>bySrc.get(r.sourceId)?.url===official.url)
const sum=(a:Row[])=>a.reduce((n,r)=>n+r.planCount,0)
describe('北师大内地班、预科班及民族班2026年专表',()=>{
 it('分省表1304条之外有24条，内地班21人、预科19人、民族班2人，不取录取分数列',()=>{
   expect(classes.length).toBe(24)
   expect(new Set(classes.map(r=>r.id)).size).toBe(24)
   expect(known).toHaveLength(1328)
   expect(sum(classes)).toBe(42);expect(sum(known)).toBe(4233)
   for(const [kind,n,seats]of [['内地班',13,21],['预科班',9,19],['民族班',2,2]]as const){
    const matches=classes.filter(r=>r.admissionType.startsWith(kind+'（'))
    expect(matches).toHaveLength(n);expect(sum(matches)).toBe(seats)
   }
   expect(classes.filter(r=>r.schoolName===campus)).toHaveLength(18)
   expect(sum(classes.filter(r=>r.schoolName===campus))).toBe(32)
   expect(new Set(classes.map(r=>r.province))).toEqual(new Set(['内蒙古','青海','西藏','新疆']))
 })
 for(const t of official.items)it('第'+t.row+'行 '+t.province+t.site+t.kind+t.name,()=>{
   const label=t.kind+'（'+t.style+'）'
   const location='第1页专表第'+t.row+'行（含3行表头）· 2026年计划数'
   const records=classes.filter(r=>r.sourceLocator===location)
   expect(records).toHaveLength(1)
   const v=records[0]!,isZ=t.site==='珠海校区',prep=t.kind==='预科班'
   expect(v).toMatchObject({province:t.province,year:2026,level:'major',type:'plan',
    educationLevel:prep?'预科':'普通本科',schoolName:isZ?campus:root,category:t.cat,
    admissionType:label,planCount:t.n,majorName:t.name,text:t.site+' · '+label})
   for(const k of ['batch','groupCode','majorCode','schoolCode','subjectRequirements','minScore','maxScore','tuition','duration'])
    expect(v).not.toHaveProperty(k)
   const s=bySrc.get(v.sourceId)!
   expect(s.sha256).toBe(official.sha)
   const tip=s.reviewNotes?.[v.id]!
   expect(tip.planUrl).toBe(official.url)
   for(const word of [t.kind,t.site,t.province,t.style,'报考资格','未列批次'])expect(tip.text).toContain(word)
   if(prep)expect(tip.text).toContain('不计入普通本科专业名额')
   expect(parent(v.schoolName,v)).toBe(true);expect(solo(v.schoolName,v)).toBe(isZ)
   expect(schoolNameFilter(other,schools)(v.schoolName,v)).toBe(false)
   if(isZ){
    expect(link(v.schoolName,v)).toBe(false)
    for(const edit of [{year:2025},{sourceId:'无来源'},{province:'河北'},{type:'admission'}])
     expect(parent(v.schoolName,{...v,...edit})).toBe(false)
   }
   expect(direct(v)).toBe(t.codes.length===1?t.codes[0]:undefined)
   expect(members(v)).toEqual(t.codes.length>1?t.codes:[])
   if(t.codes.length>1){
    for(const edit of [{year:2025},{planCount:99},{province:'湖北'},{schoolName:other},{majorName:'物理学类'},{sourceLocator:'第99行'}])
     expect(members({...v,...edit})).toEqual([])
   }
 })
})
