import {describe,expect,it} from 'vitest'
import {collectHebeiPlans,type SchoolPacket,type CollegeLine} from '../../scripts/data/hebei-school-arts-2026'
const amount:CollegeLine={locator:'第1页第3行',province:'河北',name:'音乐教育',count:2,printedCode:'130212',remarks:'校方未分主项'}
const packet:SchoolPacket={
  type:'plan',year:2026,slug:'test',province:'河北',name:'甲艺术学院',code:'4111111111',title:'2026年本科招生计划',url:'https://school.example.edu.cn/26',
  sha256:'ab'.repeat(32),received:'2026-12-20',note:'本科招生计划',rows:[amount],expectedRows:1,expectedSeats:2
}
const fromLine=(x:CollegeLine)=>collectHebeiPlans([{...packet,rows:[x]}])
describe('校方本科计划按生源范围和原表行收录',()=>{
 it('河北合计计划仅留一条，未知科类、批次和代号不借用投档，保留校方数字代码',()=>{
  const r=fromLine(amount)
  expect(r.sources).toHaveLength(1)
  expect(r.records).toMatchObject([{majorName:'音乐教育',category:'原表未分科类',planCount:2,universityPrintedCode:'130212',level:'major',
   province:'河北',year:2026,schoolName:'甲艺术学院',type:'plan',sourceLocator:'第1页第3行'}])
  expect(r.records[0]?.text).toContain('校方未分主项')
  for(const key of ['majorCode','batch','applicationMajorCode','schoolCode','minScore','subjectRequirements'])expect(r.records[0]).not.toHaveProperty(key)
 })
 it('分开音乐学的主项和校方专业代号，数字字符串保留前零，其他报考字段不透传',()=>{
  const r=fromLine({...amount,direction:'器乐主项',schoolMajor:'08',campus:'校区甲',requirements:'物理/历史', ...{schoolCode:'0954',majorCode:'01',minScore:610}})
  expect(r.records[0]).toMatchObject({majorName:'音乐教育(器乐主项)',universityMajorCode:'08',subjectRequirements:'物理/历史',campus:'校区甲'})
  for(const k of ['schoolCode','majorCode','minScore'])expect(r.records[0]).not.toHaveProperty(k)
 })
 it('全国联考、其他生源、合计不能当河北计划，范围显式登记排除',()=>{
  const national={...amount,locator:'第1页第4行',province:'全国',count:12,name:'表演(京剧表演)'}
  const r=collectHebeiPlans([{...packet,rows:[national,amount]}])
  expect(r.records).toHaveLength(1)
  expect(r.records[0]?.planCount).toBe(2)
  expect(r.excluded).toMatchObject([{province:'全国',locator:national.locator,count:12}])
  for(const province of ['','河北省外','河北、山东','山东'])expect(()=>fromLine({...amount,province})).toThrow()
  for(const name of ['合计','总计','小计','全校汇总'])expect(()=>fromLine({...amount,name})).toThrow()
 })
 it('保持同专业同名分列科类和省表定位，无原始位置不收',()=>{
  const b=collectHebeiPlans([{...packet,expectedRows:2,expectedSeats:4,rows:[{...amount,category:'历史类'},{...amount,locator:'第1页第4行',category:'物理类'}]}])
  expect(b.records.map(x=>x.category)).toEqual(['历史类','物理类'])
  expect(new Set(b.records.map(x=>x.id)).size).toBe(2)
  expect(()=>collectHebeiPlans([{...packet,expectedRows:2,expectedSeats:4,rows:[amount,amount]}])).toThrow()
  expect(()=>fromLine({...amount,locator:' '})).toThrow()
 })
 it('两校同名不重复，同校生源重复或页内重放拒绝',()=>{
  const other={...packet,name:'乙艺术学院',code:'4111111112',url:'https://school2.example.edu.cn/26',sha256:'cd'.repeat(32),slug:'second'}
  const result=collectHebeiPlans([packet,other])
  expect(new Set(result.records.map(r=>r.sourceId)).size).toBe(2)
  expect(()=>collectHebeiPlans([packet,packet])).toThrow()
  expect(()=>collectHebeiPlans([packet,{...other,code:packet.code}])).toThrow()
  expect(()=>collectHebeiPlans([packet,{...other,name:packet.name}])).toThrow()
 })
 for(const [k,v]of Object.entries({type:'admission',year:2025,province:'陕西',title:'2026年征集志愿计划',sha256:'bad',url:'',assetUrl:'data:text/plain,a',code:'0001',slug:'',name:'',expectedSeats:3,expectedRows:2,rows:[]})){
  it('拒收错误来源或错量 '+k,()=>expect(()=>collectHebeiPlans([{...packet,[k]:v}])).toThrow())
 }
 it('校表未列代号留空，显示名称或招生条件为空需调查，原表人数须正整数',()=>{
  expect(()=>collectHebeiPlans([])).toThrow()
  for(const count of [NaN,Infinity,0,-1,1.5])expect(()=>collectHebeiPlans([{...packet,rows:[{...amount,count}],expectedSeats:count}])).toThrow()
  for(const x of [{printedCode:'1302120'},{name:'  '},{batch:'本科征集志愿'},{category:'  '},{requirements:'  '},{schoolMajor:'  '}]){
   expect(()=>fromLine({...amount,...x})).toThrow()
  }
 })
 it('公开计划表同一输入顺序稳定、互不改写',()=>{
  const a=JSON.stringify(packet),x=collectHebeiPlans([packet])
  expect(collectHebeiPlans([packet])).toEqual(x)
  expect(JSON.stringify(packet)).toEqual(a)
 })
})


describe('艺术校表来源与行范围冲突时先拒收整份资料',()=>{
 const probes={
  录取分数线:{title:'2026年艺术类录取分数线'},专科计划:{title:'2026年专科招生计划'},
  过期计划更新:{title:'2025年招生计划（2026年更新）'},含别年:{title:'2026年招生计划（参照2025年）'},
  计划外:{title:'2026年本科招生计划录取查询'},月日越界:{received:'2026-13-32'},
  二月溢出:{received:'2026-02-29'},过早采集:{received:'2025-05-01'},
  整表专科批:{batch:'专科批'},整表全国:{kind:'全国计划'},整表征集:{category:'征集'},错学校层次:{educationLevel:'专科'},混合范围:{title:'2026年江西省本科招生计划'}
 }
 for(const [k,alt]of Object.entries(probes))it('整表 '+k,()=>expect(()=>collectHebeiPlans([{...packet,...alt}])).toThrow())
 const rows={
  错层次:{batch:'专科批'},错科类:{category:'征集志愿'},全国无分省:{kind:'全国计划'},
  补充录取:{kind:'补充录取'},错年份:{year:2025},专科:{educationLevel:'专科'},
  录取:{type:'admission'},投档:{kind:'投档'},河北小计:{name:'河北合计'},总数:{name:'艺术本科总计（人）'},
  全国方向:{direction:'全国计划'},数值代号:{printedCode:130212},空范围:{category:'全国'},
  范围不清:{kind:'本科艺术全国联考'},混合报表:{name:'绘画（江西计划）'},明示征集轮次:{round:'征集志愿'},分省集中数:{quotaScope:'全国'},错校表类型:{admissionType:'全国'},错层级:{level:'school'},批次矛盾:{batch:'本科提前批B段（征集）'}
 }
 for(const [k,alt]of Object.entries(rows))it('行冲突 '+k,()=>{
  const mixed={...amount,...alt,locator:'第1页第4行'}
  expect(()=>collectHebeiPlans([{...packet,expectedSeats:4,expectedRows:2,rows:[amount,mixed as CollegeLine]}])).toThrow()
 })
 it('原始明确列示本科批次和科类时如实保留',()=>{
  const v=fromLine({...amount,category:'艺术(不分科目类)',batch:'本科提前批B段',kind:'艺术类统考专业'})
  expect(v.records).toMatchObject([{batch:'本科提前批B段',category:'艺术(不分科目类)',admissionType:'艺术类统考专业',educationLevel:'本科'}])
 })
 it('采集日允许真实闰年，学年须仍为2026',()=>{
  expect(collectHebeiPlans([{...packet,received:'2028-02-29'}]).records[0]?.year).toBe(2026)
 })
})
