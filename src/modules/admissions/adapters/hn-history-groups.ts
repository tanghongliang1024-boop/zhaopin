import type {Fact} from '../domain/simulation.ts';
import archive from './hn-history-groups.json' with {type:'json'};

type Link=[id:string,school:string,major:string,count:number,kind:string,requirements:string,schoolCode:string,
  group:string,minimum:number,sheetRow:number,url:string,tableRow:number,applicationCode:string,caption:string,
  source:string,batch:string,catalogueCode:string,planMajorCode:string,campus:string];
const physical:Link[]=[
  ['univ-4111010032-2026-18-8','北京语言大学','国际政治',1,'普通类','思想政治(1门科目考生必须选考方可报考)',
    '1125','111',572,2056,'http://www.555edu.com/school-1418-1-140/1280824.html',16,'024','国际政治',
    'univ-4111010032-2026-18','本科批（普通）','','4A','校本部'],
  ['univ-4111010032-2026-18-19','北京语言大学','外交学',1,'普通类','思想政治(1门科目考生必须选考方可报考)',
    '1125','111',572,2056,'http://www.555edu.com/school-1418-1-140/1280824.html',17,'025','外交学',
    'univ-4111010032-2026-18','本科批（普通）','','4W','校本部'],
  ['univ-4122010191-2026-18-33','吉林建筑大学','风景园林',2,'普通类','生物,地理(2门科目考生均须选考方可报考)',
    '2221','110',447,3008,'http://www.555edu.com/school-1898-1-140/1281106.html',35,'040','风景园林',
    'univ-4122010191-2026-18','本科批（普通）','','35','吉林建筑大学净月校区']
];
type Reference={line:Fact;url:string;locator:string};
export const artsSource={id:'hn-2026-arts-history-first',title:'湖南省首投表（不组织专业考试的艺术类专业）',
  url:'https://jyt.hunan.gov.cn/jyt/sjyt/hnsjyksy/web/ksyzkzx/202607/t20260719_34029633.html'};

// Links from an auxiliary plan list are display references. Do not change
// writable group keys, candidate eligibility, choices, quotas or risk bands.
export function referenceGroups(plans:readonly Fact[],records:readonly Fact[]){
  const index=new Map<string,Fact|null>(),result=new Map<Fact,Reference>();
  const sector=(r:Fact)=>r.year===2026&&r.province==='湖南'&&['物理类','历史类'].includes(r.category);
  for(const p of plans)if(p.id&&sector(p)&&p.type==='plan'&&p.level==='major')
    index.set(p.id,index.has(p.id)?null:p);
  if(!index.size)return result;
  const lines=records.filter(r=>sector(r)&&r.type==='admission'&&r.level==='group'&&r.batch==='本科批'&&r.round==='第一次投档');
  for(const link of [...archive as Link[],...physical]){
    const [id,school,major,count,kind,requirements,schoolCode,code,minimum,sheetRow,url,row,majorCode,caption,source,batch,catalogueCode,planMajorCode,campus]=link;
    const p=index.get(id);
    if(!p||p.groupCode||p.schoolName!==school||p.majorName!==major||p.planCount!==count||
       p.admissionType!==kind||p.subjectRequirements!==requirements)continue;
    if(p.category!==(physical.includes(link)?'物理类':'历史类')||p.sourceId!==source||p.batch!==batch||
       (p.schoolCode||'')!==catalogueCode||(p.majorCode||'')!==planMajorCode||(p.campus||'')!==campus)continue;
    const matched=lines.filter(r=>r.category===p.category&&r.schoolName===school&&r.groupCode===code);
    let line=matched[0];
    if(code==='Y02'&&schoolCode==='3719'&&school==='山东师范大学'&&major==='广播电视编导'&&!matched.length){
      line={id:'hn-arts-2026-r36',sourceId:artsSource.id,sourceLocator:'2026071903.xlsx 投档线 F36',
        schoolName:school,schoolCode,groupCode:code,groupName:'第Y02组(艺术专业(不组织专业考试))',minScore:519,
        type:'admission',level:'group',province:'湖南',year:2026,category:'历史类',batch:'本科批',round:'第一次投档'};
    }else if(matched.length!==1||line?.id!=='hn-2026-undergraduate-first-r'+sheetRow||
             line.sourceId!=='hn-2026-undergraduate-first'||
             line.groupName!=='第'+code+'组'+(kind==='中外合作办学'?'(中外合作办学或国际项目)':''))continue;
    if(line.schoolCode!==schoolCode||line.minScore!==minimum)continue;
    result.set(p,{line,url,locator:'分组辅助表第 '+row+' 行 · '+schoolCode+' 第 '+code+' 组 · '+majorCode+' '+caption+
      '。组号仅供对照，不改变已存志愿。'});
  }
  return result;
}

export const lateSource='https://jyt.hunan.gov.cn/jyt/sjyt/hnsjyksy/web/ksyzkzx/202607/t20260725_34033565.html';
const filings=[
  ['山西大学','1403','105',561,551,203],
  ['东北林业大学','2305','207',550,532,312],
  ['山东理工大学','3708','105',517,509,447]
] as const;
export function extraFiling(line:Fact){
  if(line.province!=='湖南'||line.category!=='物理类'||line.year!==2026||line.level!=='group'||
     line.type!=='admission'||line.round!=='第一次投档'||line.batch!=='本科批')return;
  const hit=filings.find(([school,code,group,first])=>line.schoolName===school&&line.schoolCode===code&&
    line.groupCode===group&&line.minScore===first);
  return hit?{score:hit[4],row:hit[5]}:undefined;
}
