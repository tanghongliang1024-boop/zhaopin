import {describe,it,expect} from 'vitest'
import {readEarlyFiling, uniteFilings, type Sheet, type Verification} from '../../scripts/data/hebei-early-2026'

const mk=(art=true)=>{
  const subject=art?'音乐表演类（器乐）统考':'物理科目组合'
  const id=art?'27441':'27432'
  const width=art?15:14
  const line=(start:(string|number)[],end:string|null=null)=>[...start,...Array<null>(width-2-start.length).fill(null),end,null]
  // 四个主字段和 E 分数按原表直接抄录，重复名额与排名不在表中。排序项只用合成值。
  const input: Sheet={file:id+'.xlsx',sheet:'Sheet1',sha256:'e'.repeat(64),rows:[
    line(['2026年河北省普通高校招生本科提前批B段\r\n平行志愿投档情况统计']),
    ['非定向',null,null,null,null,null,subject,...Array<null>(width-7).fill(null)],
    line(['院校\n代号','院校名称','专业\n代号','专业名称','投档\n最低\n分','投档最低分同分考生排序项'],'备注'),
    line([]),line([]),
    ...(art?[line(['0041','安康学院[公办]','21','音乐学',450.575,355,139,93],'音乐教育类'),
         line(['0067','保定学院[公办]','48','音乐学',''],'音乐表演类')]:
         [line(['0599','河北大学(保定市)(国家专项计划)[公办]','10','数学与应用数学',579,221,115])]),
    line([]),line(['说明：\n1.投档成绩一般为'+(art?'综合成绩':'高考总分（统考文化总分+优惠加分）')+'；\n3.投档最低分栏为空的，系控制线上无合格生源，投档数量为0。'])
  ]}
  const verified: Verification={file:id+'.xlsx',sha256:'e'.repeat(64),subject,records:art?2:1,blank:art?1:0}
  return {input,verified}
}
const parse=(art=true)=>{const {input,verified}=mk(art);return readEarlyFiling(input,verified)}
describe('河北 2026 本科提前批 B 段，省表保留投档原义',()=>{
 it('分类取自 G2，E 为空不录 0 分，备注从表头而不是最后一格取得',()=>{
  const {records,reviewNotes}=parse()
  expect(records).toHaveLength(2)
  expect(records[0]).toMatchObject({type:'admission',level:'major',year:2026,province:'河北',batch:'本科提前批B段',round:'平行志愿',
   category:'音乐表演类（器乐）统考',schoolCode:'0041',schoolName:'安康学院[公办]',majorCode:'21',majorName:'音乐学',
   minScore:450.575,rawRow:6,sourceId:'national-hb2026-b-27441',sourceLocator:'Sheet1!A6:N6'})
  expect(records[0]!.text).toContain('原表备注为音乐教育类')
  expect(records[0]!.text).toContain('综合成绩')
  expect(records[1]!.text).toContain('原表备注为音乐表演类')
  expect(records[1]).not.toHaveProperty('minScore')
  expect(reviewNotes[records[1]!.id]!.text).toContain('控制线上无合格生源')
  expect(reviewNotes[records[1]!.id]!.text).toContain('投档人数为0')
  expect(reviewNotes[records[0]!.id]).toBeUndefined()
  for(const r of records)for(const k of ['minRank','admittedCount','applicationMajorCode','planCount','quotaScope','confirmedPlanIds','admissionType','maxScore','averageScore'])expect(r).not.toHaveProperty(k)
 })
 it('物理普通表取到 M 栏，保留方向及代码，不能用排序项作位次',()=>{
  const {input,verified}=mk(false),snapshot=structuredClone(input)
  const {records}=readEarlyFiling(input,verified)
  expect(records[0]).toMatchObject({category:'物理类',schoolCode:'0599',majorCode:'10',majorName:'数学与应用数学',
    schoolName:'河北大学(保定市)(国家专项计划)[公办]',sourceLocator:'Sheet1!A6:M6',minScore:579})
  expect(records[0]!.text).toContain('非定向')
  expect(records[0]!.text).toContain('物理科目组合')
  expect(records[0]!.text).toContain('高考总分')
  expect(records[0]).not.toHaveProperty('minRank')
  expect(input).toEqual(snapshot)
 })
 it('同名不同码、A9、AA、免费医学定向生必须留在原文',()=>{
  const {input,verified}=mk(false)
  const r=input.rows[5]!
  r[1]='某医学院(免费医学定向生)[公办]';r[2]='A9'
  input.rows.splice(6,0,[...r]);input.rows[6]![2]='AA'
  const {records}=readEarlyFiling(input,{...verified,records:2})
  expect(records.map(x=>x.majorCode)).toEqual(['A9','AA'])
  expect(records[0]!.text).toContain('免费医学定向生')
  expect(records[1]!.text).toContain('非定向')
  expect(records[1]!.id).not.toEqual(records[0]!.id)
 })
 it('合并时不能重复某个表，也不能漏表或把相同省编组合再计一次',()=>{
  const a=parse(),p=parse(false)
  expect(uniteFilings([a,p],['27441.xlsx','27432.xlsx']).records).toHaveLength(3)
  for(const bad of [[a,a],[a],[p],[],[a,p,p]])expect(()=>uniteFilings(bad,['27441.xlsx','27432.xlsx'])).toThrow()
  const same={...p,records:p.records.map(x=>({...x,schoolCode:'0041',majorCode:'21'}))}
  expect(()=>uniteFilings([a,same],['27441.xlsx','27432.xlsx'])).toThrow()
 })
 it.each([[0,0,'2025年河北省普通高校招生本科提前批B段平行志愿投档情况统计'],[0,0,'2026年河北省普通高校招生本科批平行志愿投档情况统计'],
  [1,0,'定向'],[1,6,'音乐表演类（声乐）统考'],[2,0,'院校名称'],[2,4,'录取最低分'],[2,5,'位次'],[2,13,'状态'],
  [5,0,'41'],[5,0,41],[5,1,''],[5,2,'A-'],[5,2,21],[5,3,' '],[5,4,'未录取'],[5,4,'450.575'],[5,4,Infinity],[5,4,-2],[5,4,0],
  [5,13,'新类别'],[5,13,null],[5,14,'新增列'],[7,0,'未知行'],[8,0,'说明缺失']] as const)('错年错表、漂移表头或数据列必须阻断 %i %i %s',(i,j,value)=>{
    const {input,verified}=mk();input.rows[i]![j]=value
    expect(()=>readEarlyFiling(input,verified)).toThrow()
 })
 it('核对摘要、页签、文档名及记录数量与空值边界',()=>{
   const {input,verified}=mk()
   for(const d of [{sha256:'a'.repeat(64)},{file:'27190.xlsx'},{sheet:'Sheet2'},{rows:[]},{rows:input.rows.slice(0,-1)}])
     expect(()=>readEarlyFiling({...input,...d},verified)).toThrow()
   for(const d of [{records:0},{records:1},{blank:2},{subject:'艺术类'},{file:'其他.xlsx'}])
     expect(()=>readEarlyFiling(input,{...verified,...d})).toThrow()
   const duplicate=structuredClone(input);duplicate.rows[6]![0]='0041';duplicate.rows[6]![2]='21'
   expect(()=>readEarlyFiling(duplicate,verified)).toThrow()
 })
})
