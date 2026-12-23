// Convert only an explicitly scoped, source-checked school table. No filing fields are imported.
export interface CollegeLine {
  province:string; locator:string; name:string; count:number
  direction?:string; category?:string; batch?:string; kind?:string; duration?:string; tuition?:string
  requirements?:string; campus?:string; printedCode?:string; schoolMajor?:string; remarks?:string
}
export interface SchoolPacket {
  type:'plan'; year:number; province:string; slug:string; code:string; name:string; title:string
  url:string; assetUrl?:string; sha256:string; received:string; note:string; rows:readonly CollegeLine[]
  expectedRows:number; expectedSeats:number
}
function text(value:unknown):value is string {
  return typeof value==='string'&&value.length>0&&value.trim()===value
}
function publicUrl(url:string){
  if(!text(url))return false
  try{
    const u=new URL(url)
    return ['http:','https:'].includes(u.protocol)&&!!u.hostname&&!u.username&&!u.password
  }catch{return false}
}
// Scope is limited to the reviewed Hebei undergraduate publications.
// New titles, levels and categories need their own source review.
const sourceTitles=new Set([
  '2026年本科招生计划','2026年本科招生计划（河北）','2026年本科招生计划（省级统考专业）',
  '2026年秋季分省分专业招生计划','2026年艺术类统考专业本科招生简章',
  '2026年招生计划','2026年河北省招生计划','2026年河北分专业招生计划'
])
const batches=new Set(['本科提前批B段','本科'])
const categories=new Set(['历史类','物理类','不分科类','艺术(不分科目类)','艺体类'])
const kinds=new Set(['省级统考专业','艺术','艺术类统考专业','按高考文化课成绩录取','按综合成绩录取','普通高考'])
function verifiedDate(value:string){
  if(!text(value)||!/^\d{4}-\d{2}-\d{2}$/.test(value)||value<'2026-01-01')return false
  const date=new Date(value+'T00:00:00Z')
  return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value
}
function hasScopeMismatch(entry:object){
  return ('year' in entry&&entry.year!==2026)||('type' in entry&&entry.type!=='plan')||
    ('level' in entry&&entry.level!=='major')||('educationLevel' in entry&&entry.educationLevel!=='本科')||
    ('round' in entry&&entry.round!=='初次')||('admissionType' in entry)||('quotaScope' in entry)
}
function hasInvalidLabel(label:string){
  return /合计|小计|总计|汇总|总数|全国计划|不分省|招生计划|征集|调剂|补录|专科|录取结果|投档|计划[）)]?$/.test(label.replace(/\s+/g,''))
}
const collect=(s:SchoolPacket)=>{
  if(s.type!=='plan'||s.year!==2026||s.province!=='河北'||!text(s.title)||!text(s.name)||!text(s.note)||
     !text(s.slug)||!/^[a-z0-9-]+$/.test(s.slug)||!text(s.code)||!/^\d{10}$/.test(s.code)||
     !text(s.sha256)||!/^[a-f0-9]{64}$/.test(s.sha256)||!verifiedDate(s.received)||hasScopeMismatch(s)||
     !publicUrl(s.url)||(s.assetUrl!==undefined&&!publicUrl(s.assetUrl))||
     !sourceTitles.has(s.title)||'batch'in s||'kind'in s||'category'in s||
     !Array.isArray(s.rows)||!s.rows.length)throw new Error('要求当年河北学校计划原件及校名标识')
  const id='hb-art26-'+s.code+'-'+s.sha256.slice(0,16)
  const source={id,type:'plan',years:[2026],province:s.province,sha256:s.sha256,title:s.name+' · '+s.title,url:s.url,
    ...(s.assetUrl?{assetUrl:s.assetUrl}:{}),retrievedAt:s.received,notes:s.note}
  const seen=new Set<string>()
  const excluded:{school:string;province:string;locator:string;count:number;name:string;reason:string}[]=[]
  const records=s.rows.flatMap((r:CollegeLine,i:number)=>{
    if(!text(r.locator)||seen.has(r.locator)||!text(r.name)||hasInvalidLabel(r.name)||hasScopeMismatch(r)||
       (r.batch!==undefined&&!batches.has(r.batch))||(r.category!==undefined&&!categories.has(r.category))||
       (r.kind!==undefined&&!kinds.has(r.kind))||
       !Number.isSafeInteger(r.count)||r.count<1||!['河北','全国'].includes(r.province)||
       (r.printedCode!==undefined&&!/^\d{6}[A-Z]*$/.test(r.printedCode))||
       [r.direction,r.category,r.batch,r.kind,r.duration,r.tuition,r.requirements,r.campus,r.schoolMajor,r.printedCode,r.remarks]
         .some(x=>x!==undefined&&!text(x))||(r.direction!==undefined&&hasInvalidLabel(r.direction))){
      throw new Error('检查校表行、招生范围与人数 '+s.name+' '+r.locator)
    }
    seen.add(r.locator)
    if(r.province==='全国'){
      excluded.push({school:s.name,province:r.province,locator:r.locator,count:r.count,name:r.name,reason:'全国计划不分摊到河北'})
      return []
    }
    const majorName=r.direction?r.name+'('+r.direction+')':r.name
    return [{id:id+'-r'+(i+1),sourceId:id,type:'plan',year:2026,province:'河北',level:'major',educationLevel:'本科',
      schoolName:s.name,majorName,planCount:r.count,category:r.category??'原表未分科类',sourceLocator:r.locator,
      ...(r.batch?{batch:r.batch}:{}),...(r.kind?{admissionType:r.kind}:{}),
      ...(r.duration?{duration:r.duration}:{}),...(r.tuition?{tuition:r.tuition}:{}),
      ...(r.campus?{campus:r.campus}:{}),...(r.requirements?{subjectRequirements:r.requirements}:{}),
      ...(r.printedCode?{universityPrintedCode:r.printedCode}:{}),...(r.schoolMajor?{universityMajorCode:r.schoolMajor}:{}),
      text:[r.remarks,r.batch==='本科提前批B段'?'省级报考代号待核。':'省级报考批次与代号待核。'].filter(Boolean).join(' ')}]
  })
  const seats=records.reduce((n,r)=>n+r.planCount,0)
  if(records.length===0||records.length!==s.expectedRows||!Number.isSafeInteger(seats)||seats!==s.expectedSeats)
    throw new Error('校表河北行数或人数不符 '+s.name)
  return {source,records,excluded}
}
export function collectHebeiPlans(packets:readonly SchoolPacket[]){
  if(!packets.length||new Set(packets.map(s=>s.name)).size!==packets.length||
    new Set(packets.map(s=>s.code)).size!==packets.length)throw new Error('院校重复或空表')
  const groups=packets.map(collect)
  return {sources:groups.map(g=>g.source),records:groups.flatMap(g=>g.records),excluded:groups.flatMap(g=>g.excluded)}
}
