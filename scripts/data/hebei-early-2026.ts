export interface Sheet {
  file: string
  sha256: string
  sheet: string
  rows: (number|string|null)[][]
}

export interface Verification {
  file: string
  sha256: string
  subject: string
  records: number
  blank: number
}

type Filing = {
  id: string
  type: 'admission'
  level: 'major'
  province: '河北'
  year: 2026
  category: string
  batch: '本科提前批B段'
  sourceId: string
  round: '平行志愿'
  schoolCode: string
  schoolName: string
  majorCode: string
  majorName: string
  rawRow: number
  sourceLocator: string
  text: string
  minScore?: number
}
type Notes=Record<string,{text:string}>
type Section={file:string,records:Filing[],reviewNotes:Notes}
const fileSubjects:Readonly<Record<string,string>>={
  '27443.xlsx':'历史科目组合','27432.xlsx':'物理科目组合',
  '27436.xlsx':'音乐表演类（声乐）统考','27441.xlsx':'音乐表演类（器乐）统考',
  '27442.xlsx':'舞蹈类统考','27434.xlsx':'美术与设计类统考','27435.xlsx':'戏剧影视表演类统考',
  '27431.xlsx':'戏剧影视导演类统考','27433.xlsx':'书法类统考','27437.xlsx':'播音与主持类统考',
  '27440.xlsx':'服装表演类统考','27438.xlsx':'体育（历史科目组合）','27439.xlsx':'体育（物理科目组合）'
}
function validate(ok:unknown,where:string):asserts ok {
  if (!ok) throw new Error('河北提前批 B 段原表需要复核，位置为 '+where)
}
function label(value:unknown):value is string {
  return typeof value==='string' && value.trim()!==''
}
const compact=(s:unknown)=>typeof s==='string'?s.replace(/\s/g,''):''
const empty=(v:unknown)=>v===null||v===''
const columnNames=['院校代号','院校名称','专业代号','专业名称','投档最低分','投档最低分同分考生排序项']
const title='2026年河北省普通高校招生本科提前批B段平行志愿投档情况统计'
const blankNote='省表说明第3条注明，最低分空白表示控制线上无合格生源，本轮投档人数为0。最终录取情况须另查。'

// 仅适用该公告的十三份原表。先由文件适配器复核原件字节，表内没有分专业招生计划人数。
export function readEarlyFiling(input:Sheet,expected:Verification):Section {
  const {file,sheet,sha256,rows}=input
  const {subject,records:expectedRows,blank}=expected
  validate(sheet==='Sheet1' && file===expected.file && Object.hasOwn(fileSubjects,file) &&
    fileSubjects[file]===subject && typeof sha256==='string' && sha256===expected.sha256 && /^[0-9a-f]{64}$/.test(sha256),file)
  const history=subject==='历史科目组合'
  const physics=subject==='物理科目组合'
  const music=file==='27436.xlsx'||file==='27441.xlsx'
  const category=history?'历史类':physics?'物理类':subject
  const regular=history||physics
  const remark=regular?12:13
  const scoreBasis=regular?'高考总分':'综合成绩'
  validate(Number.isSafeInteger(blank)&&blank>=0&&Number.isSafeInteger(expectedRows)&&
    expectedRows>0 && blank<=expectedRows && rows.length===expectedRows+7,file)
  validate(rows.every(row=>Array.isArray(row)&&row.length===remark+2),file)
  validate(compact(rows[0]![0])===title && rows[1]![0]==='非定向' && rows[1]![6]===subject,file+' A1/G2')
  const headings=rows[2]!
  validate(columnNames.every((n,i)=>compact(headings[i])===n) && headings[remark]==='备注' &&
    headings.filter(x=>x==='备注').length===1,file+' 表头')
  const footer=compact(rows.at(-1)![0])
  validate(rows.at(-2)!.every(empty) && footer.includes('投档成绩一般为'+scoreBasis) &&
    footer.includes('3.投档最低分栏为空的，系控制线上无合格生源，投档数量为0。'),file+' 说明')
  const records:Filing[]=[]
  const reviewNotes:Notes={}
  const sourceId='national-hb2026-b-'+file.slice(0,-5)
  const keys=new Set<string>()
  for(let n=0;n<expectedRows;n++){
    const rawRow=n+6
    const row=rows[rawRow-1]!
    const [schoolCode,schoolName,majorCode,majorName,minScore]=row
    const qualifier=row[remark]
    const where=file+'!'+rawRow
    validate(label(schoolCode)&&/^\d{4}$/.test(schoolCode)&&label(schoolName)&&
      label(majorCode)&&/^[A-Z0-9]{2}$/.test(majorCode)&&label(majorName),where)
    validate(!keys.has(schoolCode+majorCode),where)
    keys.add(schoolCode+majorCode)
    validate(empty(row[remark+1]) && (music ? qualifier==='音乐表演类'||qualifier==='音乐教育类' : empty(qualifier)),where)
    validate(empty(minScore) || (typeof minScore==='number' && Number.isFinite(minScore)&&minScore>0 && minScore<=750),where+' E')
    const direction=schoolName.includes('免费医学定向生')
      ?'院校栏另列“免费医学定向生”，报考条件请核对正式计划和招生章程。':''
    const text='省表科类为'+subject+'。'+(music?'原表备注为'+qualifier+'。':'')+
      '投档成绩一般为'+scoreBasis+'。原表 A2 标注“非定向”。'+direction
    const id=sourceId+'-r'+rawRow
    if(empty(minScore))reviewNotes[id]={text:blankNote}
    records.push({
      id,type:'admission',province:'河北',year:2026,category,batch:'本科提前批B段',sourceId,
      round:'平行志愿',schoolCode,schoolName,majorCode,majorName,level:'major',text,rawRow,
      sourceLocator:sheet+'!A'+rawRow+':'+(regular?'M':'N')+rawRow,
      ...(typeof minScore==='number'?{minScore}:{})
    })
  }
  validate(Object.keys(reviewNotes).length===blank,file+' 空分数')
  return {file,records,reviewNotes}
}

export function uniteFilings(parts:readonly Section[],expected:readonly string[]):{records:Filing[]} {
  const pending=new Set(expected)
  validate(expected.length>0&&expected.length===pending.size&&parts.length===expected.length,'清单')
  const codes=new Set<string>(),ids=new Set<string>(),schools=new Map<string,string>()
  const records:Filing[]=[]
  for(const part of parts) {
    validate(pending.delete(part.file)&&!!part.records.length,part.file)
    for(const r of part.records) {
      const pair=r.schoolCode+r.majorCode
      validate(!codes.has(pair)&&!ids.has(r.id)&&(!schools.has(r.schoolCode)||schools.get(r.schoolCode)===r.schoolName),r.id)
      ids.add(r.id)
      codes.add(pair)
      schools.set(r.schoolCode,r.schoolName)
      records.push(r)
    }
  }
  validate(!pending.size,'漏表')
  return {records}
}
