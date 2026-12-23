import {createHash} from 'node:crypto'
import type original from './bnu-zhuhai-2026.json'

type Note={text:string,planUrl:string}
const reviewed='882db94148d7a856a664f09b9f007bc942ac5511759c9e8c99c891c080787512'
// 仅适用于 2026 校方公布的这 28 份珠海校区表。已有省级原表的三地另行对勘。
export function readCampus(text:string){
  if(createHash('sha256').update(text,'utf8').digest('hex')!==reviewed)
    throw new Error('珠海校区录入底稿有变动，须重新核对当年分省原表、章程和履约范围。')
  const data=JSON.parse(text) as typeof original
  const groups=data.pages.map(page=>{
    const {province,id,url,sha}=page
    const notes:Record<string,Note>={}
    const records=page.sheet.map(item=>{
      const key=id+'-r'+item.line
      notes[key]=item.note
      const traditional=province==='新疆'
      return {
        id:key,sourceId:id,year:2026,province,type:'plan',level:'major',educationLevel:'普通本科',
        schoolName:'北京师范大学(珠海校区)',majorName:item.program,admissionType:item.kind,batch:item.batch,
        category:traditional?item.subject:(item.category||'综合改革'),
        ...(!traditional?{subjectRequirements:item.subject}:{}),
        planCount:item.seats,text:'珠海校区',campus:'珠海校区',
        sourceLocator:'第1页珠海校区表 · 第'+item.line+'行（含三行表头，不计装饰线）· 2026年招生计划'
      }
    })
    const source={
      id,url,sha256:sha,years:[2026],type:'plan',retrievedAt:'2026-12-21',
      title:'北京师范大学 2026 年在'+province+'本科招生计划 · 珠海校区',
      notes:'只取珠海校区的2026年招生计划。两校区分别填报和录取。以省级招考机构公布的批次、专业和条件为准。',
      reviewNotes:notes
    }
    return {source,records}
  })
  return {records:groups.flatMap(x=>x.records),sources:groups.map(x=>x.source)}
}
