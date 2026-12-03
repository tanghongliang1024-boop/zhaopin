import {nationalRegions} from './national-catalog';
import data from './national-localities.json';
export interface RegionLocation {state:'certain'|'choice'|'uncertain'|'outside';regionCodes:string[]}
interface Locality {code:string;name:string;province:string;regionCode:string|null;level:number}
interface Token {name:string;province:string;code:string}
const localities:readonly Locality[]=data;
const provinces=localities.filter(l=>l.level===1);
const provinceTokens=provinces.flatMap(p=>[p.name,p.province].map(name=>({...p,name}))).sort((a,b)=>b.name.length-a.name.length);
const tokens:readonly Token[]=[
 ...localities.filter(l=>l.level!==1&&l.regionCode).flatMap(l=>[l.name,...(l.name.endsWith('市')?[l.name.slice(0,-1)]:[])].map(name=>({name,province:l.province,code:l.regionCode!}))),
 ...nationalRegions.flatMap(r=>[r.name,...r.aliases??[]].map(name=>({name,province:r.province,code:r.code}))),
 // Unambiguous conventional form of the official 海南藏族自治州; 海南 alone stays a province ambiguity.
 {name:'海南州',province:'青海',code:'632500'},
].sort((a,b)=>b.name.length-a.name.length);
// Short county/district names are not generally accepted aliases; they only
// prevent an unrelated same-name city from winning an ambiguous bare token.
const shortNames=localities.filter(l=>l.regionCode&&l.level===3).map(l=>({...l,name:l.name.replace(/(?:自治县|自治旗|市|区|县|旗)$/,'')}));
const unknown=():RegionLocation=>({state:'uncertain',regionCodes:[]});
const startsToken=(part:string,t:Token)=>part.startsWith(t.name)&&(part.length===t.name.length||/[市区县州盟]$/.test(t.name)||/^[市区县州盟镇乡·\-—（(\d]/.test(part.slice(t.name.length)));
function oneLocation(input:string):string|null{
 let part=input.replace(/^(?:工作地点|工作地址|工作地|就业地点|地点)\s*[:：]\s*/,'').replace(/\s+/g,'');
 let province:string|undefined,anchor:string|undefined;
 const prefix=provinceTokens.find(p=>part.startsWith(p.name)&&(part===p.name||p.name!==p.province||/^[·\-—]/.test(part.slice(p.name.length))||tokens.some(t=>startsToken(part.slice(p.name.length),t))));
 const longer=tokens.find(t=>startsToken(part,t)&&t.name.length>(prefix?.name.length??0));
 if(prefix&&!longer){
  province=prefix.province;anchor=prefix.regionCode??undefined;part=part.slice(prefix.name.length).replace(/^[·\-—]+/,'');
  if(!part)return anchor??null;
 }
 while(part){
  if(!province){const ambiguous=new Set(shortNames.filter(l=>l.name===part).map(l=>l.regionCode));
   for(const t of tokens)if(t.name===part)ambiguous.add(t.code);
   if(ambiguous.size>1)return null;
  }
  const matches=tokens.filter(t=>startsToken(part,t));
  if(!matches.length){
   // Accept a street/building tail only after an established parent. Unknown
   // administrative units cannot be hidden in this tail.
   if(anchor&&(part==='区'||(!/[省市县区州盟]/.test(part)&&/路|街|巷|大道|大厦|园|号|楼|镇|乡/.test(part))))return anchor;
   return null;
  }
  const length=matches[0]!.name.length;
  const longest=matches.filter(t=>t.name.length===length&&(!province||t.province===province));
  const codes=new Set(longest.map(t=>t.code));
  if(codes.size!==1)return null;
  const selected=longest[0]!;
  if(!/[市区县州盟]$/.test(selected.name)&&/^[市区县州盟镇乡]/.test(part.slice(length)))return null;
  if(anchor&&anchor!==selected.code)return null;
  province=selected.province;anchor=selected.code;
  part=part.slice(length).replace(/^[·\-—]+/,'');
 }
 return anchor??null;
}
/** All parts must resolve against the verified hierarchy; no free-text fuzzy city search. */
export function normalizeRegionLocation(raw:string,regions:readonly {code:string}[]=nationalRegions):RegionLocation{
 const value=raw.normalize('NFKC').trim();
 if(!value||/随(?:项目|工作|公司)|分配|服从|统筹|待定|省内|全国|各地|详见|见.{0,5}原文|总部|公司地址|通讯|面试|宣讲|联系地址|等地|出差|项目/.test(value))return unknown();
 const parts=value.split(/[、，,；;\/\n]+/).map(p=>p.trim()).filter(Boolean),places=new Set<string>();
 if(!parts.length)return unknown();
 for(const part of parts){const place=oneLocation(part);if(!place)return unknown();places.add(place);}
 const allowed=new Set(regions.map(r=>r.code)),found=[...places].filter(code=>allowed.has(code));
 if(!found.length)return {state:'outside',regionCodes:[]};
 return {state:places.size>1?'choice':'certain',regionCodes:found};
}
