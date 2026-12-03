import raw from './data/education.json';
import sources from './data/education-sources.json';
import former from './data/former-codes.json';
import related from './data/related-majors.json';
import paths from './data/paths.json';
import mappedStandards from './data/occupational-mappings.json';
import standards from './data/standards.json';
import type {AtlasMajor, EducationLevel, MajorExploration, MajorMatch} from './types';

export const educationVersions:Record<EducationLevel,string> = {
  bachelor:'教育部普通本科目录2026-04',college:'教育部高职专科目录2026-07',
  'vocational-bachelor':'教育部职业本科目录2026-07'
};
const levels:EducationLevel[]=['bachelor','vocational-bachelor','college'];
export const majors:AtlasMajor[]=levels.flatMap(level=>{
  const url=sources[level==='bachelor'?'moe-majors.pdf':'voc.docx'].url;
  return raw[level].map(([code,name,group,category,locator])=>({
    level,code:String(code),name:String(name),group:String(group),category:String(category),
    version:educationVersions[level],sourceUrl:url,locator:(level==='bachelor'?'PDF第':'表中序号')+locator+(level==='bachelor'?'页':'')
  }));
});
const majorsByKey=new Map(majors.map(m=>[m.level+'|'+m.code,m]));
const relatedNames:Readonly<Record<string,readonly string[]>>=related;
const sourceStandards:Readonly<Record<string,{url:string;title:string}>>=standards;
const occupationalStandards:Readonly<Record<string,{title:string;sourceUrl:string;matches:Readonly<Record<string,string>>;transferOnly?:readonly string[]}>>=mappedStandards;
const pending=():MajorExploration=>({state:'pending',matches:[]});
interface ClassifiedMatch extends MajorMatch {kind:'direct'|'related'}
function classify(m:AtlasMajor):MajorExploration {
  const matches:ClassifiedMatch[]=[];
  for(const career of paths) {
    const standard=sourceStandards[career.standardCode];
    if(!standard) continue;
    // An exact vocational code is the scope of its teaching standard. Other levels are separately researched.
    const sameCode=m.level==='college'&&m.code===career.standardCode;
    const sameName=relatedNames[career.id]?.includes(m.name);
    const cited=m.level==='bachelor'?undefined:occupationalStandards[m.code];
    const phrase=cited?.matches[career.id];
    if(!sameCode&&!sameName&&!phrase)continue;
    const direct=sameCode&&career.mapping==='direct';
    let reason=direct
      ? standard.title+'的职业面向与该职业相关。请对照以下入门能力：'+career.requirement+'。'
      : '可迁移技能探索。将本专业课程、实训与“'+career.requirement+'”逐项对照；尚需核实每个单位的专业与学历条件。';
    let sourceUrl=standard.url;
    let kind:ClassifiedMatch['kind']=direct?'direct':'related';
    if(phrase&&cited) {
      kind=cited.transferOnly?.includes(career.id)?'related':'direct';
      reason=cited.title+'专业教学标准第5节“职业面向”列有“'+phrase+'”。'+(kind==='direct'?'可作为职业方向探索；':'所在行业或工作内容有别，可先核对技能迁移；')+'具体学科、学历及持证要求另查招聘公告。';
      sourceUrl=cited.sourceUrl;
    }
    if(m.level==='bachelor'&&m.code==='050101'&&career.id==='school-teacher') {
      reason='湖南师范大学汉语言文学有中学教育师范认证实例。仅适用于该校该专业及有效期，报考时仍须核实学段和教师资格。';
      sourceUrl='https://www.moe.gov.cn/srcsite/A10/s7011/202510/W020251020588057895753.pdf#page=13';
    }
    if(m.level==='bachelor'&&['080801','080601'].includes(m.code)&&career.id==='electrical-automation') {
      reason='中机国际2027届长沙自动化工程师公告明确列出该本科专业，其他招聘批次另行核实。';
      sourceUrl='https://jiuye.uestc.edu.cn/career/recruitment/online/fy7cliakkh6p';kind='direct';
    }
    matches.push({careerId:career.id,kind,reason,sourceUrl});
  }
  if(!matches.length)return pending();
  return {state:matches.some(m=>m.kind==='direct')?'direct':'related',matches};
}
const explorations=new Map(majors.map(m=>[m.level+'|'+m.code,classify(m)]));
export function exploreMajor(level:EducationLevel, code:string):MajorExploration {
  return explorations.get(level+'|'+code.trim().toUpperCase())??pending();
}
/** Old and new code sets can overlap. Only consult this lookup for an explicitly older directory. */
export function resolveFormerMajor(level:EducationLevel,code:string) {
  return former[level].filter(([old])=>old===code.trim().toUpperCase()).flatMap(([oldCode,oldName,newCode,change])=>{
    const current=majorsByKey.get(level+'|'+newCode);
    return current?[{oldCode,oldName,current,change}]:[];
  });
}
export function educationCoverage(level:EducationLevel) {
  const rows=majors.filter(m=>m.level===level);
  const direct:string[]=[],related:string[]=[],pending:string[]=[];
  for(const row of rows) ({direct,related,pending}[exploreMajor(level,row.code).state]).push(row.code);
  return {version:educationVersions[level],total:rows.length,direct,related,pending};
}
