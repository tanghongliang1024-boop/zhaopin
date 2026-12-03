import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
import vm from 'node:vm';
import {readPublicJobs} from '../../src/modules/careers/adapters/legacy-jobs';
import {normalizeRegionLocation} from '../../src/modules/regions/domain/location';
import type {Job,Requirement} from '../../src/modules/graduation/domain/types';

// The archived versions freeze the same data used by the December 2 audit.
// Generating these from a moving working tree could change an applicant's old terms.
const baseline='49932b939ccd4afd7a1f004e8febbd676f8ab79a';
interface SourceRow {company:string;unit:string;title:string;batch:string;code?:string;location?:string;major?:string;kind?:string;source:string;legacyBookmarkKey?:string}
const legacy={window:{}} as {window:{RECRUITMENT?:{company:string;regional?:boolean}[];POSITIONS?:SourceRow[]}};
const context=vm.createContext(legacy);
for(const name of ['jobs.js','positions.js','workbook.js']){
  const code=execFileSync('git',['show',baseline+':dist/'+name],{encoding:'utf8',maxBuffer:32*1024*1024});
  vm.runInContext(code,context,{filename:name});
}
if(!legacy.window.RECRUITMENT||!legacy.window.POSITIONS)throw new Error('旧公开数据未加载');
const regional=new Map(legacy.window.RECRUITMENT.map(r=>[r.company,r.regional]));
const records=new Map<string,Job>();
const text=(value:unknown)=>typeof value==='string'?value.trim():'';
for(const row of legacy.window.POSITIONS){
  const publicJob=readPublicJobs({POSITIONS:[row]})[0];
  if(!publicJob || !row.batch) continue;
  const careerIds=publicJob.careerIds.filter(id=>id!=='software-testing'|| !/(电池|电芯|硬件).*测试开发|测试开发.*(电池|电芯|硬件)/.test(row.title));
  if(!careerIds.length)continue;
  if(!regional.has(row.company))throw new Error('无法核对旧岗位发布者');
  const identity=[row.company,row.unit,row.title,row.batch,row.code||'',row.location||'',row.major||''];
  if(regional.get(row.company))identity.push(row.kind);
  const legacyKey=text(row.legacyBookmarkKey)||JSON.stringify(identity);
  const key=JSON.stringify([publicJob.id,row.batch]);
  const previous=records.get(key);
  if(previous){
    if(!previous.legacyKeys?.includes(legacyKey))previous.legacyKeys?.push(legacyKey);
    continue;
  }
  const requirements:Requirement[]=[];
  for(const [id,quote] of Object.entries({education:publicJob.education,major:publicJob.major,terms:publicJob.requirements})){
    if(quote)requirements.push({id,quote,priority:'hard',when:'application',mode:'all',conditions:[]});
  }
  records.set(key,{
    id:publicJob.id,batch:row.batch,version:'legacy-49932b9',versionAt:'2026-12-02T00:00:00+08:00',verifiedAt:'',
    title:publicJob.title,company:publicJob.company,sourceUrl:publicJob.sourceUrl,careerIds,
    regionCodes:normalizeRegionLocation(publicJob.location).regionCodes,location:publicJob.location||'工作地待核实',
    cohorts:[],kind:row.kind?.includes('实习')?'internship':row.kind?.includes('社会')?'experienced':'unknown',
    timingEvidence:'原公开库历史资料，当届与当前报名状态尚未逐岗核验。原截止标注：'+(publicJob.deadline||'未列明'),
    education:publicJob.education||'未列明',major:publicJob.major||'未列明',experience:'需核对原文',
    certificate:'需核对原文',shift:'未列明',salary:'未列明',requirements,legacyKeys:[legacyKey]
  });
}
const rows=[...records.values()];
writeFileSync('src/modules/graduation/data/legacy-jobs.json','[\n'+rows.map(j=>'  '+JSON.stringify(j)).join(',\n')+'\n]\n');
console.log('已保留 '+rows.length+' 条历史职位与批次');
