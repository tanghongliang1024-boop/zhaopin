import {coverageCells as previous, priorityRegions, queryJobs} from '../graduation';
import type {CoverageCell} from '../graduation';
import paths from './data/paths.json';
import rawSamples from './data/city-samples.json';
import rawPilots from './data/pilots.json';
import type {AtlasCity, PilotSource} from './types';

export const atlasVersion='career-atlas-2026-12-03.1';
export const pilotSources:readonly PilotSource[]=rawPilots as PilotSource[];
const asOf='2026-12-03';
export interface AtlasCoverageCell extends CoverageCell {
  plannedSources:string[];
  lastSuccessfulReview:string|null;
  nextReview:string;
}
const govSearch='https://www.ncss.cn/student/jobs/index.html';
const oldCells=new Map(previous.map(x=>[x.careerId+'|'+x.regionCode,x]));
const localPilots=pilotSources.filter(s=>s.kind==='enterprise'||s.kind==='public-recruitment');
export const coverageCells:AtlasCoverageCell[]=paths.flatMap(c=>priorityRegions.map(r=>{
  const old=oldCells.get(c.id+'|'+r.code);
  const local=localPilots.filter(s=>s.careerId===c.id&&s.regionCode===r.code);
  const plannedSources=[...new Set([...(old?.sourceUrls??[]),...local.map(s=>s.sourceUrl),govSearch])];
  const status=old??{careerId:c.id,regionCode:r.code,cohort:2027,asOf,state:'unreviewed' as const,
    reason:'待核对当届实际工作地、届别和报名期。',sourceUrls:[]};
  return {...status,plannedSources,lastSuccessfulReview:status.sourceUrls.length?status.asOf:null,nextReview:'2026-12-10'};
}));
interface Sample {company:string;title:string;industry:string;location:string;sourceUrl:string;publishedAt:string|null}
const samples:Readonly<Record<string,Sample>>=rawSamples;
export const cities:AtlasCity[]=priorityRegions.map(r=>{
  const sample=samples[r.code];
  const localIndustry=pilotSources.find(p=>p.regionCode===r.code&&p.kind==='city');
  const legacy=queryJobs({regionCode:r.code,cohort:2027,at:'2026-12-03T12:00:00+08:00'});
  const period='2026-12-03核对；';
  return {...r,asOf,sourceUrl:localIndustry?.sourceUrl??sample?.sourceUrl??govSearch,
    industry:localIndustry?.excerpt??(sample?'有来源的单位样本：'+sample.industry+'，'+sample.company+'发布“'+sample.title+'”，工作地原文为“'+sample.location+'”。':'尚无可核实的当地产业样本。'),
    supply:period+'V3目录中已核验的2027届开放职位 '+legacy.openCount+' 条；盘点范围尚未查全。另列试点新增岗位。',
    salary:period+'近90天，同职业、同计薪口径的可比样本量及用人单位数待核，暂不发布分位。',
    competition:period+'缺同批有效报名人数和招聘名额，暂不计算竞争比。',
    flow:period+'缺按届次、毕业专业和实际就业城市披露的可核查流向样本。'};
});
