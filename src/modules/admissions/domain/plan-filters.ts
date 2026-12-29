import type {Fact} from './simulation.ts';

type Programme={name:string;levelLabel?:string;code?:string;discipline?:string;category?:string;keywords?:readonly string[]};
export type Mode='院校'|'专业';
type SearchContext={schoolCode?:string;majorCode?:string;groupCode?:string;schoolTitle?:string;caption?:string};
export {practiceBand,professionalBand} from './band.ts';
type Classification=Partial<Pick<Programme,'name'|'discipline'|'category'|'keywords'>>;
const normal=(v:string)=>v.normalize('NFKC').trim();
function baseTitle(value:string){
  const name=normal(value).replace(/^▲\s*/,'');
  let depth=0,start=name.length;
  for(let i=0;i<name.length;i++){
    const c=name[i];
    if(c==='('){if(start===name.length)start=i;depth++}
    else if(c===')'){if(--depth<0)return ''}
    else if(!depth&&i>start&&c!==' ')return '';
  }
  return depth?'':name.slice(0,start).trim();
}
// Only for display filters. Plan identity, source matching and eligibility use the untouched plan.
export function programmeLookup(items:readonly Programme[]){
  const names=new Map<string,Programme|undefined>(),groups=new Map<string,string|undefined>();
  for(const item of items){
    if(item.levelLabel!=='普通本科')continue;
    const key=normal(item.name);
    names.set(key,names.has(key)?undefined:item);
    if(item.category){
      const old=groups.get(item.category);
      groups.set(item.category,!groups.has(item.category)||old===item.discipline?item.discipline:undefined);
    }
  }
  return (p:Fact):Classification|undefined=>{
    const raw=normal(p.majorName??''),key=names.has(raw)?raw:baseTitle(raw);
    if(!key)return;
    if(names.has(key)){
      const found=names.get(key);
      if(!found)return;
      // Three-digit application codes and six-digit catalogue numbers have different meanings.
      const code=p.majorCode?.match(/^(\d{6})[A-Za-z]*$/)?.[1];
      if(code&&found.code?.slice(0,6)!==code)return;
      return {name:found.name,discipline:found.discipline??'',category:found.category??'',keywords:found.keywords??[]};
    }
    const discipline=groups.get(key);
    if(discipline)return {discipline,category:key,keywords:[]};
  };
}
export function matchesSearch(p:Fact,scope:Mode,q:string,codes:SearchContext={}){
  if(!q.trim())return true;
  const school=scope==='院校';
  const names=[normal((school?p.schoolName:p.majorName)??'').toLowerCase()];
  if(school&&codes.schoolTitle)names.push(normal(codes.schoolTitle).toLowerCase());
  const ids=(school?[p.schoolCode,codes.schoolCode]:[p.majorCode,p.applicationMajorCode,codes.majorCode]).filter(Boolean).map(v=>normal(v!).toLowerCase());
  const group=normal(p.groupCode||codes.groupCode||'').toLowerCase();
  const query=normal(q).toLowerCase();
  // A copied badge is decoration. Strip it only on a complete, exact card label.
  if(school&&codes.caption){
    const label=normal(codes.caption).toLowerCase().replace(/\s/g,'');
    const full=query.replace(/\s/g,'');
    if(label&&(full===label||full.replace(/^(?:高风险|待核|冲|稳|保)/,'')===label))return true;
  }
  // A literal match handles programmes containing parentheses, punctuation and letters.
  if(names.some(name=>name.includes(query))&&!(/^[a-z]*\d+[a-z]*$/.test(query)))return true;
  const words=school?query.replace(/([a-z\d])\s+((?:专业)?组)/g,'$1$2'):query;
  const terms=words.replace(/[【】\[\](),，、]/g,' ').trim().split(/\s+/);
  return terms.every(term=>{
    if(!term)return false;
    const tagged=term.match(/^第?([a-z\d]+)(?:专业)?组$/);
    if(tagged)return school&&tagged[1]===group;
    if(ids.includes(term)||school&&group===term)return true;
    return !/^[a-z]*\d+[a-z]*$/.test(term)&&names.some(name=>name.includes(term));
  });
}
export function tuition(raw:string){
  const value=normal(raw).replace(/\s/g,'');
  if(value==='免学费')return 0;
  const amount=value.match(/^(?:每学年|每年)?([1-9]\d{0,6}|[1-9]\d{0,2},\d{3})(?:元)?(?:\/(?:学)?年)?$/)?.[1];
  return amount?Number(amount.replace(',','')):null;
}
export function mandatory(raw:string){
  const text=normal(raw).replace(/\s/g,'');
  if(text==='物化必选')return ['化学'];
  const names=text.replace(/\(\d门科目(?:考生)?(?:均须|必须)选考方可报考\)$/,'').replace(/必选$/,'')
    .replace(/^(?:首选)?(?:物理|历史),再选/,'').split(/[,、+]/).map(s=>s==='政治'?'思想政治':s);
  if(names.some(n=>!['物理','历史','思想政治','化学','生物','地理','技术'].includes(n)))return [];
  return names.filter(n=>n!=='物理'&&n!=='历史');
}
// Explicit admission restrictions are local to a clause. "语种不限" and
// "不招色盲" can occur in the same note and must not cancel one another.
function colourRestriction(clause:string,key:'色盲'|'色弱'){
  if(!clause.includes(key))return false;
  if(/不限|不限制|不受限制|无要求|不作要求|无(?:色盲|色弱|、)+要求/.test(clause))return false;
  const vision=/(?:色盲|色弱)/;
  const forbid=/不予录取|不能录取|不录(?:取)?|限报|不能报考|不可报|不得报考|不宜报考/;
  if(/(?:^|须|要求|需)无(?:色盲|色弱)/.test(clause))return true;
  if(/(?:不招(?:收)?|不录(?:取)?)(?:患有)?(?:色盲|色弱)/.test(clause))return true;
  const first=clause.search(vision);
  return first>=0&&forbid.test(clause.slice(first));
}
function languageRestriction(clause:string){
  if(/不限|不限制|无限制|不作要求|慎报|慎重|建议|授课|教学|入校后|入学后/.test(clause))return false;
  return /(?:(?:只|仅|限)招(?:收)?(?:外语语种为)?|限(?:考生)?|外语语种(?:须为|必须为|限|为|:)?|语种限)(?:英语|日语|俄语|德语|法语|西班牙语)/.test(clause)||
    /^外语要求:(?:英语|日语|俄语|德语|法语|西班牙语)(?:语种|考生)?$/.test(clause);
}
export function planTags(p:Fact,kind:string,notice:string){
  const tags=[kind],name=normal(p.majorName??'');
  const clauses=normal([p.text,p.notice,notice].filter(Boolean).join('；')).replace(/\s/g,'').split(/[;。,！!]/);
  if(/[(、,]师范(?:类|方向)?[),、]/.test(name)||clauses.some(t=>/^招考方向:?师范(?:类|方向)?$/.test(t)))tags.push('师范');
  for(const key of ['色盲','色弱'] as const)if(clauses.some(t=>colourRestriction(t,key)))tags.push(key);
  if(clauses.some(languageRestriction))tags.push('语种要求');
  return tags;
}

export const choiceKeys=['regions','cities','features','owners','levels','schoolCategories','supervisors','disciplines',
  'categories','majors','jobs','roles','industries','include','exclude','subjects','intentCities','intentMajors'] as const;
export type ChoiceKey=(typeof choiceKeys)[number];
export type Criteria=Partial<Record<ChoiceKey,string[]>> & {minFee?:string;maxFee?:string;avoidCoop?:boolean};
export type Facets={
  region:string;city:string;features:readonly string[];owner:string;level:string;schoolCategory:string;supervisor:string;
  discipline:string;category:string;major:string;jobs:readonly string[];careers?:readonly {role:string;industry:string}[];tags:readonly string[];subjects:readonly string[];fee:number|null;
};
export function cleanSelection(raw:unknown):Criteria{
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return {};
  const data=raw as Record<string,unknown>,result:Criteria={};
  for(const key of choiceKeys){
    const values=data[key];
    if(!Array.isArray(values))continue;
    const list=new Set(values.filter((v):v is string=>typeof v==='string'&&v.trim()!==''&&v.length<=500));
    if(list.size)result[key]=[...list];
  }
  for(const key of ['minFee','maxFee'] as const){
    const value=data[key];
    if(typeof value==='string'&&/^\d{1,7}$/.test(value))result[key]=value;
  }
  if(data.avoidCoop===true)result.avoidCoop=true;
  return result;
}
const single=(selected:readonly string[]|undefined,value:string)=>!selected?.length||selected.includes(value);
const overlap=(selected:readonly string[]|undefined,values:readonly string[])=>!!selected?.some(v=>values.includes(v));
export function allows(i:Facets,c:Criteria){
  return ((!c.cities?.length&&!c.regions?.length)||c.cities?.includes(i.city)||c.regions?.includes(i.region))===true
    &&single(c.intentCities,i.city)&&single(c.owners,i.owner)&&single(c.levels,i.level)&&single(c.supervisors,i.supervisor)
    &&single(c.schoolCategories,i.schoolCategory)&&(!c.features?.length||overlap(c.features,i.features))
    &&single(c.disciplines,i.discipline)&&single(c.categories,i.category)&&single(c.majors,i.major)&&single(c.intentMajors,i.major)
    &&(!c.roles?.length&&!c.industries?.length||!!i.careers?.some(job=>single(c.roles,job.role)&&single(c.industries,job.industry)))
    &&(!c.jobs?.length||overlap(c.jobs,i.jobs))&&(!c.include?.length||overlap(c.include,i.tags))
    &&!overlap(c.exclude,i.tags)&&!(c.avoidCoop&&i.tags.includes('中外合作办学'))
    &&(!c.subjects?.length||c.subjects.every(s=>i.subjects.includes(s)))
    &&(!c.minFee||(i.fee!==null&&i.fee>=Number(c.minFee)))&&(!c.maxFee||(i.fee!==null&&i.fee<=Number(c.maxFee)));
}
export function rankPriority(rank:number|null,lastRank:number|null){
  return rank===null||lastRank===null||rank<=0||lastRank<=0?null:rank<=lastRank?0:1;
}
export function orderMissingLast(a:number|null,b:number|null,asc:boolean){
  if(a===b)return 0;
  if(a===null)return 1;
  if(b===null)return -1;
  return asc?a-b:b-a;
}
