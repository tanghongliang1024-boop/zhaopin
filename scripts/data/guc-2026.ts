import {createHash} from 'node:crypto'

// 吉利学院 2026 分省原表。按省表查重后保留原有闽、黑、藏，不以校表覆盖报考代码或全国不分省计划。
type Line=[province:string,region:string,row:number,school:string,batch:string,category:string,group:string,
  majorName:string,requirement:string,count:number]
type Sheet={photos:Record<string,{url:string,sha:string}>,rows:Line[]}
type Notes=Record<string,{text:string,planUrl:string}>
const reviewed='ad103bebb52625037887a64904be26515e7b0a0ca6a3da1cebfdd9b9a69d65e4'
export function readGuc(raw:string){
 if(createHash('sha256').update(raw,'utf8').digest('hex')!==reviewed)
  throw new Error('计划资料发生变化，请先复核两张原图、逐省合计及省表重复项。')
 const data=JSON.parse(raw) as Sheet
 const groups=new Map<string,{province:string,url:string,sha256:string,reviewNotes:Notes}>()
 const records=data.rows.map(([province,region,row,school,batch,category,group,majorName,subject,planCount])=>{
  const pic=province==='四川'?'四川省计划':'川外计划'
  const img=data.photos[pic]
  if(!img)throw new Error('须复核图片来源')
  const sourceId='guc-2026-'+region,id=sourceId+'-r'+row
  const set=groups.get(sourceId)??{province,url:img.url,sha256:img.sha,reviewNotes:{} as Notes}
  const kind=batch.includes('专项')?'区域教育均衡发展专项计划':batch.includes('对口')?'对口招生':''
  const pending=school==='待定'
  const text=[pending?'校表招生代码待定。':'',subject?'':'原表选考要求留空。',kind?'请核对'+kind+'的资格和报考限制。':'',
   majorName.includes('类')?'按大类列示，不把大类人数分配给单个专业。':'','请以生源地招考机构的最新报考代码及计划为准。'].join('')
  set.reviewNotes[id]={text,planUrl:img.url}
  groups.set(sourceId,set)
  return {id,sourceId,province,year:2026,type:'plan',level:'major',schoolName:'吉利学院',educationLevel:'普通本科',
   batch,category,majorName,planCount,...(kind?{admissionType:kind}:{}),
   ...(pending?{}:{schoolCode:school,schoolCodeSystem:'吉利学院校表所列招生代码'}),
   ...(subject?{subjectRequirements:subject}:{}),...(group?{groupCode:group}:{}),
   sourceLocator:pic+' · '+province+' · 第'+row+'条（不计表头）'}
 })
 const sources=Array.from(groups,([id,{province,...details}])=>({
  id,...details,years:[2026],type:'plan',retrievedAt:'2026-12-21',
  title:'吉利学院 2026 年分省招生计划 · '+province,
  notes:'按校方招生表列示，保留专项、对口招生及班型。未公开的专业代号、组号及选科要求留空。'
 }))
 return {records,sources}
}
