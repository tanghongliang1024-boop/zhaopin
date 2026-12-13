import {bnuFujian,groupedFujian,szuFujian} from '../plan-sources';
import tableLabels from '../fujian-school-labels.json';
import printedNames from '../published-school-names.json';

// A local code identifies a printed heading within this publication only.
// Entries pair the ministry ID with the complete admissions-track suffix.
const fujianLabels:Readonly<Record<string,Readonly<Record<string,readonly string[]>>>>=tableLabels;
const comparable=(name:string)=>name.replaceAll('（','(').replaceAll('）',')');
type DirectoryEntry={name:string;code:string;ownership?:string};
type Origin={schoolCode?:string|null;province?:string;sourceId?:string|null;year?:number;type?:string};
// Keep the full label on display. Only resolve suffixes on the verified publication and year.
function publishedSuffix(suffix:string,school:DirectoryEntry,row:Origin){
  const {province,sourceId,year,type}=row;
  if(!sourceId||!year)return false;
  if(province==='河北'&&year===2026&&type==='admission'&&/^national-hb2026-[hp]$/.test(sourceId)){
    if(suffix==='[公办]')return school.ownership==='未标注';
    return school.ownership==='民办'&&(suffix==='[民办]'||suffix==='[独立学院]');
  }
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

// The provincial application number isn't a national school identifier.
export function schoolNameFilter(name:string,schools:readonly DirectoryEntry[]){
  const key=comparable(name);
  const candidates=schools.filter(s=>comparable(s.name)===key);
  const school=candidates.length===1&&/^\d{10}$/.test(candidates[0]!.code)?candidates[0]:undefined;
  return (raw:string|null|undefined,row?:Origin)=>{
    if(raw===name)return true;
    if(!school||!raw)return false;
    const full=comparable(raw);
    return full===key||!!row&&(samePublishedSchool(raw,school,row)||
      full.startsWith(key)&&publishedSuffix(full.slice(key.length),school,row));
  };
}
