import bnuCampus2026 from '../bnu-campus-2026.json';
import {bnuFujian,groupedFujian,szuFujian} from '../plan-sources';
import tableLabels from '../fujian-school-labels.json';
import earlyB from '../hebei-early-2026-headings.json';
import hebeiRegular from '../hebei-2026-regular-headings.json';
import hebeiCities from '../hebei-2026-city-headings.json';
import printedNames from '../published-school-names.json';

// A local code identifies a printed heading within this publication only.
// Entries pair the ministry ID with the complete admissions-track suffix.
const fujianLabels:Readonly<Record<string,Readonly<Record<string,readonly string[]>>>>=tableLabels;
const comparable=(name:string)=>name.replaceAll('（','(').replaceAll('）',')');
type DirectoryEntry={name:string;code:string;ownership?:string};
type Origin={level?:string|null;resultKind?:string|null;category?:string|null;batch?:string|null;round?:string|null;schoolCode?:string|null;province?:string;sourceId?:string|null;year?:number;type?:string};
// Keep the full label on display. Only resolve suffixes on the verified publication and year.
function publishedSuffix(suffix:string,school:DirectoryEntry,row:Origin){
  const {province,sourceId,year,type}=row;
  if(!sourceId||!year)return false;
  if(type!=='plan')return false;
  if(school.code==='4111010027'){
    if(province==='福建'&&suffix==='(其他类)')return bnuFujian.get(year)===sourceId;
    if(province==='西藏'&&suffix==='(公费)')return (year===2024||year===2025)&&sourceId==='pubprov-xizang-initial-'+year;
  }
  if(province==='西藏'&&year>=2024&&year<=2026&&sourceId==='pubprov-xizang-initial-'+year)
    return school.ownership==='民办'&&(suffix==='(民办)'||suffix==='(独立学院)');
  if(province!=='福建')return false;
  if(row.schoolCode&&sourceId.startsWith('pubfj-'+year+'-')&&/^\d{4}$/.test(row.schoolCode)){
    const heading=fujianLabels[sourceId]?.[row.schoolCode];
    if(heading&&heading[0]===school.code&&heading[1]===suffix)return true;
  }
  if(suffix==='(中外合作)')return school.code==='4144010590'&&szuFujian.get(year)===sourceId;
  return year===2026&&groupedFujian.has(sourceId)&&/^\(组[1-9]\d*\)$/.test(suffix);
}

// Each heading was checked against the original publication and the ministry
// directory for that year. Retain the old school label for display and history.
const headings:Readonly<Record<string,Readonly<Record<string,readonly (string|number)[]>>>>=printedNames;
function samePublishedSchool(raw:string,school:DirectoryEntry,row:Origin){
  if(row.type!=='plan'||!row.schoolCode||!row.sourceId||!/^\d{4}$/.test(row.schoolCode))return false;
  const entry=headings[row.sourceId]?.[row.schoolCode];
  return !!entry&&entry[0]===school.code&&entry[1]===raw&&entry[2]===row.province&&entry[3]===row.year;
}

// Only the two reviewed Hebei 2026 regular admissions workbooks.
// [ministry ID or blank, name, complete heading, subject sheets, distinct campus].
// A campus is searchable on its own or from the university, never matched to
// the parent's plan. An independent unit has no parent-school alias.
const regularHeadings:Readonly<Record<string,readonly string[]>>=hebeiRegular;
const oldCities:Readonly<Record<string,Readonly<Record<string,readonly string[]>>>>=hebeiCities;
type Purpose='lookup'|'link'|'printed';
function regularMatch(raw:string,key:string,school:DirectoryEntry|undefined,standalone:boolean,row:Origin,purpose:Purpose){
  const {sourceId,schoolCode,category,batch,round}=row;
  if(row.type!=='admission'||row.province!=='河北'||row.year!==2026||
     (sourceId!=='national-hb2026-h'&&sourceId!=='national-hb2026-p')||
     typeof schoolCode!=='string'||!/^\d{4}$/.test(schoolCode))return false;
  const entry=regularHeadings[schoolCode];
  const side=sourceId==='national-hb2026-h'?'h':'p';
  if(!entry||!entry[1]||raw!==entry[2]||!entry[3]?.includes(side))return false;
  const sameUnit=key===comparable(entry[1]);
  if(entry[0]){
    if(!school||school.code!==entry[0]||!sameUnit){
      if(!entry[4]||!standalone||key!==comparable(entry[4]))return false;
    }
  }else if(!standalone||!sameUnit)return false;
  if(purpose==='link'&&(!entry[0]||entry[4]))return false;
  const regular=batch==='本科批'&&round==='平行志愿';
  if(regular&&category===(side==='h'?'历史类':'物理类'))return true;
  // Earlier callers can present an original heading alone. Limit this to
  // previously supported labels. An explicitly unknown field never qualifies.
  if(purpose!=='lookup'||'category' in row||(!regular&&('batch' in row||'round' in row))||
     !school||entry[4])return false;
  const legacy=oldCities[sourceId]?.[schoolCode];
  if(legacy?.[0]===school.code&&legacy[1]===raw)return true;
  return school.ownership==='未标注'&&comparable(raw)===key+'[公办]'||
    school.ownership==='民办'&&(comparable(raw)===key+'[民办]'||comparable(raw)===key+'[独立学院]');
}

// A provincial heading is valid only on the reviewed sheet and in this round.
// A blank ministry code denotes a separate admissions unit, never a parent alias.
const earlyHeadings:Readonly<Record<string,Readonly<Record<string,readonly string[]>>>>=earlyB;
const earlySubjects:Readonly<Record<string,string>>={
  "national-hb2026-b-27431": "戏剧影视导演类统考",
  "national-hb2026-b-27432": "物理类",
  "national-hb2026-b-27433": "书法类统考",
  "national-hb2026-b-27434": "美术与设计类统考",
  "national-hb2026-b-27435": "戏剧影视表演类统考",
  "national-hb2026-b-27436": "音乐表演类（声乐）统考",
  "national-hb2026-b-27437": "播音与主持类统考",
  "national-hb2026-b-27438": "体育（历史科目组合）",
  "national-hb2026-b-27439": "体育（物理科目组合）",
  "national-hb2026-b-27440": "服装表演类统考",
  "national-hb2026-b-27441": "音乐表演类（器乐）统考",
  "national-hb2026-b-27442": "舞蹈类统考",
  "national-hb2026-b-27443": "历史类"
};
function earlyMatch(raw:string,key:string,school:DirectoryEntry|undefined,standalone:boolean,row:Origin,purpose:Purpose){
  if(row.type!=='admission'||row.year!==2026||row.province!=='河北'||row.batch!=='本科提前批B段'||
     row.round!=='平行志愿'||!row.sourceId||typeof row.schoolCode!=='string'||!/^\d{4}$/.test(row.schoolCode)||
     !Object.hasOwn(earlyHeadings,row.sourceId))return false;
  if((purpose==='link'||'category' in row)&&earlySubjects[row.sourceId]!==row.category)return false;
  const entry=earlyHeadings[row.sourceId]?.[row.schoolCode];
  if(!entry||entry[2]!==raw||!entry[1])return false;
  // A separate admissions unit (no directory ID) and a campus (fourth
  // column) are lookup labels only. Never join them to a parent's plans.
  const campus=entry[3];
  if(purpose==='link'&&(!entry[0]||campus))return false;
  if(campus&&comparable(campus)===key)return purpose==='lookup'&&standalone;
  if(comparable(entry[1])!==key)return false;
  return entry[0]===''?standalone:!!school&&entry[0]===school.code;
}

// 2026 章程第四条要求两校区分别填报、分别录取。只在查阅时纳入学校结果。
// 列表限校方分省表和核对过的三地考试院表头，保留原始招生单位及专项。
const campusSources:Readonly<Record<string,readonly string[]>>=bnuCampus2026;
function isBnuZhuhai(raw:string,row:Origin){
  // The 2024 Hubei PDF has separate tables for the two campuses. This is
  // strictly a lookup alias, never a common school code or a plan linkage.
  if(row.year===2024&&row.province==='湖北'&&row.level==='major'&&row.schoolCode==null&&
    raw==='北京师范大学(珠海校区)'){
    return (row.type==='plan'&&row.sourceId==='bnu-zhuhai-2024-42-plan')||
      (row.type==='admission'&&row.sourceId==='bnu-hb-2024-major');
  }
  if(row.type!=='plan'||row.year!==2026||!row.province||!row.sourceId||
    !Object.hasOwn(campusSources,row.sourceId))return false;
  const [province,...names]=campusSources[row.sourceId]!;
  if(row.province!==province||!names.includes(raw))return false;
  // 校表未列本省代号。省表须逐项匹配当年公布的校区、专项代号。
  if(row.sourceId.startsWith('pubfj-'))return row.schoolCode===(raw.endsWith('(高校专项)')?'2314':'2313');
  if(row.sourceId.startsWith('pubprov-heilongjiang-'))return row.schoolCode==='1011';
  if(row.sourceId==='pubprov-xizang-initial-2026')return row.schoolCode==='1458';
  return row.schoolCode==null;
}

// 广东两年普通类 8 张投档表。只在院校查阅入口展示已核对的招生渠道，
// 不用于专业计划匹配；校区、曾用名和多重后缀仍按原文独立查询。
const guangdongTracks=new Set(['(中外合作办学)','(协同培养)','(联合培养)','(地方专项)','(学分互认)',
  '(国际班)','(校企联合培养)','(少数民族班)','(本科预科班)']);
function guangdongTrack(suffix:string,school:DirectoryEntry,row:Origin){
  if(row.province!=='广东'||(row.year!==2024&&row.year!==2025)||row.type!=='admission'||
    row.level!=='group'||row.resultKind!=='filing'||row.schoolCode!==school.code.slice(-5)||
    !guangdongTracks.has(suffix))return false;
  const batch=row.batch==='本科普通类'?'u':row.batch==='专科普通类'?'v':null;
  const subject=row.category==='历史类'?'h':row.category==='物理类'?'p':null;
  return !!batch&&!!subject&&row.sourceId==='gd-'+row.year+'-'+batch+'-'+subject;
}

// The provincial application number isn't a national school identifier.
export function schoolNameFilter(name:string,schools:readonly DirectoryEntry[],purpose:Purpose='lookup'){
  // 原名目录按原表完整题头计数。点击后也只允许该题头，校区汇总走普通查询。
  if(purpose==='printed')return (raw:string|null|undefined,_row?:Origin)=>!!raw&&raw===name;
  const key=comparable(name);
  const candidates=schools.filter(s=>comparable(s.name)===key);
  const school=candidates.length===1&&/^\d{10}$/.test(candidates[0]!.code)?candidates[0]:undefined;
  return (raw:string|null|undefined,row?:Origin)=>{
    if(!raw)return false;
    // A user can explicitly look up an original text, even a non-catalogue
    // heading. The linkage audit always verifies provenance before equality.
    if(purpose==='lookup'&&raw===name)return true;
    if(row&&typeof row.sourceId==='string'&&row.sourceId.startsWith('national-hb2026-')){
      return row.sourceId==='national-hb2026-h'||row.sourceId==='national-hb2026-p'
        ? regularMatch(raw,key,school,candidates.length===0,row,purpose)
        : earlyMatch(raw,key,school,candidates.length===0,row,purpose);
    }
    if(purpose==='lookup'&&row&&isBnuZhuhai(raw,row)){
      if(key==='北京师范大学'&&school?.code==='4111010027')return true;
      if(key==='北京师范大学(珠海校区)'&&candidates.length===0)return true;
    }
    if(raw===name)return true;
    if(!school)return false;
    const full=comparable(raw);
    if(full===key)return true;
    return !!row&&(samePublishedSchool(raw,school,row)||
      full.startsWith(key)&&(publishedSuffix(full.slice(key.length),school,row)||
        purpose==='lookup'&&guangdongTrack(full.slice(key.length),school,row)));
  };
}
