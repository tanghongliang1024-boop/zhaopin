import {createHash} from 'node:crypto'

// 仅处理经核对的校表。原件版本、合并表头或取证材料变化须另行确认。
const reviewed='dc61d695bebb86dcb10b9fa13dd309b0c877faccb5e24245f49671bcaf460aaa'
type Sheet={
  key:string;code:string;school:string;year:number;province:string;title:string;url:string;asset:string;sha:string;retrievedAt:string
  moe:{level:string;row:number;url:string;sha:string}
  policy:{title?:string;url?:string;sha?:string}
  extra:{members?:string[];spans?:number[];tuition?:string;rowspan?:number}
  pages:string[][][]
}
type Line={
  id:string;sourceId:string;type:'plan';level:'major';year:number;province:string;schoolName:string;majorName:string
  planCount:number;category:string;educationLevel:'普通本科'|'职业本科'|'专科'|'本科';sourceLocator:string;text:string
  duration?:string;tuition?:string;subjectRequirements?:string;universityPrintedCode?:string;universityMajorCode?:string
  admissionType?:string
}
type Fields=Pick<Line,'educationLevel'> & Partial<Pick<Line,'duration'|'tuition'|'subjectRequirements'|'universityPrintedCode'|'universityMajorCode'|'admissionType'>>
type Review={text:string;planUrl:string}
type Conflict={school:string;year:number;province:string;bodyProvince:string;source:string;sha256:string;rows:number}
const pending='批次、专业组和报考代号待核，以生源省公布的当年招生计划为准。'
function check(ok:unknown,why:string):asserts ok {
  if(!ok)throw new Error('原表需重新核对，'+why)
}
function field(values:string[],n:number){
  const v=values[n]
  check(v,'缺少第'+(n+1)+'列')
  return v
}
function positive(s:string){
  check(/^[1-9]\d*$/.test(s)&&Number.isSafeInteger(Number(s)),'名额不是正整数')
  return Number(s)
}
function codeName(raw:string){
  const parts=/^\((\d{6}H?)\)(.+)$/u.exec(raw)
  check(parts&&parts[1]&&parts[2],'学校印刷代码或专业名缺失')
  return {code:parts[1],name:parts[2]}
}
function content(raw:string){
  const value=raw.replace(/^\([A-Z0-9]+\)/u,'')
  check(value&&value!==raw,'学校类别前缀缺失')
  return value
}

function parseSheet(s:Sheet){
  const records:Line[]=[],reviewNotes:Record<string,Review>={}
  const sourceId='annual-'+s.year+'-'+s.code+'-'+s.sha.slice(0,16)
  const regular={educationLevel:'普通本科'} as const
  const add=(page:number,number:number,name:string,category:string,count:string,fields:Fields,remark='',notice='')=>{
    check(category&&name&&!/^(合计|总计|小计)$/u.test(name),'合计或缺少名称')
    const id=sourceId+'-r'+(records.length+1)
    const medium=s.key.startsWith('h')?'网页表':'PDF第'+page+'页'
    const sourceLocator=medium+'第'+number+'行，'+s.province+'，'+category
    records.push({id,sourceId,type:'plan',level:'major',year:s.year,province:s.province,schoolName:s.school,majorName:name,
      planCount:positive(count),category,sourceLocator,text:remark+pending,...fields})
    if(notice)reviewNotes[id]={text:notice,planUrl:s.policy.url||s.url}
  }
  const pages=s.pages
  const first=pages[0]!
  const sum=()=>records.reduce((n,r)=>n+r.planCount,0)
  switch(s.key){
    case 'p35':
      check(first[0]?.join('|')==='省份|层次|专业名称|学制|学费|科类|选考科目|计划数|专业备注','协和列序')
      pages.forEach((table,j)=>table.forEach((r,i)=>{
        if(r[0]!==s.province)return
        check(r[1]==='本科'&&s.policy.sha,'本科章程')
        add(j+1,i+1,field(r,2),field(r,5),field(r,7),{...regular,duration:field(r,3),tuition:field(r,4),subjectRequirements:field(r,6)},
          r[8]?r[8]+'。':'','层次依据为山东协和学院当年普通高等教育招生章程。')
      }))
      break
    case 'p130': {
      const col=first[0]!.indexOf(s.province)
      check(col===18&&first[0]?.[2]==='本科学制'&&s.policy.sha,'天医江西列')
      first.forEach((r,i)=>{
        if(i<2||!r[col])return
        const grouped=r[0]==='药学类'
        const msg=grouped?'章程列明含'+s.extra.members!.join('、')+'，人数为大类合计，不分配给成员专业。':''
        add(1,i+1,field(r,0),field(r,1),r[col],{...regular,duration:field(r,2)+'年'},msg+'科类按原表合并列示，江西具体选科待核。',
          grouped?msg:'天津医科大学 2025 年普通本科招生章程可核办学层次。')
      })
      check(sum()===positive(field(first[1]!,col)),'天医计划合计')
      break
    }
    case 'p179':
    case 'h177': {
      const compact=s.key==='h177'
      const col=first[0]!.indexOf(s.province)
      check(col===(compact?4:13),'校表江西列')
      first.forEach((r,i)=>{
        if(i<(compact?1:2)||!r[col])return
        if(!compact)check(r[0]==='(1)本科','混入其他层次')
        const major=codeName(field(r,compact?3:4))
        const desc=compact?content(field(r,2)):content(field(r,3))
        add(1,i+1,major.name,content(field(r,compact?0:1)),r[col],
          {...regular,universityPrintedCode:major.code,admissionType:content(field(r,compact?1:2))},
          desc+'。校表专业代码仅供核对，按原印刷内容保留。')
      })
      if(!compact)check(sum()===positive(field(first[1]!,col)),'张家界江西人数')
      break
    }
    case 'p245': {
      const col=first[2]!.indexOf(s.province)
      check(col===17&&s.moe.level==='专科'&&s.extra.tuition,'黑交层次或表头')
      const cats=field(first[4]!,2).split('╱')
      check(cats.join('、')==='物理（理）、历史（文）','科类顺序')
      first.forEach((r,i)=>{
        if(i<5||!r[col])return
        const pair=r[col].split('╱')
        check(field(r,2)===cats.join('╱')&&pair.length===2,'两科类分列')
        cats.forEach((cat,k)=>add(1,i+1,field(r,0),cat,field(pair,k),
          {educationLevel:'专科',duration:field(r,1),tuition:s.extra.tuition!},
          '校表说明，铁道运输类专业不招收色盲、色弱考生，其他就业提示见原表。'))
      })
      const parts=cats.map(c=>records.filter(r=>r.category===c).reduce((a,r)=>a+r.planCount,0))
      check(parts.join('╱')===first[4]![col]&&sum()===positive(field(first[3]!,col)),'江西分科与合计')
      break
    }
    case 'q109': {
      const col=first[1]!.indexOf(s.province)
      check(col===4&&first[1]![0]==='专业代号','西航列序')
      first.forEach((r,i)=>{
        if(i<3||!r[col])return
        add(1,i+1,field(r,1),field(r,2),r[col],{educationLevel:'本科',universityMajorCode:field(r,0)},'专业代号按校表原文保留，仅供核对。')
      })
      check(sum()===positive(field(first[2]!,col)),'西航河北总计')
      break
    }
    case 'q126':
      pages.forEach((table,j)=>{
        const col=table[1]!.indexOf(s.province)
        check(col===17&&table[0]![7]==='普通本科','安顺跨页普通本科列')
        table.forEach((r,i)=>{
          if(i<(j?2:3)||!r[col]||r[col]==='0')return
          add(j+1,i+1,field(r,0),field(r,2),r[col],{...regular,duration:field(r,1)+'年',tuition:field(r,4)},
            '学位授予门类为'+field(r,3)+'，实际收费按主管部门核准标准执行。')
        })
      })
      check(sum()===positive(field(first[2]!,17)),'安顺江西总计')
      break
    case 'q147':
      pages.forEach((table,j)=>{
        const col=table[0]!.indexOf(s.province)
        check(col===3&&table[1]!.slice(col,col+2).join('/')==='历史/物理','仰恩河北表头')
        table.forEach((r,i)=>{
          if(i<2||r[0]==='合计')return
          for(const c of [col,col+1])if(r[c])add(j+1,i+1,field(r,0),field(table[1]!,c),r[c],regular)
        })
      })
      check(records.map(r=>r.planCount).join('/')===pages[1]!.at(-1)!.slice(3,5).join('/'),'仰恩跨页汇总')
      break
    case 'h99': {
      let category=''
      check(first[0]!.indexOf(s.province)===7&&first[1]!.length===18,'福建师范大学协和学院两列合并的合计行')
      first.forEach((r,i)=>{
        if(i<2)return
        if(r.length===1){category=field(r,0);return}
        if(r[0]==='院系'){check(r[7]===s.province,'重复表头');return}
        if(!r[7])return
        const caution=r[1]==='休闲体育'?'原表将休闲体育置于艺术（不分文理）栏目，实际招生科类待核。':''
        add(1,i+1,field(r,1),category,r[7],regular,field(r,0)+'。'+caution,caution)
      })
      check(sum()===positive(field(first[1]!,5)),'福建协和江西合计')
      break
    }
    case 'h268': {
      const heading=first[1]!.indexOf(s.province)
      check(heading>0&&s.extra.spans?.[heading]===2&&s.moe.level==='专科','安徽跨列表头')
      const start=s.extra.spans.slice(0,heading).reduce((sum,x)=>sum+x,0)
      check(start===12&&first[2]!.slice(start-1,start+1).join('/')==='历史/物理','安徽国防历史物理')
      first.forEach((r,i)=>{
        if(i<3)return
        for(const c of [start,start+1])if(r[c])add(1,i+1,field(r,0),field(first[2]!,c-1),r[c],{educationLevel:'专科'},
          '校方普高招生表。','同校信息公开网另刊本表，计划人数只计算一次。')
      })
      break
    }
    case 'h670c': {
      check(s.title==='2025年外省专科普通高考招生计划表'&&first[0]!.slice(-2).join('/')==='历史学科类计划数/物理学科类计划数','外省专科表头')
      const start=first.findIndex(r=>r.length===6&&r[0]?.startsWith(s.province))
      const span=s.extra.rowspan
      check(start>1&&span===4&&first[start+span]?.length===6,'江西跨行范围')
      const total=positive(field(first[start]!,0).slice(s.province.length))
      for(let i=0;i<span;i++){
        const r=first[start+i]!
        check(r.length===(i?5:6),'专科行宽')
        const [seq,name,quota,history,physics]=r.slice(-5)
        check(seq===String(i+1)&&name&&quota&&history&&physics,'专科行号及学科')
        const amount=(x:string)=>x==='-'?0:positive(x)
        check(amount(history)+amount(physics)===positive(quota),'两科类与专业合计不符')
        for(const [category,value]of [['历史学科类',history],['物理学科类',physics]] as const){
          if(value==='-')continue
          add(1,start+i+1,name,category,value,{educationLevel:'专科'},'外省专科普通高考计划按学科列示，未重复计算专业合计。')
        }
      }
      check(sum()===total,'专科江西合计')
      break
    }
    case 'h670': {
      check(first[0]![4]==='物理学科类计划数'&&s.policy.sha,'辽宁理工本科计划列')
      let region='',total='',seq=0
      first.forEach((r,i)=>{
        if(i<2)return
        if(r.length===5){
          region=field(r,0)
          if(region.startsWith(s.province))total=region.slice(s.province.length)
        }
        if(!region.startsWith(s.province))return
        const [index,name,n,qty]=r.slice(-4)
        check(index===String(++seq)&&name&&n&&n===qty,'省份跨行或校方科类合计')
        add(1,i+1,name,'物理学科类',n,{educationLevel:'职业本科'},'校方普通高考省外本科计划。','校方 2025 年招生章程列明本科专业和职业本科证书。')
      })
      check(sum()===positive(total),'辽宁理工江西小计')
      break
    }
    default:throw new Error('原表未经审核')
  }
  check(records.length>0,'本次校表不得为空')
  const source={id:sourceId,type:'plan' as const,province:s.province,year:s.year,years:[s.year],
    title:s.school+' '+s.year+'年'+s.province+(s.key==='h670c'?'专科':s.key==='h670'?'本科':'')+'招生计划（校方原表）',url:s.url,...(s.asset?{assetUrl:s.asset}:{}),
    sha256:s.sha,retrievedAt:s.retrievedAt,notes:pending,schoolIdentity:s.moe,
    ...(s.policy.url?{levelProof:{url:s.policy.url,sha256:s.policy.sha,article:s.policy.title}}:{}),
    ...(Object.keys(reviewNotes).length?{reviewNotes}:{})}
  return {source,records}
}
export function readPublishedTables(input:unknown){
  check(Array.isArray(input)&&createHash('sha256').update(JSON.stringify(input)+'\n').digest('hex')===reviewed,'校验摘要与已审版本不符')
  const documents=input as Sheet[]
  const conflicts:Conflict[]=[],sources:ReturnType<typeof parseSheet>['source'][]=[]
  const records:Line[]=[]
  for(const s of documents){
    if(s.key==='h1'){
      const rows=s.pages[0]!.slice(1)
      check(s.title.includes('在冀')&&rows.length===8&&rows.every(r=>r[0]==='河南'),'需重新核实正文生源地')
      conflicts.push({school:s.school,province:s.province,year:s.year,bodyProvince:'河南',source:s.url,sha256:s.sha,rows:rows.length})
      continue
    }
    const parsed=parseSheet(s)
    records.push(...parsed.records)
    sources.push(parsed.source)
  }
  check(records.length===new Set(records.map(q=>q.id)).size,'重复记录')
  return {sources,records,conflicts}
}
