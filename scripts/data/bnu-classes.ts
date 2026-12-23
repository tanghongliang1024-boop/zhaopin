import {createHash} from 'node:crypto'

// 对应北京师范大学2026年内地班、预科班及民族班专表。仅保留左侧七列，不导入历年录取分。
const sha='4ca1c86d05d0d3cb1ca177ea353ad18ca98ed506fa360f06ef9cde56e0a16617'
type Sheet={url:string,sha:string,rows:(string|null)[][]}
type Notes=Record<string,{text:string,planUrl:string}>
const region:Readonly<Record<string,string>>={'新疆':'65','西藏':'54','内蒙古':'15','青海':'63'}
export function readClasses(text:string){
 if(createHash('sha256').update(text,'utf8').digest('hex')!==sha)
  throw new Error('单列表内容有变动，须重新核对年度、来源及全部计划。')
 const data=JSON.parse(text) as Sheet
 const fields:string[]=[]
 const notes=new Map<string,Notes>()
 const records=data.rows.map((row,i)=>{
  for(let col=0;col<5;col++)if(row[col])fields[col]=row[col]!
  const [kind,province,style,campus,category]=fields
  if(!kind||!province||!region[province]||!style||!campus||!category||!row[5]||!row[6])
   throw new Error('须重新核对合并单元格。')
  const sourceId='bnu-classes-2026-'+region[province],id=sourceId+'-r'+(i+4)
  const list=notes.get(province)??{}
  const prep=kind==='预科班',admissionType=kind+'（'+style+'）'
  const hint=prep?'属少数民族预科班，不计入普通本科专业名额。':style==='公费师范生'?'公费师范生的协议及履约要求请另查专项简章。':''
  list[id]={
   text:province+' · '+campus+' · '+admissionType+'。'+hint+'专表未列批次、选科及省编代号。报考资格和投档规则请核对当年省级招考机构及学校公告。',
   planUrl:data.url
  }
  notes.set(province,list)
  return {id,sourceId,province,year:2026,type:'plan',level:'major',category,admissionType,campus,
   schoolName:campus==='珠海校区'?'北京师范大学(珠海校区)':'北京师范大学',
   majorName:row[5],planCount:Number(row[6]),educationLevel:prep?'预科':'普通本科',
   text:campus+' · '+admissionType,sourceLocator:'第1页专表第'+(i+4)+'行（含3行表头）· 2026年计划数'}
 })
 const sources=Array.from(notes,([province,reviewNotes])=>({
  id:'bnu-classes-2026-'+region[province],url:data.url,sha256:data.sha,years:[2026],type:'plan',retrievedAt:'2026-12-21',
  title:'北京师范大学 2026 年内地班、预科班及民族班招生计划 · '+province,
  notes:'限专表所列招生类型。按校区分开报考，预科班仅按预科列示。不得从录取分推算专业人数或选科。',
  reviewNotes
 }))
 return {records,sources}
}
