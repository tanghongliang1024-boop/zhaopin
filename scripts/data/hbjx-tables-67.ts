import { createHash } from 'node:crypto'

// 这些表的合并行、页码、选科和附件需要按版次核对。新文件不能沿用旧坐标。
const digest='e439e1c2d2ff2439d344a394f66ee2a419bee738c7990d93fbcfbe000e312564'
type Sheet={
  key:string; code:string; school:string; year:number; province:string; title:string; sha:string; url:string; asset:string; retrievedAt:string
  moe:{level:string; row:number; sha:string; url:string}; policy:{url?:string; sha?:string; article?:string}
  pages:string[][][]; spans:[number,number][]; loc:string; note:string
}
type Detail={admissionType?:string; batch?:string; tuition?:string; duration?:string; campus?:string; universityPrintedCode?:string; subjectRequirements?:string}
type Level='本科'|'普通本科'|'职业本科'|'专科'
type Plan=Detail & {id:string; sourceId:string; province:string; year:number; type:'plan'; level:'major'; schoolName:string; majorName:string; category:string
  educationLevel:Level; planCount:number; sourceLocator:string; text:string}
function check(v:unknown,reason:string):asserts v {if(!v)throw new Error('未核实：'+reason)}
function count(v:string|undefined){
  check(v&&/^[1-9]\d*$/.test(v)&&Number.isSafeInteger(Number(v)),'人数缺失或异常')
  return Number(v)
}
function nonempty(r:string[],c:number){
  const v=r[c]
  check(v,'缺列 '+c)
  return v
}
const phy='物理类',his='历史类'
const regular=(x:string)=>x==='历史'?his:x==='物理'?phy:x
function parse(s:Sheet){
  const plans:Plan[]=[]
  const first=s.pages[0]!,sourceId='tab67-'+s.code+'-'+s.sha.slice(0,16)
  const notes=(s.key==='三41'?'仅含艺术类。':'')+'仅录校方本表所列计划。省编代号、专业组和未列批次待核，最终以生源省当年公布为准。'
  const add=(row:number,name:string,cat:string,n:string|undefined,level:Level,extra:Detail={},remark='',page=1)=>{
    check(name&&cat&&name!=='合计'&&name!=='总计','名称或类别错误')
    const loc=s.loc==='PDF'?'PDF 第 '+page+' 页':s.loc
    const id=sourceId+'-r'+(plans.length+1)
    plans.push({id,sourceId,type:'plan',level:'major',schoolName:s.school,year:s.year,province:s.province,category:cat,majorName:name,
      planCount:count(n),educationLevel:level,sourceLocator:loc+'第 '+row+' 行 · '+s.province+' · '+cat,text:remark+notes,...extra})
  }
  const sum=()=>plans.reduce((n,r)=>n+r.planCount,0)
  const column=(t:string[][],row=0)=>{
    const head=t[row]!,p=head.indexOf(s.province)
    check(p!==-1&&head.lastIndexOf(s.province)===p,'生源省份列')
    return p
  }
  switch(s.key){
    case '夏':
      first.forEach((r,i)=>{if(r[0]===s.province)add(i+1,nonempty(r,2),regular(nonempty(r,1)),r[3],'专科')})
      break
    case '二203':case '二299':{
      const [start,height]=s.spans[0]!,deg=s.key==='二203'?'职业本科':'专科'
      const batch=deg==='专科'?'专科普通批':'本科普通批'
      check(first[0]?.[1]===batch+'招生计划'&&first[start-1]?.[0]===s.province&&first[0].slice(5,7).join('|')==='首选历史类|首选物理类','层次或首选列不一致')
      for(let i=0;i<height;i++){
        const r=first[start+i-1]!.slice(i===0?2:0)
        for(const [c,cat]of [[3,his],[4,phy]] as const)if(r[c]){
          add(start+i,nonempty(r,1),cat,r[c],deg,{batch,tuition:nonempty(r,2)},nonempty(r,0)+'，学费按年。'+(r[5]?r[5]+'。':''))
        }
      }
      check(sum()===count(first[start-1]![1]),'江西本专科小计')
      break
    }
    case '二5':{
      check(first[1]?.[4]==='省内计划数(物理科目/历史科目)'&&s.province==='河北','省内顺序')
      for(let i=3;i<46;i++){
        const t=first[i]!,n=nonempty(t,1),field=nonempty(t,4)
        check(count(t[0])===i-2,'序号缺失')
        const emit=(num:string|undefined,cat:string)=>add(i+1,n,cat,num,'本科',{tuition:nonempty(t,6),...(n.includes('优师专项')?{admissionType:'优师专项'}:{})},
          '师范：'+nonempty(t,2)+'。省内原栏：'+field+'。')
        const d=field.match(/^(\d+)\/(\d+)$/),m=field.match(/^(\d+)声乐(\d+)器乐$/),cat=field.match(/^(\d+)（(物理|历史|不分文理|艺术不分文理)）$/)
        if(d){emit(d[1],phy);emit(d[2],his)}
        else if(m&&n==='音乐学'){emit(m[1],'艺术不分文理（声乐）');emit(m[2],'艺术不分文理（器乐）')}
        else {check(cat,'省内分科未识别');emit(cat[1],regular(cat[2]!))}
      }
      check(sum()===count(first[46]![4])&&sum()+count(first[46]![5])===count(first[46]![3]),'省内外汇总')
      break
    }
    case '二315':{
      const c=column(first,2)
      first.forEach((r,i)=>{
        if(i<4||!r[c])return
        const span=s.spans.find(([a,b])=>a<=i+1&&i+1<=b)
        check(span,'需查合并选科行')
        const subject=nonempty(first[span[0]-1]!,2)
        const req=subject.split('（吉林')[0]!
        const cat=req==='历史必选'?his:req==='物理化学'?phy:req
        add(i+1,nonempty(r,1),cat,r[c],'普通本科',{subjectRequirements:req},'原表选科：'+subject+'。')
      })
      check(sum()===count(first[3]![c]),'江西总额')
      break
    }
    case '二23':
      first.forEach((r,i)=>{
        if(i<10||r[2]!==s.province)return
        check(r[1]===String(s.year),'学年')
        add(i+1,nonempty(r,4),nonempty(r,5),r[7],'普通本科',{admissionType:nonempty(r,3),batch:nonempty(r,6)})
      })
      check(sum()===count(first[7]![5])&&sum()===count(first[14]![7]),'工作表江西小计')
      break
    case '三6':{
      const c=column(first)
      first.forEach((r,i)=>{if(i&&r[c])add(i+1,nonempty(r,0),nonempty(r,1),r[c],'本科',{},'原表科类未细分为首选科目。')})
      break
    }
    case '三41':{
      const i=first.findIndex(r=>r[1]===s.province)
      check(i>1&&s.note.includes('艺术类本科'),'艺术简章及省份')
      first[i]!.forEach((x,col)=>{
        if(col<2||x==='——'||!x)return
        add(i+1,nonempty(first[1]!,col),'艺术类',x,'本科')
      })
      break
    }
    case '三3':case '三47':{
      const c=column(first),level=s.key==='三3'?'专科':'本科'
      let name=''
      first.forEach((r,i)=>{
        if(i<2)return
        if(r[0])name=r[0]
        if(!r[c])return
        const height=s.spans.find(t=>t[0]===i+1)?.[1]
        check(height,'未确认的艺术合并行')
        const common=height===2
        if(common)check(r[1]==='艺术文/历史'&&first[i+1]?.[1]==='艺术理/物理'&&!first[i+1]?.[c],'合并范围')
        const category=common?'艺术文/历史、艺术理/物理合列':regular(nonempty(r,1))
        add(i+1,name,category,r[c],level,{},(common?'原表艺术两类合并公布，不拆分人数。':'')+(s.note?'不限语种'+s.note:''))
      })
      check(sum()===count(first[1]![c]),'辽宁省附表不可计入河北')
      break
    }
    case '三33':case '二200':{
      const c=column(first,1)
      let cat='未列科类'
      first.forEach((r,i)=>{
        if(i<3)return
        if(s.key==='二200'&&r[0])cat=r[0]
        if(!r[c])return
        const label=nonempty(r,s.key==='二200'?1:0)
        const name=label.replace('（该专业有色觉要求）','')
        add(i+1,name,cat,r[c],'本科',{},label===name?'':label+'。')
      })
      check(sum()===count(first[2]![c]),'分省列合计')
      break
    }
    case '二251':case '二328':
      s.pages.forEach((t,j)=>{
        const c=column(t)
        t.forEach((r,i)=>{
          if(!i||!r[c])return
          const cat=nonempty(r,1)
          add(i+1,nonempty(r,0),cat==='文/史'?his:cat==='理/物'?phy:cat==='艺术'?'艺术类':cat,r[c],'普通本科',
            s.year===2025?{duration:nonempty(r,2)+'年',tuition:nonempty(r,3)}:{},'原文考试类别：'+cat+'。',j+1)
        })
      })
      break
    case '二387':{
      const c=column(first)
      let section=''
      s.pages.forEach((table,j)=>table.forEach((r,i)=>{
        const raw=nonempty(r,0)
        if(raw.endsWith('合计'))section=raw.slice(0,-2)
        if((!j&&i<2)||!r[c]||raw.endsWith('合计'))return
        check(section===phy||section===his,'原表分区不明')
        const fields=raw.match(/^\((\d{6})\)(.+)$/)
        check(fields,'本校原文专业代码')
        add(i+1,fields[2]!,section,r[c],'本科',{universityPrintedCode:fields[1]!,campus:'固安校区'},'校表所印代码不作为报考代号。',j+1)
      }))
      check(sum()===count(first[1]![c])&&plans.filter(t=>t.category===his).reduce((n,t)=>n+t.planCount,0)===count(first[4]![c]),'跨页合计')
      break
    }
    default:throw new Error('未核实的表')
  }
  check(plans.length,'空表')
  const source={id:sourceId,type:'plan' as const,province:s.province,year:s.year,years:[s.year],title:s.school+' '+s.province+' · '+s.title,
    url:s.url,...(s.asset?{assetUrl:s.asset}:{}),sha256:s.sha,retrievedAt:s.retrievedAt,notes,schoolIdentity:s.moe,
    ...(s.policy.url?{levelProof:{url:s.policy.url,sha256:s.policy.sha,article:s.policy.article}}:{})}
  return {plans,source}
}
export function readCrossTables(input:unknown){
  check(Array.isArray(input)&&createHash('sha256').update(JSON.stringify(input)+'\n').digest('hex')===digest,'校表、附注或来源已变化')
  const parsed=(input as Sheet[]).map(parse)
  const sources=parsed.map(t=>t.source),records=parsed.flatMap(t=>t.plans)
  check(new Set(records.map(t=>t.id)).size===records.length&&new Set(sources.map(t=>t.id)).size===sources.length,'记录或来源重复')
  return {sources,records}
}
