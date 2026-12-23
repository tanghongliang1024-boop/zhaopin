import {it,expect} from 'vitest'
import {readFileSync} from 'node:fs'
import {readClasses} from '../../scripts/data/bnu-classes.ts'
import {readCampus} from '../../scripts/data/bnu-zhuhai-2026.ts'
import basis from './campus-1328.json'
import {memberPlanLookup} from '../../src/modules/admissions/domain/major-query'
import names from '../../src/modules/admissions/named-member-majors.json'

type RecordRow={id:string,year:number,schoolName:string,majorName:string,level:string,campus?:string}
const db=(p:string):unknown=>JSON.parse(readFileSync('dist/admissions-db/'+p,'utf8'))
const m=db('manifest.json') as {provinces:{files:{file:string,year:number,type:string}[]}[]}
const rows: RecordRow[]=[]
for(const loc of m.provinces)for(const f of loc.files)if(f.type==='plan'&&f.year===2026){
 const data=db(f.file)as {records:RecordRow[]}
 for(const t of data.records)if(t.schoolName.startsWith('北京师范大学'))rows.push(t)
}
const sites:Readonly<Record<string,string>>=basis
const catalogue=Object.entries(names).map(([code,data])=>({code,name:data[0]!,level:data[1]!}))
const members=memberPlanLookup(catalogue)
it('31地分省表和三类单列表的全部1328条校区详情需对应原件',()=>{
 expect(rows).toHaveLength(1328)
 expect(new Set(rows.map(x=>x.id))).toEqual(new Set(Object.keys(sites)))
 const bad=rows.filter(x=>x.campus!==sites[x.id])
 expect(bad.length,bad.slice(0,4).map(x=>x.id).join(' ')).toBe(0)
 expect(rows.filter(x=>x.campus==='北京校区')).toHaveLength(842)
 expect(rows.filter(x=>x.campus==='珠海校区')).toHaveLength(486)
})
it('分省接入的436条珠海计划需保留结构化校区名',()=>{
 const input=readCampus(readFileSync('scripts/data/bnu-zhuhai-2026.json','utf8'))
 expect(input.records).toHaveLength(436)
 for(const r of input.records)expect(r).toMatchObject({campus:'珠海校区'})
})
it('专表接入的24条分别保留原表第四列',()=>{
 const input=readClasses(readFileSync('scripts/data/bnu-classes-evidence.json','utf8'))
 expect(input.records).toHaveLength(24)
 for(const r of input.records){expect(sites[r.id]).toBeTruthy();expect(r).toMatchObject({campus:sites[r.id]})}
})
it('校区换名或删去需重新核对全部314条大类关系',()=>{
 const active=rows.filter(x=>members(x).length>0)
 expect(active).toHaveLength(314)
 for(const x of active){
  const {campus,...missing}=x
  expect(members(missing)).toEqual([])
  const mismatch={...x,campus:campus==='北京校区'?'珠海校区':'北京校区'}
  expect(members(mismatch)).toEqual([])
 }
})
