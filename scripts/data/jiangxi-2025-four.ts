import {createHash} from 'node:crypto'
import checkedNames from './jiangxi-2025-same-name.json'

// 仅接受已对照原件和逐行证据的四所校表。输入变化必须先留存新原件并重新审查。
const reviewed='8a79a12959b2f1fb39e03e30820b92230be8b282d909c6ab00624a1854125954'
type Cell={
  省份:'江西';年份:'2025';专业:string;科目:string;计划数:number|string
  学历层次?:'本科';专业备注?:string;类型?:string;代号?:string;校印码?:string;学费?:string;学制?:string
  选科?:string;校区?:string;包含专业?:string;备注?:string;学院?:string;所在校区?:string;收费标准?:string
  行?:string;大类成员?:string
}
type Paper={
  agency:'jxufe'|'xju'|'jxstnu'|'gzmu';code:string;school:string;url:string;asset:string
  sha:string;time:string;tag:string;rows:Cell[]
}
type RecordLine={
  id:string;sourceId:string;type:'plan';year:2025;province:'江西';level:'major';schoolName:string
  majorName:string;category:string;planCount:number;sourceLocator:string;text:string
  educationLevel?:'本科'|'普通本科';universityPrintedCode?:string;universityMajorCode?:string;duration?:string
  campus?:string;tuition?:string;admissionType?:string;subjectRequirements?:string
}
const pending='江西省公布的批次、专业组和报考代号待核，请以省级招生主管部门公布的当年计划为准。'
const requireText=(s:string|undefined):string=>{
  if(!s?.trim())throw new Error('需核对空缺的原件字段')
  return s
}
function detail(p:Paper,c:Cell,number:number):Pick<RecordLine,'sourceLocator'|'text'>&Partial<RecordLine>{
  switch(p.agency){
    case 'jxufe':
      return {
        sourceLocator:'招生计划2025江西全表第'+number+'/'+p.rows.length+'行',
        text:'校方专业备注为'+requireText(c.专业备注)+'。'+pending
      }
    case 'xju': {
      const base='江西2025年 '+p.tag+' 第'+number+'/'+p.rows.length+'行'
      const members=c.包含专业?.split(';').map(m=>m.replace(/^\d{6}-/u,'')).join('、')
      const extra=members?'包含'+members+'，'+c.计划数+'人为大类合计，未列成员各自人数。':''
      return {
        sourceLocator:base,admissionType:requireText(c.类型),
        universityMajorCode:requireText(c.代号),universityPrintedCode:requireText(c.校印码),
        campus:requireText(c.校区),tuition:requireText(c.学费),duration:requireText(c.学制),
        subjectRequirements:requireText(c.选科),
        text:extra+(c.备注||'')+'专业代码和代号均按学校原表留存，仅供核对。'+pending
      }
    }
    case 'jxstnu':
      return {sourceLocator:'江西2025年 每页50条 第'+p.tag+'/3页第'+number+'行',
        text:requireText(c.学院)+'。'+pending,campus:requireText(c.所在校区),tuition:requireText(c.收费标准)}
    case 'gzmu': {
      const note=c.科目.includes('/')?'原表合并列示科类，人数按江西列保留一次，适用科类仍须复核。':''
      const members=c.大类成员?'包含'+c.大类成员+'，'+c.计划数+'人为大类合计，未列成员各自人数。':''
      return {sourceLocator:'2025年本科省外招生计划表 第'+p.tag+'/3图 江西列 专业行'+requireText(c.行),
        text:members+note+pending}
    }
  }
}
type LevelEvidence={url:string;sha256:string;notice:string;report:string;rows:{name:string;position:number;page:number}[]}
type Note={text:string;planUrl?:string;charterUrl?:string}
type LevelLine={name:string;school:string;count:number;category:string;description:string;attachment:number;
  page:number;line:number;support:string;sha:string;charter:string;feeLocator:string}

function sourceNotes(input:unknown):Readonly<Record<string,LevelLine>>{
  const serialized=JSON.stringify(input)
  if(!serialized||createHash('sha256').update(serialized).digest('hex')!=='566bdd38d3d63f2d222b23de0446b2fbadb560f9897bfb2ab124549bf2aca41d')
    throw new Error('需核对同名层次依据与校方原件')
  return JSON.parse(serialized).records as Record<string,LevelLine>
}
function noteForLevel(line:LevelLine,p:Paper,c:Cell):Note{
  if(line.name!==c.专业||line.school!==p.school||line.count!==Number(c.计划数)||line.category!==c.科目||c.学历层次!=='本科')
    throw new Error('需核对校方来源、专业名、科类、计划与证据适用范围')
  const charterUrl=line.charter
  if(!line.attachment){
    return {charterUrl,text:'层次待核。计划只列“本科”，职业本科有同名专业。'+line.description+'此处仅按名称提供查询线索，请对照校方和省级报考目录。'}
  }
  return {charterUrl,planUrl:line.support,text:'职业本科有同名专业。本校普通本科章程附件'+line.attachment+
    '第'+line.page+'页表第'+line.line+'行有对应专业依据。'+line.description}
}
function undergraduateNotice(input:unknown):LevelEvidence{
  const data=JSON.stringify(input)
  if(!data||createHash('sha256').update(data).digest('hex')!=='4c72123814b4201273e7e69fba910ab32f0683636f9d6e3025d6d56a263e8713')
    throw new Error('需重新核对江西财经大学普通本科专业设置原件')
  return JSON.parse(data) as LevelEvidence
}
export function buildFour(input:unknown,levelSource:unknown){
  const evidence=undergraduateNotice(levelSource)
  const levelNotes=sourceNotes(checkedNames)
  const seen=new Set<string>()
  const directions=new Map(evidence.rows.map(t=>[t.name,t] as const))
  const snapshot=JSON.stringify(input)
  if(!snapshot||createHash('sha256').update(snapshot).digest('hex')!==reviewed)
    throw new Error('江西校表与已核对原件快照不符')
  const papers=JSON.parse(snapshot) as Paper[]
  const records:RecordLine[]=[]
  const sources=papers.map(p=>{
    const sourceId='jx25-'+p.code+'-'+p.sha.slice(0,16)
    const reviewNotes:Record<string,Note>={}
    p.rows.forEach((r,i)=>{
      const n=Number(r.计划数)
      if(r.省份!=='江西'||r.年份!=='2025'||!Number.isSafeInteger(n)||n<1)
        throw new Error('需核对当年江西有效计划数')
      const id=sourceId+'-r'+(i+1)
      let educationLevel:RecordLine['educationLevel']=r.学历层次
      // 这是原表中的招生方向，包括括号内的完整方向。不能按同名或校名推断其他表的层次。
      if(p.agency==='jxufe'){
        const line=directions.get(r.专业)
        if(!line||p.code!=='4136010421'||p.school!=='江西财经大学')throw new Error('需核对当年方向')
        educationLevel='普通本科'
        reviewNotes[id]={text:'普通本科层次见江财学工字〔2025〕10号附件第'+line.page+'页第'+line.position+'项。人数取自江西招生计划，省编专业组待核。',planUrl:evidence.url}
      }
      const proof=levelNotes[id]
      if(proof){
        reviewNotes[id]=noteForLevel(proof,p,r)
        seen.add(id)
      }
      records.push({id,sourceId,type:'plan',province:'江西',year:2025,
        schoolName:p.school,level:'major',majorName:r.专业,category:r.科目,planCount:n,
        ...educationLevel?{educationLevel}:{},...detail(p,r,i+1)})
    })
    const suffix=p.agency==='jxstnu'?'第'+p.tag+'页':p.agency==='gzmu'?'第'+p.tag+'图':p.tag
    return {id:sourceId,type:'plan',province:'江西',year:2025,years:[2025],
      title:p.school+'2025年江西招生计划（'+suffix+'）',url:p.url,...p.asset?{assetUrl:p.asset}:{},
      ...Object.keys(reviewNotes).length?{reviewNotes}:{},
      ...p.agency==='jxufe'?{levelProof:{url:evidence.url,sha256:evidence.sha256,article:evidence.notice,report:evidence.report}}:{},
      sha256:p.sha,retrievedAt:p.time.slice(0,10),notes:pending}
  })
  if(seen.size!==Object.keys(levelNotes).length)throw new Error('需核对遗漏的同名专业依据')
  return {sources,records}
}
