import {createHash} from 'node:crypto'
import {readCrossTables} from './hbjx-tables-67.ts'

const hash='32235e340f70d885f934d95407f14faaeed78e89677bbd890762cebf823946bb'
type CountyPage={key:string;school:string;province:string;year:number;code:string;url:string;asset:string;sha:string;retrievedAt:string;loc:string;grid:string[][]}
type Supplement={counties:CountyPage[];fees:[string,string][];policies:{key:string;url:string;sha:string}[]}
type Published=ReturnType<typeof readCrossTables>
type Term=Published['records'][number]
type Source=Published['sources'][number]&{reviewNotes?:Record<string,{planUrl:string;text:string}>}
function requireFact(f:unknown,key:string):asserts f{if(!f)throw Error('未核实：'+key)}
function num(x:string|undefined){
  requireFact(x!=null&&/^(0|[1-9]\d*)$/.test(x),'计划人数')
  return Number(x)
}
const policy=(t:Term,fees:Map<string,string>)=>{
  const name=t.majorName
  switch(t.schoolName){
    case '上海电力大学':
      requireFact(t.category==='理'&&!name.includes('合作'),'理工类原表')
      t.campus='临港校区'
      return '2026年秋季章程第二、九、十二项。新生在临港校区就读，普通专业按理工类每年7000元、文科类每年6500元收费，本专业收费类别待核。入学后外语教学使用英语，非英语语种考生慎报。'
    case '江苏师范大学科文学院':{
      let risk=''
      if(t.year===2026){
        if(name==='经济统计学'||name==='数字经济')risk='第十一条另有限制，若不能准确辨识导线、按键、信号灯、几何图形所用红、黄、绿、蓝、紫中任一颜色，不予录取。'
        if(name==='计算机科学与技术')risk='第十一条另有限制，若无法在显示器上准确辨识红、黄、绿、蓝、紫中任一颜色的数码或字母，不予录取。'
      }
      return t.year+'年章程第十二条，入学后外语课程使用英语，非英语语种考生慎报。'+risk
    }
    case '长春建筑学院':{
      const fee=fees.get(name)
      requireFact(fee,'具体专业学费')
      t.tuition=fee
      return '2025年章程第五条，该专业学费每年'+fee+'元。'+(['视觉传达设计','环境设计'].includes(name)?'第十一条明确，色觉异常Ⅱ度（色盲）考生不录取到该专业。':'')
    }
    case '西南大学':{
      const funded=name.includes('本研衔接公费师范')
      if(funded)t.admissionType='本研衔接公费师范'
      t.tuition=funded?'免学费':'11000'
      const special=name==='舞蹈学'||name.startsWith('音乐学')
      const rule=special?(name==='舞蹈学'?'仅限中国舞、现代舞。须通过本省舞蹈类统考本科合格线，':'须通过本省音乐类相应统考本科合格线，')+'文化投档成绩须达当地艺术类本科批次线。':'须通过本省美术与设计类统考本科合格线，文化投档成绩不低于省特控线的80%（本科批次未合并时以普通一本线为基数）。'
      return '2026年艺术类简章第二、四条。'+rule+(funded?'规定修读年限内免学费及住宿费，并补助生活费。':'每年学费11000元。')
    }
    case '南宁职业技术大学':return '2025年招生章程规定学费预缴，依实际修读情况结算。'
    default:return ''
  }
}
function districtTerms(page:CountyPage,totals:Term[],parent:Source){
  const records:Term[]=[]
  const middle=page.key==='县1',first=middle?4:3
  const head=page.grid[first-1]!,tail=page.grid.at(-1)!
  const id='tab67-'+page.code+'-'+page.sha.slice(0,16)
  const text='校方按定向就业区县列计划，省投档附件表头另列“非定向”。口径待核，未按顺序配报名代号。'
  const source:Source={id,year:page.year,years:[page.year],province:page.province,type:'plan',title:page.school+'2026年优师计划（'+(middle?'中学':'小学')+'教师）',
    url:page.url,assetUrl:page.asset,sha256:page.sha,retrievedAt:page.retrievedAt,schoolIdentity:parent.schoolIdentity,notes:text,reviewNotes:{}}
  requireFact(page.asset===parent.url&&page.sha!==parent.sha256&&page.school==='河北民族师范学院','优师分页')
  for(let i=first;i<page.grid.length-1;i++){
    const r=page.grid[i]!,county=r[middle?5:4],batch=r[0],fee=r.at(-1),duration=r.at(-2)
    requireFact(batch==='本科提前批B段'&&county&&fee==='免费'&&duration,'批次、学制与费用')
    const values=middle?r.slice(1,4):r[3]!.split('/')
    requireFact(values.length===(middle?3:2)&&values.reduce((n,x)=>n+num(x),0)===num(r[middle?4:2]),'分县小计')
    values.forEach((v,j)=>{
      const n=num(v)
      if(!n)return
      const name=middle?head[j]!:r[1]!,category=middle||!j?'物理类':'历史类'
      const matches=totals.filter(t=>t.majorName.split(/[（(]/u)[0]===name&&t.category===category)
      requireFact(matches.length===1&&matches[0]?.schoolName===page.school,'跨层次或重复汇总')
      const original=matches[0],key=id+'-r'+(i+1)+'-c'+(j+1)
      const loc=page.loc+'第 '+(i+1)+' 行 · '+name+' · '+county+' · '+category
      records.push({...original,id:key,sourceId:id,planCount:n,sourceLocator:loc,batch,tuition:fee,duration,
        text:'师范：是。定向就业区县：'+county+'。'+text})
      source.reviewNotes![key]={text:'定向就业区县：'+county+'。'+text,planUrl:parent.url}
    })
  }
  requireFact(records.reduce((n,t)=>n+t.planCount,0)===num(tail[middle?4:2]),'优师计划尾行')
  return {source,records}
}
export function applyAnnualPages(raw:unknown,extra:unknown){
  requireFact(extra&&createHash('sha256').update(JSON.stringify(extra)+'\n').digest('hex')===hash,'分县、收费或章程换版')
  const p=extra as Supplement,base=readCrossTables(raw),sources:Source[]=base.sources
  const controls=base.records.filter(t=>t.schoolName==='河北民族师范学院'&&t.admissionType==='优师专项')
  const records=base.records.filter(t=>!controls.includes(t))
  const fees=new Map(p.fees),lookup=new Map(sources.map(s=>[s.id,s] as const))
  for(const t of records){
    const source=lookup.get(t.sourceId)!
    const message=policy(t,fees)
    if(!message)continue
    const url=source.levelProof?.url||source.url
    const evidence=p.policies.find(z=>z.url===url)
    requireFact(evidence&&(!source.levelProof||evidence.sha===source.levelProof.sha256),'适用年度章程')
    source.reviewNotes??={}
    source.reviewNotes[t.id]={text:message,planUrl:url}
  }
  requireFact(controls.length===5,'五项优师汇总')
  const parent=lookup.get(controls[0]!.sourceId)!
  const slices=p.counties.map(z=>districtTerms(z,controls,parent))
  const items=slices.flatMap(s=>s.records)
  for(const reference of controls){
    const total=items.filter(t=>t.majorName===reference.majorName&&t.category===reference.category).reduce((n,t)=>n+t.planCount,0)
    requireFact(total===reference.planCount,'优师全省分专业、科目对账')
  }
  records.push(...items);sources.push(...slices.map(s=>s.source))
  requireFact(new Set(records.map(t=>t.id)).size===records.length&&new Set(sources.map(s=>s.id)).size===sources.length,'唯一性')
  return {records,sources}
}
