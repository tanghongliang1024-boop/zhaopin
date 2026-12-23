import {describe,expect,it} from 'vitest'
import {majorCodeLookup} from '../../src/modules/admissions/domain/major-query'
import {buildFour} from '../../scripts/data/jiangxi-2025-four'
import raw from '../../scripts/data/jiangxi-2025-four.json'
import proof from '../../scripts/data/jiangxi-2025-majors.json'

const cases=[
 ['人力资源管理','120206',6],['劳动与社会保障','120403',6],['市场营销','120202',7],
 ['旅游管理','120901K',6],['商务英语','050262',6],['社会工作','030302',6],
 ['电子商务','120801',7],['行政管理','120402',5],['国际商务','120205',6],
 ['国际经济与贸易','020401',7],['虚拟现实技术','080916T',5],['产品设计','130504',1],
 ['数字媒体艺术','130508',2],['舞蹈表演','130204',1],['社会体育指导与管理','040203',1]
] as const
const search=majorCodeLookup(cases.flatMap(([name,code])=>[
 {code,name,level:'bachelor'},{code:'C'+code,name,level:'college'},{code:'P'+code,name,level:'vocational-bachelor'}]))
const {records,sources}=buildFour(raw,proof)
const jx=records.filter(r=>r.schoolName==='江西财经大学')
describe('江西财经大学江财学工字〔2025〕10号与本校招生计划逐方向交叉核实',()=>{
  it.each(cases)('%s 只在普通本科目录命中 %s，共 %i 条',(name,code,n)=>{
    const candidates=jx.filter(r=>r.majorName===name||r.majorName.startsWith(name+'('))
    expect(candidates).toHaveLength(n)
    for(const r of candidates){
      expect(search(r)).toBe(code)
      const {educationLevel,...without}=r
      expect(educationLevel).toBe('普通本科')
      expect(search(without)).toBeUndefined()
      expect(search({...r,educationLevel:'专科'})).toBe('C'+code)
      expect(search({...r,educationLevel:'职业本科'})).toBe('P'+code)
    }
  })
  it('普通本科依据不能生成计划、替代批次、串至另三校或更改人数',()=>{
    expect(jx).toHaveLength(259)
    expect(new Set(jx.map(r=>r.majorName)).size).toBe(76)
    expect(jx.every(r=>r.educationLevel==='普通本科'&&!('batch'in r)&&!('groupCode'in r))).toBe(true)
    expect(jx.filter(r=>['运动训练','音乐学'].includes(r.majorName))).toHaveLength(0)
    expect(jx.filter(r=>search(r)).reduce((sum,r)=>sum+r.planCount,0)).toBe(718)
    expect(records.filter(r=>r.schoolName!=='江西财经大学'&&r.educationLevel==='普通本科')).toHaveLength(0)
  })
  it('学校原件链接和行号明确，小方向单独对照',()=>{
    const ref=sources.find(s=>s.id===jx[0]?.sourceId)!
    expect(Object.keys(ref.reviewNotes??{})).toHaveLength(259)
    for(const [name,page,row]of [['人力资源管理(数智人力)',5,26],['音乐学(声乐)',9,68],['音乐学(器乐)',9,69],['数字媒体艺术(VR艺术设计)',8,64],['国际经济与贸易(BA方向)',9,76]] as const){
      const r=jx.find(i=>i.majorName===name)!
      const note=ref.reviewNotes![r.id]!
      expect(note.text).toContain('第'+page+'页第'+row+'项')
      expect(note.planUrl).toBe('https://jwc.jxufe.edu.cn/uploadfile/186/Attachment/5396d40a66.pdf')
    }
  })
  it('原件错年、调序、删方向、异域、错摘要或缺失时不出具新的层次依据',()=>{
    for(const fake of [null,{...proof,publishedAt:'2026-01-01'},{...proof,rows:proof.rows.slice(1)},{...proof,rows:proof.rows.slice().reverse()},{...proof,url:'https://example.org/'},{...proof,sha256:'00'}]){
      expect(()=>buildFour(raw,fake)).toThrow(/核对/)
    }
  })
})
