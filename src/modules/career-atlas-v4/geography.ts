import {coverageCells as previous, priorityRegions, nationalRegions, publicOperations, selectJobs} from '../graduation';
import {boardReviewInstant,verifiedBoardJobs} from './board-mapping';
import {atlasJobs,pilotJobs} from './jobs';
import type {CoverageCell,Job,Query} from '../graduation';
import paths from './data/paths.json';
import rawSamples from './data/city-samples.json';
import rawPilots from './data/pilots.json';
import type {AtlasCity, PilotSource} from './types';
import {fieldDeployment} from './linked-direction';

import {careerLookup} from './domain/identity';
const resolveId=careerLookup(paths);
const previousVersion='career-atlas-2026-12-03.1';
const reviewDay=boardReviewInstant.slice(0,10);
const reviewTime=Date.parse(boardReviewInstant);
export const atlasVersion='career-atlas-'+reviewDay+'.1';
export const pilotSources:readonly PilotSource[]=rawPilots as PilotSource[];
const asOf='2026-12-03';
export interface AtlasCoverageCell extends CoverageCell {
  plannedSources:string[];
  lastSuccessfulReview:string|null;
  nextReview:string;
  previousReview:CoverageCell|null;
  observedOpenCount:number;
}
const govSearch='https://www.ncss.cn/student/jobs/index.html';
const oldCells=new Map(previous.map(x=>[x.careerId+'|'+x.regionCode,x]));
export const directionCoverage=previous.filter(c=>c.careerId===fieldDeployment.id);
const localPilots=pilotSources.filter(s=>s.kind==='enterprise'||s.kind==='public-recruitment');
const previousCells:AtlasCoverageCell[]=paths.flatMap(c=>priorityRegions.map(r=>{
  const old=oldCells.get(c.id+'|'+r.code);
  const local=localPilots.filter(s=>s.careerId===c.id&&s.regionCode===r.code);
  const plannedSources=[...new Set([...(old?.sourceUrls??[]),...local.map(s=>s.sourceUrl),govSearch])];
  const status=old??{careerId:c.id,regionCode:r.code,cohort:2027,asOf,state:'unreviewed' as const,
    reason:'待核对当届实际工作地、届别和报名期。',sourceUrls:[]};
  const relevant=pilotJobs.filter(j=>j.careerIds.includes(c.id)&&j.regionCodes.includes(r.code)&&j.cohorts.includes(2027));
  const linked=c.id===fieldDeployment.parent?directionCoverage.find(cell=>cell.regionCode===r.code):undefined;
  const sourceUrls=[...new Set([...status.sourceUrls,...(linked?.sourceUrls??[]),...relevant.map(j=>j.sourceUrl)])];
  return {...status,...(relevant.length||linked?.sourceUrls.length?{state:'partial' as const,reason:'已核对部分单位或方向，其他来源仍待盘点。',asOf}:{}),
    sourceUrls,plannedSources,lastSuccessfulReview:sourceUrls.length?status.asOf:null,nextReview:'2026-12-10',
    previousReview:old??null,observedOpenCount:0};
}));
function graduateEvidence(job:Job,cohort:number) {
  return !!job.verifiedAt && !!job.sourceUrl && job.kind==='graduate' && job.cohorts.includes(cohort)
    && job.regionCodes.length>0 && job.careerIds.length>0;
}
const boardSources=new Map<string,Set<string>>();
for(const job of verifiedBoardJobs.filter(job=>graduateEvidence(job,2027))){
  for(const career of job.careerIds)for(const region of job.regionCodes){
    const key=career+'|'+region;
    const sources=boardSources.get(key)??new Set<string>();
    sources.add(job.sourceUrl);
    boardSources.set(key,sources);
  }
}
export const coverageCells:AtlasCoverageCell[]=previousCells.map(cell=>{
  const sources=boardSources.get(cell.careerId+'|'+cell.regionCode);
  if(!sources)return cell;
  return {...cell,state:'partial',asOf:reviewDay,lastSuccessfulReview:reviewDay,
    reason:'已核对当届招聘原文中的职业与实际工作地，其他来源仍待盘点。',
    sourceUrls:[...new Set([...cell.sourceUrls,...sources])],plannedSources:[...new Set([...cell.plannedSources,...sources])]};
});
const previousDirectory={jobs:atlasJobs,cells:previousCells,careers:paths.map(c=>({...c,sourceUrl:govSearch})),regions:nationalRegions,version:previousVersion,asOf};
const directory={...previousDirectory,cells:coverageCells,version:atlasVersion,asOf:reviewDay};
function directoryAt(input:Query) {
  const release=Date.parse(input.at)>=reviewTime?directory:previousDirectory;
  return input.careerId===fieldDeployment.id?{...release,cells:directionCoverage}:release;
}
export function queryAtlasJobs(raw:Query) {
  const id=raw.careerId&&resolveId(raw.careerId)?.id;
  const input=id?{...raw,careerId:id}:raw;
  const catalog=directoryAt(input);
  if(catalog.version===previousVersion)return selectJobs(input,catalog);
  // Keep reference postings visible. Only sourced graduate positions for this cohort and a
  // specific workplace can contribute to its regional coverage, even when viewing open jobs.
  const full={...input,openOnly:false};
  const result=selectJobs(full,catalog);
  const evidence=result.items.filter(({job})=>graduateEvidence(job,input.cohort));
  const coverage=evidence.length===result.items.length?result:selectJobs(full,{...catalog,jobs:evidence.map(row=>row.job)});
  return {...coverage,items:input.openOnly?result.items.filter(row=>row.eligible):result.items,openCount:result.openCount};
}
export function atlasPublicOperations(input:Parameters<typeof publicOperations>[0]) {
  return publicOperations(input,directoryAt(input));
}
const openAtRelease=queryAtlasJobs({cohort:2027,at:boardReviewInstant,openOnly:true}).items;
for(const row of openAtRelease) {
  for(const id of new Set(row.job.careerIds))for(const code of new Set(row.job.regionCodes)) {
    const cell=coverageCells.find(c=>c.careerId===id&&c.regionCode===code);
    if(cell)cell.observedOpenCount++;
  }
}
interface Sample {company:string;title:string;industry:string;location:string;sourceUrl:string;publishedAt:string|null}
const samples:Readonly<Record<string,Sample>>=rawSamples;
export const cities:AtlasCity[]=priorityRegions.map(r=>{
  const sample=samples[r.code];
  const localIndustry=pilotSources.find(p=>p.regionCode===r.code&&p.kind==='city');
  const found=openAtRelease.filter(i=>i.job.regionCodes.includes(r.code)).length;
  const period='2026-12-03核对；';
  return {...r,asOf,sourceUrl:localIndustry?.sourceUrl??sample?.sourceUrl??govSearch,
    industry:localIndustry?.excerpt??(sample?'有来源的单位样本：'+sample.industry+'，'+sample.company+'发布“'+sample.title+'”，工作地原文为“'+sample.location+'”。':'尚无可核实的当地产业样本。'),
    supply:reviewDay+'核对；'+'本站已核验、工作地明确的2027届开放职位 '+found+' 条，来源盘点尚未完成。',
    salary:period+'近90天，同职业、同计薪口径的可比样本量及用人单位数待核，暂不发布分位。',
    competition:period+'缺同批有效报名人数和招聘名额，暂不计算竞争比。',
    flow:period+'缺按届次、毕业专业和实际就业城市披露的可核查流向样本。'};
});

export function atlasCityCoverage(query:Pick<Query,'careerId'|'cohort'|'at'|'regionCode'>) {
  const result=queryAtlasJobs(query);
  return {state:result.coverage,observedOpen:result.openCount,sourceUrls:result.coverageSources,
    asOf:result.lastCheckedAt,reason:result.coverageReason,searchUrl:result.searchUrl};
}
export function atlasMarketPostings(query:Pick<Query,'careerId'|'cohort'|'at'>) {
  // Only exact dates with an actual source are observations. An archived job with unknown pay basis
  // can count as a sourced posting but cannot produce a comparable salary or competition statistic.
  return queryAtlasJobs(query).items.filter(({job})=>graduateEvidence(job,query.cohort)).map(({job,eligible})=>({
    id:job.id,batch:job.batch,employer:job.company,cityCodes:job.regionCodes,careerIds:job.careerIds,
    observedAt:/^\d{4}-\d{2}-\d{2}$/.test(job.verifiedAt)?job.verifiedAt+'T00:00:00'+(job.dateOffset??'+08:00'):job.verifiedAt,
    cohort:query.cohort,open:eligible,source:job.sourceUrl,pay:null
  }));
}
