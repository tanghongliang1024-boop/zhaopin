import type {SchoolProfileSchool} from './school-profile';

/** A Baike article number or a row in the documented historical snapshot. */
export interface SchoolIntroductionFacts {
  name: string;
  lemma?: string;
  archiveRow?: number;
  year?: number;
  motto?: string;
  alias?: string;
  category?: string;
  faculties?: readonly string[];
  detail?: string;
}
export interface SchoolIntroduction { text:string; url:string; archiveUrl:string|null; archiveRow:number|null }

const provinceNames:Record<string,string>={
  北京:'北京市',上海:'上海市',天津:'天津市',重庆:'重庆市',广西:'广西壮族自治区',
  宁夏:'宁夏回族自治区',西藏:'西藏自治区',内蒙古:'内蒙古自治区',新疆:'新疆维吾尔自治区'
};

export function schoolIntroduction(school:SchoolProfileSchool,
  records?:Readonly<Record<string,SchoolIntroductionFacts>>):SchoolIntroduction|null {
  if(!school.code || !/^\d{10}$/.test(school.code) || !school.name.trim())return null;
  const item=records?.[school.code];
  if(!item || item.name!==school.name)return null;
  const row=item.archiveRow;
  if(item.lemma===undefined){
    if(row===undefined || !Number.isInteger(row) || row<1 || row>2735)return null;
  }else if(typeof item.lemma!=='string'||!/^[1-9]\d{0,11}$/.test(item.lemma)||item.archiveRow!==undefined)return null;
  const url='https://baike.baidu.com/item/'+encodeURIComponent(item.name)+(item.lemma?'/'+item.lemma:'');
  const archiveUrl=row?'https://github.com/qukequke/university-knowledge-map/blob/83d4039393a0aa794e4a61da913943a7821d4e2c/scripts/data/xiaoshuo.json#L'+(row+1):null;
  const source={url,archiveUrl,archiveRow:row??null};
  if(item.detail?.trim())return {text:item.detail.trim(),...source};

  const province=school.province?.trim()||'';
  const area=provinceNames[province] || (province.length===2||province==='黑龙江'?province+'省':province);
  const city=school.city?.trim()||'';
  const location=area && city.startsWith(area)?city:area+city;
  const kind=item.category?item.category+'类':'';
  const level=school.level==='本科'||school.level==='专科'?school.level:'';
  const designation=kind+level;
  const alias=item.alias?'（简称“'+item.alias+'”）':'';
  const label=item.name+alias;
  const facts:string[]=[];
  if(location)facts.push('位于'+location);
  if(designation)facts.push('是一所'+designation+'院校');
  if(!facts.length && school.supervisor)facts.push('由'+school.supervisor+'主管');
  const sentences=facts.length?[label+facts.join('，')+'。']:[];
  const subject=sentences.length?'学校':label;
  if(item.year)sentences.push(subject+'的办学历史可追溯至'+item.year+'年。');
  if(item.faculties?.length)sentences.push((archiveUrl?'2022年的院系资料中列有':'学校设有')+item.faculties.join('、')+'等院系。');
  if(item.motto)sentences.push((sentences.length?'':label)+'校训为“'+item.motto+'”。');
  if(!sentences.length)return null;
  return {text:sentences.join(''),...source};
}
