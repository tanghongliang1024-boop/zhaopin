import {describe,expect,it} from 'vitest'
import {buildFour} from '../../scripts/data/jiangxi-2025-four'
import levelSource from '../../scripts/data/jiangxi-2025-majors.json'
import raw from '../../scripts/data/jiangxi-2025-four.json'
import verified from './jiangxi64-cells.json'

const {records,sources}=buildFour(raw,levelSource)
const sourceById=new Map(sources.map(s=>[s.id,s] as const))
const exactly=(school:string)=>records.filter(r=>r.schoolName===school)
describe('江西 2025 校方分专业计划，批次及投档组不得推定',()=>{
  it('仅使用十份有原始摘要的公开材料，同查询复取一份不能重复叠加',()=>{
    expect(sources).toHaveLength(10)
    expect(new Set(sources.map(s=>s.sha256)).size).toBe(10)
    expect(records).toHaveLength(449)
    expect(new Set(records.map(r=>r.id)).size).toBe(449)
    expect(records.reduce((a,v)=>a+v.planCount,0)).toBe(8034)
    expect(new Set(records.map(r=>r.sourceId)).size).toBe(10)
  })
  it.each([['江西财经大学',259,4082],['新疆大学',30,83],['江西科技师范大学',130,3789],['贵州民族大学',30,80]] as const)(
    '%s 分校行数和人数分别核对',(school,rows,n)=>{
      expect(exactly(school)).toHaveLength(rows)
      expect(exactly(school).reduce((a,v)=>a+v.planCount,0)).toBe(n)
    })
  it.each(verified)('$school $sourcePosition $name $category 原表科类、人数、代码及来源',e=>{
    const hits=records.filter(r=>sourceById.get(r.sourceId)?.sha256===e.sha&&r.sourceLocator===e.sourcePosition)
    expect(hits).toHaveLength(1)
    const rec=hits[0]!
    expect(rec).toMatchObject({schoolName:e.school,province:'江西',year:2025,type:'plan',level:'major',majorName:e.name,planCount:e.count,category:e.category})
    const src=sourceById.get(rec.sourceId)!
    expect(src).toMatchObject({province:'江西',year:2025,years:[2025],url:e.url,sha256:e.sha,retrievedAt:'2026-12-17',type:'plan'})
    expect(src.assetUrl??'').toBe(e.asset)
    expect(src.title).toContain(e.school)
    expect(rec.text).toContain('待核')
    for(const f of ['schoolCode','groupCode','batch','majorCode','applicationMajorCode','minScore','admittedCount','catalogMajorCode'])expect(rec).not.toHaveProperty(f)
    expect(rec.universityMajorCode??'').toBe(e.internal)
    expect(rec.universityPrintedCode??'').toBe(e.printed)
    expect(rec.educationLevel??'').toBe(e.school==='江西财经大学'?'普通本科':e.edu)
    expect(rec.tuition??'').toBe(e.fee)
    expect(rec.duration??'').toBe(e.duration)
    expect(rec.campus??'').toBe(e.campus)
    expect(rec.subjectRequirements??'').toBe(e.req)
    expect(rec.admissionType??'').toBe(e.school==='新疆大学'?e.kind:'')
    if(e.school==='江西财经大学')expect(rec.text).toContain('专业备注为'+e.kind)
    if(e.faculty)expect(rec.text).toContain(e.faculty)
    if(e.category.includes('/'))expect(rec.text).toContain('合并')
  })
  it('江财同名同科专项和普通条目分别保留，体育类与专业备注并存',()=>{
    const jf=exactly('江西财经大学')
    expect(jf.filter(r=>r.majorName==='法学'&&r.category==='历史类').length).toBeGreaterThan(1)
    expect(jf.filter(r=>r.text.includes('国家专项计划'))).toHaveLength(54)
    expect(jf.filter(r=>r.text.includes('地方专项计划'))).toHaveLength(70)
    expect(jf.filter(r=>r.text.includes('苏区专项'))).toHaveLength(39)
    expect(jf.find(r=>r.category.includes('体育'))).toMatchObject({majorName:'社会体育指导与管理',planCount:78})
  })
  it('新大四位校印类码、两位代号均不当专业或省编码，完整保留前零',()=>{
    expect(exactly('新疆大学').find(r=>r.majorName==='设计学类')).toMatchObject({universityPrintedCode:'1305',universityMajorCode:'59',planCount:3})
    expect(exactly('新疆大学').find(r=>r.majorName==='马克思主义理论')).toMatchObject({universityPrintedCode:'030504',universityMajorCode:'08'})
    const r=exactly('新疆大学').find(r=>r.majorName==='设计学类')!
    for(const w of ['服装与服饰设计','视觉传达设计','产品设计','3人为大类合计'])expect(r.text).toContain(w)
  })
  it('科师33项公费和8项单独考试不套用校编专业号，方向及定向地不删减',()=>{
    const ks=exactly('江西科技师范大学')
    expect(ks.filter(r=>r.majorName.includes('公费'))).toHaveLength(33)
    expect(ks.filter(r=>r.category==='单独考试')).toHaveLength(8)
    expect(ks.some(r=>r.majorName==='数学与应用数学(公费师范)(定向南昌地区就业)'&&r.planCount===4)).toBe(true)
    expect(ks.every(r=>!r.text.includes('三校生'))).toBe(true)
  })
  it('贵民三图江西列逐页相加为80，合并科类不拆人数，材料类只计一次',()=>{
    const gm=exactly('贵州民族大学')
    expect(gm.filter(r=>r.category.includes('/'))).toHaveLength(13)
    expect(gm.filter(r=>r.category==='艺术（不分科目类）/历史类')).toHaveLength(11)
    expect(gm.filter(r=>r.majorName==='材料类')).toHaveLength(1)
    for(const term of ['材料科学与工程','高分子材料与工程','复合材料与工程','4人为大类合计'])expect(gm.find(r=>r.majorName==='材料类')!.text).toContain(term)
    expect(gm.filter(r=>r.majorName.includes('音乐表演（中外合作办学）')).map(r=>r.planCount)).toEqual([4,4])
  })
  it.each(['省份','年份','计划数','专业备注','专业','科目','批次','专业组'])('拒绝改写校表字段 %s',field=>{
    const bad=structuredClone(raw)
    Object.assign(bad[0]!.rows[0]!,{[field]:'伪变更'})
    expect(()=>buildFour(bad,levelSource)).toThrow(/核对/)
  })
  it('拒绝错图、错页、重复来源或省略末页，也不向下一次读取泄漏对象',()=>{
    const bad=structuredClone(raw)
    bad[9]!.asset=bad[8]!.asset
    for(const input of [bad,raw.slice(0,-1),[...raw,raw[0]],null])expect(()=>buildFour(input,levelSource)).toThrow(/核对/)
    const initial=buildFour(raw,levelSource)
    initial.records[0]!.planCount=10000
    expect(buildFour(raw,levelSource).records[0]!.planCount).toBe(2)
  })
})
