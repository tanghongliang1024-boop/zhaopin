import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {describe,it,expect} from 'vitest'
import refs from '../../scripts/data/hbjx-tables-67.json'
import expected from './hbjx67c-expected.json'
import pages from '../../scripts/data/hbjx-pages-67.json'
type Line=Record<string,string|number>
type Source={id:string;sha256:string;url:string;assetUrl?:string;levelProof?:{sha256:string};schoolIdentity:{row:number};reviewNotes?:Record<string,{text:string;planUrl:string}>}
type Ref={file:string;type:string;year:number}
const read=<T>(f:string):T=>JSON.parse(readFileSync(resolve('dist/admissions-db',f),'utf8')) as T
const m=read<{sources:Source[];provinces:{province:string;files:Ref[]}[]}>('manifest.json')
const all=m.provinces.flatMap(p=>p.files.filter(f=>f.type==='plan'&&(p.province==='江西'&&f.year===2025||p.province==='河北'&&f.year===2026)).flatMap(f=>read<{records:Line[]}>(f.file).records))
const source=new Map(m.sources.map(s=>[s.id,s] as const))
describe('冀赣校方合并表格、跨省列和本专科按原始来源逐行展示',()=>{
 it('13 个原无计划格应有 302 项 3261 人，合计和专项说明都只计一次',()=>{
  const part=all.filter(r=>refs.some(t=>t.school===r.schoolName&&t.year===r.year&&t.province===r.province))
  expect(part.length).toBe(302)
  expect(new Set(part.map(r=>r.id)).size).toBe(302)
  expect(part.reduce((n,r)=>n+Number(r.planCount),0)).toBe(3261)
  expect(new Set(part.map(r=>r.sourceId)).size).toBe(17)
  expect(new Set(part.map(r=>r.schoolName)).size).toBe(11)
 })
 it('全省优师汇总只作对账，分县不重计，不根据录取顺序推代号',()=>{
   const special=all.filter(t=>t.schoolName==='河北民族师范学院'&&t.admissionType==='优师专项')
   expect(special).toHaveLength(60)
   expect(special.filter(t=>t.category==='历史类')).toHaveLength(7)
   expect(special.reduce((n,t)=>n+Number(t.planCount),0)).toBe(153)
   expect(special.every(t=>t.batch==='本科提前批B段'&&Number(t.planCount)>0&&!t.applicationMajorCode&&!t.majorCode)).toBe(true)
   for(const [term,cat,count]of [['数学','物理类',53],['物理','物理类',50],['化学','物理类',35],['小学','物理类',6],['小学','历史类',9]]as const){
    expect(special.filter(t=>String(t.majorName).startsWith(term)&&t.category===cat).reduce((n,t)=>n+Number(t.planCount),0)).toBe(count)
   }
 })
 for(const item of expected){
  const r=item.want
  it([item.key,item.page,item.row,r.schoolName,r.year,r.province,r.majorName,r.category,item.comment].join('/'),()=>{
   const found=all.filter(t=>t.schoolName===r.schoolName&&t.province===r.province&&t.year===r.year&&t.majorName===r.majorName&&t.category===r.category&&t.educationLevel===r.educationLevel&&(!item.county||String(t.text).includes('定向就业区县：'+item.county+'。')))
   expect(found.length).toBe(1)
   const a=found[0]!
   expect(a).toMatchObject(r)
   const base=refs.find(x=>x.key==='二5')!
   const raw=refs.find(x=>x.key===item.key)||{...base,...pages.counties.find(x=>x.key===item.key)!}
   const s=source.get(String(a.sourceId))
   expect(s).toMatchObject({sha256:item.sha,url:raw.url,schoolIdentity:{row:raw.moe.row}})
   if(raw.asset)expect(s?.assetUrl).toBe(raw.asset)
   if(raw.policy.sha)expect(s?.levelProof?.sha256).toBe(raw.policy.sha)
   expect(a.sourceLocator).toContain('第 '+item.row+' 行')
   if(raw.loc==='PDF')expect(a.sourceLocator).toContain('第 '+item.page+' 页')
   for(const key of ['majorCode','applicationMajorCode','groupCode','schoolCode','admittedCount','minScore'])expect(a).not.toHaveProperty(key)
   if(!('batch'in r))expect(a).not.toHaveProperty('batch')
   if(item.comment)expect(a.text).toContain(item.comment)
   if(item.key==='二23')expect(a.admissionType).toBe('普通批')
   if(item.key==='三41')expect(a.text).toContain('艺术类')
   const note=s?.reviewNotes?.[String(a.id)]
   if(item.county){
    expect(a.admissionType).toBe('优师专项')
    expect(a.text).toContain('师范：是')
    expect(a.sourceLocator).toContain(item.county)
    expect(note?.text).toContain('非定向')
    expect(note?.planUrl).toBe(base.url)
   }
   if(['三6','二251','二328'].includes(item.key)){
     expect(note?.text).toContain('英语')
     if(item.key==='三6'){expect(a).not.toHaveProperty('tuition');expect(note?.text).toContain('收费类别待核')}
     expect(note?.planUrl).toBe(raw.policy.url)
   }
   if(item.key==='二251'&&['经济统计学','数字经济'].includes(r.majorName))expect(note?.text).toContain('几何图形')
   if(item.key==='二251'&&r.majorName==='计算机科学与技术')expect(note?.text).toContain('显示器')
   if(item.key==='二328')expect(note?.text).not.toContain('显示器')
   if(item.key==='二315'&&['视觉传达设计','环境设计'].includes(r.majorName))expect(note?.text).toContain('色觉异常Ⅱ度')
   if(item.key==='三41'){
    expect(note?.text).toContain('统考')
    if(r.majorName.includes('本研衔接公费师范'))expect(a.admissionType).toBe('本研衔接公费师范')
    else expect(a).not.toHaveProperty('admissionType')
    if(r.majorName==='舞蹈学')expect(note?.text).toContain('中国舞、现代舞')
    if(!r.majorName.startsWith('音乐学')&&r.majorName!=='舞蹈学')expect(note?.text).toContain('80%')
    if(r.majorName.includes('公费师范'))expect(note?.text).toContain('生活费')
   }
  })
 }
})
