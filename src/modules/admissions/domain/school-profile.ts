import {schoolIntroduction,type SchoolIntroduction,type SchoolIntroductionFacts} from './school-introduction';

export type DesignationKey = 'project985' | 'project211' | 'doubleFirstClass';
export type VerificationStatus = 'yes' | 'no' | 'unknown';
export interface SchoolProfileSchool {
  name: string;
  code?: string | null;
  province?: string | null;
  city?: string | null;
  level?: string | null;
  supervisor?: string | null;
  ownership?: string | null;
  category?: string | null;
}
export interface ProfileSource { id: string; title: string; url: string; year: number; }
export interface DesignationList { complete: boolean; sourceIds: readonly string[]; schoolCodes: readonly string[]; edition?: string; }
export interface ProvincialDesignation { verifiedAt?: string; labels: readonly string[]; sourceIds: readonly string[]; }
export interface SchoolRegistry {
  introductions?: Readonly<Record<string,SchoolIntroductionFacts>>;
  verifiedAt: string;
  provincialVerifiedAt?: string;
  lists: Partial<Record<DesignationKey, DesignationList>>;
  sources: readonly ProfileSource[];
  provincial?: Readonly<Record<string, ProvincialDesignation>>;
  strongFoundation?: DesignationList;
  attributes?: Readonly<Record<string, {category?: string; ownership?: string; priorityLabels?: readonly string[]; sourceIds: readonly string[]}>>;
}
export interface DesignationResult {
  key: DesignationKey;
  label: string;
  status: VerificationStatus;
  statusLabel: string;
  scope: string;
  sources: readonly ProfileSource[];
}
export interface SchoolProfile {
  ownership: string;
  category: string;
  introduction: SchoolIntroduction|null;
  basicTags: readonly string[];
  featureTags: readonly {key: string; label: string}[];
  name: string;
  summary: string;
  facts: readonly { label: string; value: string }[];
  designations: readonly DesignationResult[];
  confirmedTypes: readonly string[];
  priorityStatus: 'yes' | 'unknown';
  provincialStatus: 'yes' | 'unknown';
  provincialLabels: readonly string[];
  provincialVerifiedAt: string;
  sources: readonly ProfileSource[];
  verifiedAt: string;
}

const designationDefinitions: readonly { key: DesignationKey; label: string }[] = [
  {key:'project985',label:'985工程'},
  {key:'project211',label:'211工程'},
  {key:'doubleFirstClass',label:'双一流建设高校'}
];
const statusLabels: Readonly<Record<VerificationStatus,string>> = {yes:'是',no:'未列入该名单',unknown:'待核实'};

function supplied(value: string | null | undefined): string {
  const text=typeof value==='string'?value.trim():'';
  return /^(?:未标注|未提供|未知|待核实|待补充|[-—])$/.test(text)?'':text;
}
function isTraceable(source: ProfileSource): boolean {
  if(!source.id||!source.title.trim()||!Number.isInteger(source.year)||source.year<1900||source.year>9999)return false;
  try {const url=new URL(source.url);return url.protocol==='https:'||url.protocol==='http:';} catch {return false;}
}
function evidence(ids: readonly string[], sources: readonly ProfileSource[]): ProfileSource[] {
  if(!ids.length)return [];
  const resolved=ids.map(id=>sources.find(s=>s.id===id));
  if(resolved.some(s=>!s||!isTraceable(s)))return [];
  return [...new Map(resolved.map(s=>[s!.id,{...s!}])).values()];
}

/** Classifies only explicit catalogue codes and source-backed membership lists. No identity inference. */
export function getSchoolProfile(school: SchoolProfileSchool, registry?: SchoolRegistry | null): SchoolProfile {
  const code=typeof school.code==='string'&&/^\d{10}$/.test(school.code)?school.code:'';
  const availableSources=registry?.sources??[];
  const designations=designationDefinitions.map(({key,label}):DesignationResult=>{
    const list=registry?.lists[key];
    const sources=list?evidence(list.sourceIds,availableSources):[];
    let status:VerificationStatus='unknown';
    if(code&&list&&sources.length){
      if(list.schoolCodes.includes(code))status='yes';
      else if(list.complete)status='no';
    }
    const years=[...new Set(sources.map(s=>s.year))].sort((a,b)=>a-b).join('、');
    const kind=key==='doubleFirstClass'?(supplied(list?.edition)||'按下方所列轮次的官方建设名单核对'):'历史建设项目，按官方名单核对';
    return {key,label,status,statusLabel:statusLabels[status],scope:kind+(years?'（'+years+' 年来源）':'；来源待补充'),sources};
  });
  const regional=code?registry?.provincial?.[code]:undefined;
  // A partial review must not change the date on untouched institutions.
  const regionalDate=regional?.verifiedAt??registry?.provincialVerifiedAt;
  const regionalSources=regional?evidence(regional.sourceIds,availableSources):[];
  const provincialLabels=regionalSources.length?[...new Set(regional!.labels.map(label=>label.trim()).filter(Boolean))]:[];
  const name=supplied(school.name)||'该院校';
  const location=[supplied(school.province),supplied(school.city)].filter(Boolean).join(' · ');
  const attributes=code?registry?.attributes?.[code]:undefined;
  const attributeSources=attributes?evidence(attributes.sourceIds,availableSources):[];
  const verifiedAttributes=attributeSources.length?attributes:undefined;
  const level=supplied(school.level),supervisor=supplied(school.supervisor),ownership=supplied(school.ownership)||supplied(verifiedAttributes?.ownership);
  const category=supplied(school.category)||supplied(verifiedAttributes?.category);
  const strong=registry?.strongFoundation;
  const strongSources=strong?evidence(strong.sourceIds,availableSources):[];
  const hasStrong=!!code&&!!strong?.schoolCodes.includes(code)&&strongSources.length>0;
  const priorityLabels:string[]=[...new Set(verifiedAttributes?.priorityLabels?.filter(label=>label==='全国重点'||label==='省重点')??[])];
  const confirmedTypes=[...new Set([...designations.filter(d=>d.status==='yes').map(d=>d.label),...priorityLabels,...provincialLabels])];
  const basicTags=[supplied(school.province),category,ownership,level].filter(Boolean);
  const compactDefinitions:readonly {key:DesignationKey;label:string}[]=[{key:'doubleFirstClass',label:'双一流'},{key:'project985',label:'985'},{key:'project211',label:'211'}];
  const featureTags=[
    ...compactDefinitions.filter(d=>designations.some(value=>value.key===d.key&&value.status==='yes')),
    ...(hasStrong?[{key:'strongFoundation',label:'强基计划'}]:[]),
    ...priorityLabels.map((label,index)=>({key:'priority-'+index,label})),
    ...(supervisor==='教育部'?[{key:'ministry',label:'教育部直属'}]:[]),
    ...provincialLabels.filter(label=>!priorityLabels.includes(label)).map((label,index)=>({key:'provincial-'+index,label}))
  ];
  const summary=[name+(location?'位于'+location:''),level?'办学层次为'+level:'办学层次待核实',supervisor?'主管部门为'+supervisor:'主管部门待核实',ownership?'办学性质为'+ownership:'办学性质待核实'].join('，')+'。';
  const facts=[{label:'院校代码',value:code||'待核实'},{label:'所在地',value:location||'待核实'},{label:'办学层次',value:level||'待核实'},{label:'主管部门',value:supervisor||'待核实'},{label:'办学性质',value:ownership||'待核实（目录未标注）'}];
  const sources=[...new Map([...designations.flatMap(d=>d.sources),...(provincialLabels.length?regionalSources:[]),...attributeSources,...(hasStrong?strongSources:[])].map(s=>[s.id,{...s}])).values()];
  return {
    introduction:schoolIntroduction(school,registry?.introductions),
    name,ownership,category,summary,facts,designations,confirmedTypes,basicTags,featureTags,
    priorityStatus:confirmedTypes.length?'yes':'unknown',
    provincialStatus:provincialLabels.length||priorityLabels.includes('省重点')?'yes':'unknown',provincialLabels,sources,
    provincialVerifiedAt:provincialLabels.length && regionalDate && /^\d{4}-\d{2}-\d{2}$/.test(regionalDate)?regionalDate:'',
    verifiedAt:registry?.verifiedAt&&/^\d{4}-\d{2}-\d{2}$/.test(registry.verifiedAt)?registry.verifiedAt:''
  };
}
