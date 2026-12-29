import type {Fact} from './simulation.ts';

const ordinary=new Map<string,string>([
  ["invschool-b3fc147211573bb6-9", "历史类|市场营销"],
  ["invschool-b3fc147211573bb6-10", "历史类|国际经济与贸易"],
  ["invschool-b3fc147211573bb6-12", "历史类|网络与新媒体"],
  ["invschool-b3fc147211573bb6-13", "历史类|旅游管理"],
  ["invschool-b3fc147211573bb6-14", "历史类|会计学"],
  ["invschool-9c71155ee63b787f-23", "物理类|网络与新媒体"],
  ["invschool-9c71155ee63b787f-25", "物理类|国际经济与贸易"],
  ["invschool-9c71155ee63b787f-26", "物理类|市场营销"],
  ["invschool-9c71155ee63b787f-27", "物理类|会计学"],
  ["invschool-9c71155ee63b787f-28", "物理类|旅游管理"],
]);
export function hnfnuOrdinary(p:Fact){
  return p.year===2026&&p.province==='湖南'&&p.schoolName==='湖南第一师范学院'&&
    p.batch==='本科批（普通）'&&p.admissionType==='普通类 / 普通类 / 非定向'&&
    p.educationLevel==='本科'&&p.subjectRequirements==='不提科目要求'&&!p.groupCode&&!p.groupLineId&&
    p.sourceId===p.id?.slice(0,p.id.lastIndexOf('-'))&&ordinary.get(p.id||'')===p.category+'|'+p.majorName;
}
