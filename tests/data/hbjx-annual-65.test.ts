import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {expect,describe,it} from 'vitest'
import annual from '../../scripts/data/hbjx-annual-65.json'
import targets from './hbjx65-expected.json'

type Line={sourceId:string;id:string;year:number;type:string;province:string;schoolName:string;category:string;level:string
  planCount:number;majorName:string;sourceLocator:string;text:string;educationLevel?:string}
type Proof={id:string;sha256:string;url:string;assetUrl?:string;levelProof?:{url:string;sha256:string};notes:string}
const get=<T>(file:string):T=>JSON.parse(readFileSync(resolve('dist/admissions-db',file),'utf8')) as T
const index=get<{provinces:{province:string;files:{file:string;type:string;year:number}[]}[];sources:Proof[]}>('manifest.json')
const byId=new Map(index.sources.map(s=>[s.id,s] as const))
const all=index.provinces.filter(x=>['江西','河北'].includes(x.province)).flatMap(p=>p.files.filter(e=>e.type==='plan'&&e.year===(p.province==='江西'?2025:2026))
  .flatMap(e=>get<{records:Line[]}>(e.file).records)).filter(r=>annual.some(p=>p.school===r.schoolName&&p.year===r.year&&p.province===r.province))
const selected=all.filter(r=>annual.slice(0,-1).some(p=>p.sha===byId.get(r.sourceId)?.sha256))
describe('冀赣校方初次表，逐格核验科类、生源、名额和原件',()=>{
  it('11 个校省年格的计划人数和取得的原表一致，来源及行号不可重用',()=>{
    expect(selected).toHaveLength(170)
    expect(new Set(selected.map(r=>r.id)).size).toBe(170)
    expect(new Set(selected.map(r=>r.sourceId)).size).toBe(12)
    expect(selected.reduce((s,r)=>s+r.planCount,0)).toBe(508)
    expect(selected.filter(r=>r.province==='河北')).toHaveLength(36)
    expect(selected.filter(r=>r.province==='江西')).toHaveLength(134)
  })
  it.each(targets)('$schoolName $sourceLocator $majorName',target=>{
    const rows=selected.filter(r=>r.schoolName===target.schoolName&&r.sourceLocator===target.sourceLocator)
    expect(rows).toHaveLength(1)
    const r=rows[0]!
    expect(r).toMatchObject({...target,level:'major',type:'plan'})
    for(const k of ['majorCode','schoolCode','groupCode','applicationMajorCode','batch','score','admittedCount'])expect(r).not.toHaveProperty(k)
    const orig=annual.find(p=>p.school===target.schoolName&&p.province===target.province&&p.year===target.year&&(p.school!=='辽宁理工职业大学'||p.key===(target.educationLevel==='专科'?'h670c':'h670')))!
    const source=byId.get(r.sourceId)
    expect(source).toMatchObject({sha256:orig.sha,url:orig.url})
    expect(source?.assetUrl??'').toBe(orig.asset)
    expect(r.text).toContain('待核')
    if(orig.policy.sha)expect(source?.levelProof).toMatchObject({url:orig.policy.url,sha256:orig.policy.sha})
  })
  it('在冀网页的八条河南数据必须隔离，江西同校26条不能被误排除',()=>{
    const diff=annual.find(p=>p.key==='h1')!
    expect(diff.pages[0]!.slice(1).map(x=>x[0])).toEqual(Array(8).fill('河南'))
    expect(index.sources.some(s=>s.sha256===diff.sha)).toBe(false)
    expect(selected.filter(r=>r.schoolName==='湖南文理学院'&&r.province==='江西')).toHaveLength(26)
    expect(selected.filter(r=>r.schoolName==='湖南文理学院'&&r.province==='河北')).toHaveLength(0)
  })
  it('药学类是一个名额，三个成员由章程确认',()=>{
    const plan=selected.filter(r=>r.schoolName==='天津医科大学'&&r.majorName==='药学类')
    expect(plan).toHaveLength(1)
    expect(plan[0]?.text).toContain('临床药学、药学、药物制剂')
    expect(plan[0]?.planCount).toBe(1)
  })
  it('保留学校对体检、艺术栏与专业科类的原文限制',()=>{
    expect(selected.filter(r=>r.schoolName==='山东协和学院'&&r.text.includes('不招色盲色弱'))).toHaveLength(5)
    expect(selected.filter(r=>r.schoolName==='黑龙江交通职业技术学院'&&r.text.includes('不招收色盲、色弱'))).toHaveLength(20)
    expect(selected.find(r=>r.schoolName==='福建师范大学协和学院'&&r.majorName==='休闲体育')?.text).toContain('科类待核')
    expect(selected.filter(r=>r.schoolName==='天津医科大学'&&r.text.includes('合并'))).toHaveLength(17)
  })
})
