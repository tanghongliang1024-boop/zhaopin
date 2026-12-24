import type {AdmissionRecord, AdmissionSource} from '../../../src/modules/journey-match-v4/domain/admissions';

type Detail=AdmissionRecord & {planCount?:number; admittedCount?:number; sourceLocator?:string;
  resultKind?:string; groupPlanCount?:number; filedCount?:number};
type Section=[category:string, lines:number, seats:number, local?:boolean];
interface Control {
  province:string; year:number; type:'plan'|'admission'; path:string; sections:Section[];
  example:[name:string, count:number, code?:string|undefined, group?:string];
}
// Section sizes, seats and selected rows come from SZU's tables, not manifest totals.
// 2025 results are only the nonblank cells in the two-year comparison.
const controls:Control[]=[
  {province:'湖南',year:2026,type:'plan',path:'info/1022/6412.htm',
    sections:[['历史类',8,14],['物理类',25,44],['艺术类',4,12]],example:['人工智能（IEEE荣誉班）',1]},
  {province:'广东',year:2024,type:'plan',path:'info/1022/4110.htm',
    sections:[['历史类',23,1271],['物理类',70,3100],['艺术类',19,469],['体育类',3,114],['历史类',6,65,true],['物理类',16,195,true]],
    example:['人工智能(卓越班)',24,'241','232']},
  {province:'广东',year:2025,type:'plan',path:'info/1022/4475.htm',
    sections:[['历史类',24,1211],['物理类',77,3244],['艺术类',18,459],['体育类',3,114],['历史类',7,62,true],['物理类',18,198,true]],
    example:['人工智能',67,'244','233']},
  {province:'广东',year:2026,type:'plan',path:'images/22/gdjh.pdf',
    sections:[['历史类',32,1127],['物理类',88,3316],['艺术类',17,439],['体育类',3,107],['历史类',8,50,true],['物理类',17,210,true]],
    example:['人工智能',94,'253','234']},
  {province:'广东',year:2025,type:'admission',path:'info/1153/2985.htm',
    sections:[['历史类',22,1184],['物理类',66,3116],['历史类',6,40,true],['物理类',17,188,true]],example:['人工智能',68]},
  {province:'广东',year:2026,type:'admission',path:'info/1153/2985.htm',
    sections:[['历史类',32,1137],['物理类',88,3349],['历史类',8,50,true],['物理类',17,210,true]],
    example:['人工智能',96,undefined,'234']},
];

// Guangdong examination authority, ordinary undergraduate tables (10590, exact heading).
// PDF page, printed row including header, group, seats (= filed on these rows), score, rank.
const groupTables=[
  {year:2024,sourceId:'gd-2024-u-h',category:'历史类',post:'4458330',groups:[
    [12,44,201,141,580,6250],[12,45,202,432,576,7247],[12,46,203,20,575,7358],
    [12,47,204,266,582,5817],[12,48,205,29,574,7579],[12,49,206,61,575,7372],
    [12,50,207,125,578,6815],[12,51,208,207,588,4763],
  ]},
  {year:2024,sourceId:'gd-2024-u-p',category:'物理类',post:'4458330',groups:[
    [27,12,221,15,628,8237],[27,13,222,144,600,21989],[27,14,223,31,597,23727],
    [27,15,224,425,610,15759],[27,16,225,647,604,19452],[27,17,226,136,604,19633],
    [27,18,227,29,610,16114],[27,19,228,16,610,16162],[27,20,229,183,596,24428],
    [27,21,230,57,594,26086],[27,22,231,145,595,25235],[27,23,232,189,618,12064],
    [27,24,233,25,613,14657],[27,25,234,75,589,29998],[27,26,235,34,591,28592],
    [27,27,236,51,593,26360],[27,28,237,166,588,30502],[27,29,238,77,589,29849],
    [27,30,239,22,596,24701],[27,31,240,122,595,25110],[27,32,241,101,605,18639],
    [27,33,242,271,591,28089],
  ]},
  {year:2025,sourceId:'gd-2025-u-h',category:'历史类',post:'4746781',groups:[
    [15,25,201,138,598,5661],[15,26,202,213,598,5522],[15,27,203,409,592,7171],
    [15,28,204,15,592,7271],[15,29,205,274,594,6507],[15,30,206,166,592,7170],
  ]},
  {year:2025,sourceId:'gd-2025-u-p',category:'物理类',post:'4746781',groups:[
    [30,11,221,160,608,20755],[30,12,222,28,607,21671],[30,13,223,460,618,15345],
    [30,14,224,55,595,30258],[30,15,225,33,616,16350],[30,16,226,20,616,16448],
    [30,17,227,185,601,26135],[30,18,228,161,602,25415],[30,19,229,698,611,19333],
    [30,20,230,226,622,12952],[30,21,231,56,597,28923],[30,22,232,25,600,26711],
    [30,23,233,83,625,11801],[30,24,234,41,596,29352],[30,25,235,131,601,25768],
    [30,26,236,144,609,20302],[30,27,237,124,598,28278],[30,28,238,65,599,27400],
    [30,29,239,21,601,26161],[30,30,240,31,615,16789],[30,31,241,100,613,17973],
    [30,32,242,260,594,31703],
  ]},
] as const;
function inspectGuangdongGroups(records:readonly Detail[],urls:ReadonlyMap<string,string>,issues:string[]){
  const groups=records.filter(r=>r.schoolName==='深圳大学'&&r.province==='广东'&&r.type==='admission'&&
    (r.year===2024||r.year===2025)&&(r.year===2024||r.level==='group'));
  for(const {year,sourceId,category,post,groups:expected} of groupTables){
    const label='深圳大学 广东 '+year+' 专业组投档 '+category;
    const found=groups.filter(r=>r.year===year&&r.sourceId===sourceId);
    if(urls.get(sourceId)!=='https://eea.gd.gov.cn/ptgk/content/post_'+post+'.html'||found.length!==expected.length)
      issues.push(label+' 来源或行数不符');
    for(const [page,line,group,seats,score,rank] of expected){
      const row=found.find(r=>r.groupCode===String(group));
      if(!row||row.schoolCode!=='10590'||row.level!=='group'||row.resultKind!=='filing'||
          row.batch!=='本科普通类'||row.category!==category||row.groupPlanCount!==seats||row.filedCount!==seats||
          row.minScore!==score||row.minRank!==rank||row.majorCode!=null||row.majorName!=null||
          row.planCount!=null||row.admittedCount!=null||row.sourceLocator!=='PDF 第'+page+'页，含表头第'+line+'行')
        issues.push(label+' '+group+' 组原表不符');
    }
  }
  for(const row of groups){
    if(!groupTables.some(t=>t.sourceId===row.sourceId&&t.year===row.year))
      issues.push('深圳大学 广东 '+row.year+' 专业组投档 来源未核对');
  }
}

export function inspectSzuSources(records:readonly Detail[],sources:readonly AdmissionSource[]):string[]{
  const issues:string[]=[];
  const urls=new Map(sources.map(s=>[s.id,s.url]));
  inspectGuangdongGroups(records,urls,issues);
  for(const {province,year,type,path,sections,example} of controls){
    const label=`深圳大学 ${province} ${year} ${type}`;
    const field=type==='plan'?'planCount':'admittedCount';
    const rows=records.filter(r=>r.schoolName==='深圳大学'&&r.province===province&&r.year===year&&r.type===type&&
      !(province==='广东'&&year===2025&&type==='admission'&&r.level==='group'));
    const local=(r:Detail)=>r.admissionType==='地方专项';
    if(rows.length!==sections.reduce((n,s)=>n+s[1],0)) issues.push(label+' 分表记录数不符');
    for(const [category,lines,seats,special=false] of sections){
      const subset=rows.filter(r=>r.category===category && local(r)===special);
      if(subset.length!==lines || subset.reduce((n,r)=>n+(r[field]??0),0)!==seats)
        issues.push(`${label} ${category}${special?'地方专项':''} 应有 ${lines} 行、${seats} 人`);
    }
    if(rows.some(r=>urls.get(r.sourceId)!=='https://zs.szu.edu.cn/'+path||!r.sourceLocator))
      issues.push(label+' 原表链接或行定位不符');
    if(rows.some(r=>r.level!=='major'||!r.majorName?.trim()||!Number.isSafeInteger(r[field])||(r[field]??0)<=0||
      (type==='plan'?(r.admittedCount!=null||r.minScore!=null||r.minRank!=null):
        (r.planCount!=null||!r.minScore||!r.minRank||(year===2025&&r.groupCode!=null)))))
      issues.push(label+' 专业明细缺失或录取与计划字段混用');
    const [name,count,code,group]=example;
    if(!rows.some(r=>r.majorName===name&&r[field]===count&&r.majorCode===code&&r.groupCode===group&&r.category==='物理类'&&!local(r)))
      issues.push(label+' 核对原表 '+name);
  }
  return issues;
}
