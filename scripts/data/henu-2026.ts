import {createHash} from 'node:crypto'

// 仅接收已核对的两省校方查询页快照。原始表头顺序、排序或内容变化都需重审。
const snapshot='abb9ebc1b3e240769195aed1e7a0a7de46bd351888e9120b32aca2935d43c0d2'
type Row=[province:string,batch:string,category:string,group:string,requirements:string,major:string,count:string,duration:string,fee:string,site:string,note:string]
type Note={text:string,planUrl:string}
const page='https://zs.henu.edu.cn/app/jhcx/index.html'
export function readHenu(raw:string){
 if(createHash('sha256').update(raw,'utf8').digest('hex')!==snapshot)throw Error('须复核校方计划原页及两省筛选结果')
 const input=JSON.parse(raw) as Record<'河北'|'江西',Row[]>
 const held:{province:string,row:number,majorName:string,planCount:number,reason:string}[]=[]
 const sources=([['河北',13],['江西',36]]as const).map(([province,code])=>({
  id:'henu-2026-'+code,url:page,sha256:'fc8a8aa29709c60fb663cfb4a4f37c7dbb5eca292cb5c6af886b4cdb04b5adf3',
  years:[2026],type:'plan',retrievedAt:'2026-12-21',
  title:'河南大学 2026 年本科招生计划 · '+province,reviewNotes:{} as Record<string,Note>,
  notes:'校方查询系统按省筛选。按校表保留办学地点、选科和专业方向，以省级招考机构公布为准。'+
     (province==='河北'?'校表两行音乐学（师范）无法区分，暂缓收录这两行。':'')
 }))
 const records=(['河北','江西'] as const).flatMap((province,index)=>{
  const source=sources[index]!
  const sheet=input[province]
  return sheet.flatMap((line,i)=>{
   const [p,batch,category,group,subjectRequirements,majorName,count,duration,fee,site,note]=line
   const planCount=Number(count),row=i+1
   if(p!==province||!Number.isSafeInteger(planCount)||planCount<=0||!majorName||!site)throw Error('需复核计划行')
   if(sheet.some((other,j)=>j!==i&&line.every((v,k)=>v===other[k]))){
    held.push({province,row,majorName,planCount,reason:'校方两行完全相同，未列省专业代号，需核对河北省分科计划'})
    return []
   }
   const sourceId=source.id,id=sourceId+'-r'+row
   const text=[site,duration,'学费 '+fee+' 元',note,province==='河北'?'另有两行音乐学（师范）待核，暂未计入。':'','计划以省级招考机构正式公布为准。'].filter(Boolean).join(' · ')
   source.reviewNotes[id]={text,planUrl:page}
   return [{id,sourceId,province,year:2026,type:'plan',level:'major',schoolName:'河南大学',educationLevel:'普通本科',
    batch,category,subjectRequirements,majorName,planCount,duration,tuition:fee,campus:site,...(group?{groupCode:group}:{}),
    sourceLocator:'河南大学本科招生计划查询系统 · '+province+' · 默认顺序第'+row+'条 · '+site}]
  })
 })
 return {records,sources,held}
}
