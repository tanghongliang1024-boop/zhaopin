import {it,expect,describe} from 'vitest'
import raw from '../../scripts/data/hbjx-annual-65.json'
import targets from './hbjx65-expected.json'
import {readPublishedTables} from '../../scripts/data/hbjx-annual-65.ts'

describe('只接收已核过原列的学校年度表',()=>{
  it('同名校与相同院校标识的不同省年必须彼此隔离，输入不得被修改',()=>{
    const src=structuredClone(raw)
    const {records,conflicts}=readPublishedTables(src)
    expect(src).toEqual(raw)
    expect(records).toHaveLength(170)
    expect(conflicts).toMatchObject([{school:'湖南文理学院',province:'河北',year:2026,bodyProvince:'河南',rows:8}])
    expect(new Set(records.map(r=>r.id)).size).toBe(170)
    expect(readPublishedTables(src)).toEqual(readPublishedTables(raw))
  })
  it.each(targets)('$schoolName $sourceLocator 依原表校验',expected=>{
    const data=readPublishedTables(raw)
    const hits=data.records.filter(r=>r.schoolName===expected.schoolName&&r.sourceLocator===expected.sourceLocator)
    expect(hits).toHaveLength(1)
    expect(hits[0]).toMatchObject(expected)
  })
  it('安顺 0 人不单列，仰恩合计行不新增，黑交物理和历史小计分别核对',()=>{
    const rows=readPublishedTables(raw).records
    expect(rows.every(r=>r.planCount>0)).toBe(true)
    expect(rows.filter(r=>r.schoolName==='仰恩大学').map(r=>r.planCount)).toEqual([2,3])
    for(const [category,q] of [['物理（理）',56],['历史（文）',24]] as const){
      const subset=rows.filter(r=>r.schoolName==='黑龙江交通职业技术学院'&&r.category===category)
      expect(subset).toHaveLength(10)
      expect(subset.reduce((s,r)=>s+r.planCount,0)).toBe(q)
    }
  })
  it('印刷代码原样保留，不改成报考代号或目录代码',()=>{
    const rows=readPublishedTables(raw).records
    const item=rows.find(r=>r.schoolName==='张家界学院'&&r.majorName==='人工智能')
    expect(item?.universityPrintedCode).toBe('080717')
    expect(item).not.toHaveProperty('majorCode')
    expect(rows.find(r=>r.schoolName==='西安航空学院'&&r.majorName==='飞行器制造工程')?.universityMajorCode).toBe('08')
    expect(rows.filter(r=>r.schoolName==='湖南文理学院'&&r.universityPrintedCode?.endsWith('H'))).toHaveLength(3)
  })
  it.each(['跨省','重复来源','省名换列','截断','重复明细','超范围负数','合并列交换','目录层次','成员变更','校方印刷号','年份替换','抹掉证据','专科跨省截断','将空列改成人数'])('%s 需复核',mode=>{
    const src=structuredClone(raw)
    const find=(id:string)=>src.find(p=>p.key===id)!
    switch(mode){
      case '专科跨省截断':find('h670c').extra.rowspan=5;break
      case '将空列改成人数':find('h670c').pages[0]![18]![4]='1';break
      case '跨省': find('p179').province='河北';break
      case '重复来源':src.push(find('h268'));break
      case '省名换列':find('p130').pages[0]![0]![18]='河北';break
      case '截断':find('p35').pages.pop();break
      case '重复明细':find('q109').pages[0]!.push([...find('q109').pages[0]![6]!]);break
      case '超范围负数':find('q126').pages[2]![4]![17]='-1';break
      case '合并列交换':find('p245').pages[0]![5]![17]='6╱14';break
      case '目录层次':find('h670').moe.level='专科';break
      case '成员变更':find('p130').extra.members?.push('化学');break
      case '校方印刷号':find('p179').pages[0]![71]![4]='(080717T)人工智能';break
      case '年份替换':find('h177').year=2026;break
      case '抹掉证据':find('p35').sha='';break
    }
    expect(src).not.toEqual(raw)
    expect(()=>readPublishedTables(src)).toThrow(/原表|重新核对/)
  })
})
