import {createHash} from 'node:crypto'
import type releases from './hebei-annual-2026.json'
import type summaries from './hebei-review-2026.json'

// Build-time source adapter for the reviewed 2026 河北 releases. New publications
// require an independent transcription and comparison before changing either pin.
const hash=(s:string)=>createHash('sha256').update(s,'utf8').digest('hex')
function pinned<T>(input:unknown,digest:string):T{
  const json=JSON.stringify(input)
  if(!json||hash(json)!==digest)throw new Error('输入与逐项核查的校表不一致，需重核原件')
  return JSON.parse(json) as T
}
type Entry={name:string;category:string;locator:string;count:number;kind?:string;direction?:string;
  requirements?:string;duration?:string;batch?:string;campus?:string}
type Publication={code:string;name:string;title:string;url:string;sha256:string;received:string;note:string;
  rows:Entry[];expectedRows:number;expectedSeats:number;assetUrl?:string;catalogueUrl?:string;charterUrl?:string}
function prepare(s:Publication){
  const id='hb-school26-'+s.code+'-'+s.sha256.slice(0,16)
  const extras:Record<string,{text:string;charterUrl?:string;planUrl?:string}>={}
  const records=s.rows.map((e,i)=>{
    const key=id+'-r'+(i+1)
    const note:string[]=[]
    if(s.charterUrl)extras[key]={text:s.note,charterUrl:s.charterUrl}
    if(s.catalogueUrl){
      note.push(s.note)
      if(e.direction)note.push('校表所列专业或方向为'+e.direction+'。')
      if(e.duration?.includes('2+2'))note.push('选择2+2学制时，前两年在宁波就读，学费每年11万元，后两年英国学费另计。')
      if(e.name==='电气类')note.push('20人为大类合计，未分到各专业。')
      extras[key]={text:'中外合作办学的专业名称和所含方向可对照学校招生专业目录。',planUrl:s.catalogueUrl}
    }
    if(s.name==='浙江工业大学之江学院'&&['电子信息工程','机械工程'].includes(e.name))
      note.push('投档表另列专业方向，校方计划表未细分，方向对应关系待核。')
    if(s.name==='陕西中医药大学')note.push('校方标注仅供参考。')
    note.push(e.batch?'省编报考代号待核。':'省编报考批次与代号待核。')
    return {id:key,sourceId:id,type:'plan',province:'河北',year:2026,schoolName:s.name,level:'major',
      educationLevel:'本科',category:e.category,majorName:e.name,planCount:e.count,sourceLocator:e.locator,
      ...(e.kind?{admissionType:e.kind}:{}),...(e.batch?{batch:e.batch}:{}),
      ...(e.campus?{campus:e.campus}:{}),...(e.duration?{studyLength:e.duration}:{}),
      ...(e.requirements?{subjectRequirements:e.requirements}:{}),text:note.join(' ')}
  })
  if(records.length!==s.expectedRows||records.reduce((n,r)=>n+r.planCount,0)!==s.expectedSeats||
    new Set(records.map(r=>r.sourceLocator)).size!==records.length)
    throw new Error('校表定位或合计不符')
  const source={id,type:'plan',year:2026,years:[2026],province:'河北',url:s.url,title:s.name+' · '+s.title,
    sha256:s.sha256,retrievedAt:s.received,notes:s.note,...(s.assetUrl?{assetUrl:s.assetUrl}:{}),
    ...(Object.keys(extras).length?{reviewNotes:extras}:{})}
  return {records,source}
}
export function annual(input:unknown){
  const data=pinned<typeof releases>(input,'756695a20f08953d94e346cb2ed8ddaf8275b1905e1f7b907b2e9977b88587bd')
  const groups=data.map(prepare)
  return {sources:groups.map(g=>g.source),records:groups.flatMap(g=>g.records)}
}

type Filing={id:string;majorName:string;category:string;schoolCode:string;schoolName:string;sourceId:string}
const allowed=new Set([
  'c73ded7a974419f2dc57031d26d6aa4bf2638eb4bb34249785efb555be077841',
  'b08e6de148c85d0997c2e36f4775f4c11344c76b4e7c00dd5b6c03ade834c9c4',
  '657903337d39e13299cf6d89d68418ba0d90e47b72b0ad4eae2e93738ab23b4a'
])
export function retrospective(input:unknown,filings:readonly Filing[]){
  const references=pinned<typeof summaries>(input,'4b5a3048bd18a8977a385221d7a0f485fd45f41fbc9789b93b1dd9348059e21e')
  if(filings.length!==3||filings.some(r=>!allowed.has(hash(JSON.stringify(Object.keys(r).sort().map(k=>[k,r[k as keyof Filing]]))))))
    throw new Error('西交利物浦大学的省表原行不一致')
  return references.map(x=>{
    const hits=filings.filter(r=>r.majorName===x.major+'(中外合作办学)'&&r.category===x.category)
    if(hits.length!==1)throw new Error('无法核实唯一原行')
    const filing=hits[0]!
    return {sid:filing.sourceId,id:filing.id,note:{
      text:'校方《2026年分省录取数据》'+x.locator+'，'+x.major+'（'+x.requirements+'）计划数 '+x.seats+' 人。仅为回顾页披露，投档前的初次计划仍待核。此数未计入招生计划汇总。',
      retrospectiveUrl:x.url,retrospectiveSha:x.sha256}}
  })
}
