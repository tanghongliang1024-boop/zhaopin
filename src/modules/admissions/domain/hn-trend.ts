import type {Fact} from './simulation.ts';

// 与 docs/testing/hn424.md 逐行对照，长理 2024 按章程第十四条修订，见 score-metrics-430.md。历史快照只保存原始量。
// 以当年的唯一首投、校方计划和一分段复核后，才在当前版本启用。
type Filing = [group:string, seats:number, score:number, rank:number];
type Series = {
  school:string; code:string; type:string; subjects:string;
  majors:[string,number][];
  years:[Filing,Filing,Filing];
  caution:string;
};
function cooperation(major:string, years:Series['years']):Series {
  return {school:'长沙理工大学',code:'4308',type:'中外合作办学',
    subjects:'物理,化学(2门科目考生均须选考方可报考)',
    majors:[[major+'(中外合作办学)',years[0][1]]],years,
    caution:'三年均为物化必选的同一中外合作专业。请另核学费、外语及办学条件。'};
}
const verified:Series[]=[
  cooperation('电气工程及其自动化',[['208',91,590,24065],['207',94,582,24579],['211',94,575,25798]]),
  cooperation('机械设计制造及其自动化',[['209',90,557,46273],['208',100,549,45644],['210',100,543,46758]]),
  cooperation('土木工程',[['210',79,485,122368],['209',87,493,98756],['212',87,510,77495]]),
  {school:'宁夏大学',code:'6402',type:'普通类',subjects:'不提科目要求',majors:[['建筑学',3]],
    years:[['106',3,548,53708],['106',3,549,45644],['109',3,538,50562]],
    caution:'建筑学按同专业对照。校区表述有变化，入学地点请另核。'},
  {school:'中南大学',code:'4302',type:'国家专项计划',subjects:'物理+化学+生物',
    majors:[['精神医学',2],['麻醉学',3],['预防医学',6],['法医学',2],['临床药学',2]],
    years:[['319',15,610,14355],['323',17,605,13804],['313',6,605,12426]],
    caution:'专项只作参考，不分档。2024 年仅含精神医学、法医学和临床药学，2025 年起增加麻醉学和预防医学。往年省组与专业据公开辅助表比对，校方计划未同时列明组号。'}
];

export function hunanTrends(scoped:Fact[], points:Fact[], myRank:number|null, score:number|null){
  const matches=new Map<Fact,Trend>();
  let special:Trend|null=null;
  if(!scoped.length||!points.length||scoped[0]?.year!==2026||scoped[0].province!=='湖南'||scoped[0].category!=='物理类')
    return {matches,special};
  for(const series of verified){
    const [group,seats,minimum,rank]=series.years[0];
    const local=scoped.filter(x=>x.schoolName===series.school&&x.groupCode===group);
    const plans=local.filter(x=>x.type==='plan'&&x.level==='major');
    const lines=local.filter(x=>x.type==='admission'&&x.level==='group'&&x.batch==='本科批'&&x.round==='第一次投档');
    const only=lines[0];
    const isSpecial=series.type==='国家专项计划';
    const suffix=isSpecial?'(国家专项)':series.type==='普通类'?'':'(中外合作办学或国际项目)';
    if(!only||lines.length!==1||only.schoolCode!==series.code||only.groupName!=='第'+group+'组'+suffix||only.minScore!==minimum)continue;
    if(plans.length!==series.majors.length||!series.majors.every(([name,count])=>plans.some(p=>
      p.majorName===name&&p.planCount===count&&p.subjectRequirements===series.subjects&&
      p.batch===(isSpecial?'本科批':'本科批（普通）')&&p.admissionType===series.type)))continue;
    const current=points.filter(p=>p.score===minimum);
    // A published in-band minimum may be more precise than the last
    // candidate on that score. Never replace it with the preset series.
    if(current.length!==1||current[0]?.cumulative!==rank||
       (only.minRank!==undefined&&only.minRank!==rank))continue;
    const rows:YearRow[]=[];
    for(const [i,[code,n,value,last]] of series.years.entries()){
      const band=points.filter(p=>last<=p.cumulative!&&last>p.cumulative!-p.count!);
      const equivalent=band[0]?.score;
      if(band.length!==1||equivalent===undefined||points.filter(p=>p.score===equivalent).length!==1)break;
      rows.push({year:2026-i,group:code,seats:n,score:value,rank:last,equivalent,
        rankDelta:myRank===null?null:last-myRank,scoreDelta:score===null?null:equivalent-score});
    }
    if(rows.length!==3)continue;
    const change=seats-series.years[1][1];
    const ordered=rows.map(r=>r.equivalent).sort((a,b)=>a-b);
    const reference=isSpecial?null:Math.max(minimum,ordered[change<0?2:1]!);
    const trend={rows,reference,change,caution:series.caution,line:only};
    if(isSpecial)special=trend;
    else matches.set(only,trend);
  }
  return {matches,special};
}

type YearRow={year:number;group:string;seats:number;score:number;rank:number;equivalent:number;
  rankDelta:number|null;scoreDelta:number|null};
export type Trend={rows:YearRow[];reference:number|null;change:number;caution:string;line:Fact};
