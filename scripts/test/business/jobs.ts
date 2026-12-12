import fs from 'node:fs';
import vm from 'node:vm';
import {atlasJobs,atlasVersion,careers,cities,coverageCells,exploreMajor,fieldDeployment,majors,nationalRegions,priorityRegions,queryAtlasJobs,sources} from '../../../src/modules/career-atlas-v4';
import {boardClassification,reviewedPositionFor} from '../../../src/modules/career-atlas-v4/board-index';
import {applyBoardTimingReview,type BoardTimingRow} from '../../../src/modules/career-atlas-v4/board-timing';
import {verifiedBoardJobs} from '../../../src/modules/career-atlas-v4/board-mapping';
import {currentVersions,hasSource,timestamp} from '../../../src/modules/graduation';
import {openingStatus} from '../../../src/modules/graduation/domain/openings';
import {prepareSnapshot,parseSnapshot,type Catalogue} from '../../../src/modules/job-refresh/domain/snapshot-contract';
import {publicReads} from '../../../src/modules/journey-ui-v4/application/public-services';

interface BoardWindow {
  POSITIONS:Catalogue['roles'];
  RECRUITMENT:Catalogue['notices'];
  Deadlines:{info(row:BoardTimingRow,at:number):{state:string;listed:boolean}};
}
function readBoard(){
  const host={} as BoardWindow;
  const context=vm.createContext({window:host,TextEncoder,URL});
  const read=(name:string)=>fs.readFileSync(new URL('../../../dist/'+name,import.meta.url),'utf8');
  for(const name of ['jobs.js','positions.js','workbook.js','deadlines.js']){
    vm.runInContext(read(name),context,{filename:name});
  }
  const seed=parseSnapshot(JSON.parse(read('updates-data.json')));
  const {roles}=prepareSnapshot(seed,{roles:host.POSITIONS,notices:host.RECRUITMENT});
  if(!roles.length||!host.RECRUITMENT.length)throw Error('公开招聘目录为空');
  return {roles,deadlines:host.Deadlines,seedVersion:seed.version};
}

function measure(at:string,now:number,issues:Set<string>,gaps:string[]){
  const {roles,deadlines,seedVersion}=readBoard();
  const cohort=2027;
  const regions=new Set(nationalRegions.map(r=>r.code));
  const standard=new Set(careers.map(c=>c.id));
  const seen=new Set<string>();
  for(const job of atlasJobs){
    const key=JSON.stringify([job.id,job.batch,job.version]);
    if(seen.has(key)||!job.id||!job.batch||!job.version||!Number.isFinite(timestamp(job.versionAt)))issues.add('无效或重复的职位版本 '+key);
    seen.add(key);
    if(!hasSource(job.sourceUrl))issues.add('职位来源无效 '+key);
    for(const id of job.careerIds)if(id!==fieldDeployment.id&&!standard.has(id))issues.add('未知毕业职业 '+id+' / '+key);
    for(const code of job.regionCodes)if(!regions.has(code))issues.add('未知工作地区 '+code+' / '+key);
  }
  const metricsByCareer=careers.map(c=>({id:c.id,name:c.name,boardListed:0,boardReviewed:0,graduatePublished:0,graduateVisible:0,graduateEligible:0}));
  const careerIndex=new Map(metricsByCareer.map(c=>[c.id,c]));
  const published=currentVersions(atlasJobs,now);
  const identity=(id:string,batch:string)=>JSON.stringify([id,batch]);
  const current=new Map(published.map(j=>[identity(j.id,j.batch),j]));
  const graduate=queryAtlasJobs({at,cohort});
  const countByBasis={reviewed:0,historical:0,pending:0,unreviewed:0};
  const statusDifferences:{id:string;source:string;board:string;graduate:string}[]=[];
  let boardListed=0,boardOpen=0,boardRolling=0,boardUnknown=0,boardWithoutReviewDate=0;
  for(const row of roles){
    const {basis,careerIds}=boardClassification(row);
    for(const id of careerIds)if(!standard.has(id))issues.add('未知招聘职业 '+id+' / '+String(row.source));
    const fixed=applyBoardTimingReview(row,now);
    const period=deadlines.info(fixed,now);
    const match=reviewedPositionFor(row);
    const job=match&&current.get(identity(match.id,String(row.batch)));
    if(job){
      const status=openingStatus(job,now);
      if((period.state==='open')!==(status==='open'))statusDifferences.push({id:job.id,source:job.sourceUrl,board:period.state,graduate:status});
    }
    if(!period.listed)continue;
    boardListed++;countByBasis[basis]++;
    if(period.state==='open')boardOpen++;
    if(period.state==='rolling')boardRolling++;
    if(period.state==='unknown')boardUnknown++;
    if(!fixed.verifiedAt)boardWithoutReviewDate++;
    for(const id of careerIds){
      const count=careerIndex.get(id);
      if(count){count.boardListed++;if(basis==='reviewed')count.boardReviewed++;}
    }
  }
  for(const job of published)for(const id of job.careerIds){
    const count=careerIndex.get(id);
    if(count)count.graduatePublished++;
  }
  for(const {job,eligible} of graduate.items)for(const id of job.careerIds){
    const count=careerIndex.get(id);
    if(count){count.graduateVisible++;if(eligible)count.graduateEligible++;}
  }
  const eligible=graduate.items.filter(i=>i.eligible);
  const activeCareers=metricsByCareer.filter(c=>c.graduateEligible>0).length;
  const area=new Set(priorityRegions.map(r=>r.code));
  const reviewRows=verifiedBoardJobs.filter(job=>timestamp(job.versionAt)<=now);
  const withoutCriteria=reviewRows.filter(j=>j.requirements.every(r=>!r.conditions.length)).length;
  const reviewKey=(job:{id:string;batch:string;version:string})=>JSON.stringify([job.id,job.batch,job.version]);
  const notes=new Map(reviewRows.map(job=>[reviewKey(job),job.requirements.filter(r=>r.id==='source-conditions').map(r=>r.quote)]));
  const publicJobs=publicReads({version:atlasVersion,careers,cities,majors,sources,exploreMajor},queryAtlasJobs);
  const withEditorialKeyword=new Set<string>();
  for(const job of published){
    const key=reviewKey(job),editorial=notes.get(key);
    if(editorial&&job.requirements.some(r=>editorial.includes(r.quote)))withEditorialKeyword.add(key);
  }
  for(const year of new Set([cohort,...reviewRows.flatMap(job=>job.cohorts)])){
    for(const option of publicJobs.jobs('','',year,at).items){
      const key=reviewKey(option),editorial=notes.get(key);
      if(editorial&&(option.keywords?.some(k=>editorial.includes(k.quote)||editorial.includes(k.term))
        ||option.quotes.some(q=>editorial.includes(q))
        ||option.checks?.({}).some(r=>editorial.includes(r.label))))withEditorialKeyword.add(key);
    }
  }
  const editorialKeywords=withEditorialKeyword.size;
  const beijingDay=new Date(now+8*3600000).toISOString().slice(0,10);
  const overdue=coverageCells.filter(c=>c.nextReview<beijingDay).length;
  const classified=countByBasis.reviewed+countByBasis.historical;
  if(classified<boardListed)gaps.push('可浏览岗位中仅 '+classified+'/'+boardListed+' 条可按标准职业筛选（含历史映射）');
  if(boardUnknown||boardRolling)gaps.push('可浏览岗位中期限未知 '+boardUnknown+' 条和招满即止 '+boardRolling+' 条');
  if(boardWithoutReviewDate)gaps.push(boardWithoutReviewDate+' 条可浏览岗位缺少逐岗核验日期');
  if(overdue)gaps.push(overdue+' 个职业与地区单元已超过计划核验日期');
  if(statusDifferences.length)gaps.push(statusDifferences.length+' 个精确对应的职位在两端开放判断不同：'+statusDifferences.map(x=>x.id).join('、'));
  if(activeCareers<metricsByCareer.length)gaps.push(cohort+' 届有可投样本的职业为 '+activeCareers+'/'+metricsByCareer.length);
  if(withoutCriteria)gaps.push(withoutCriteria+' 条已复核职位没有可逐项判断的资格条件');
  if(editorialKeywords)gaps.push(editorialKeywords+' 条已复核职位的编辑提示进入条件、原文或关键词');
  return {at,cohort,seedVersion,catalogVersion:graduate.catalogVersion,catalogAsOf:graduate.asOf,
    boardRows:roles.length,boardListed,boardOpen,boardRolling,boardUnknown,boardClassifiedListed:classified,boardWithoutReviewDate,
    listedByClassification:countByBasis,graduateVersionRows:atlasJobs.length,graduatePublished:published.length,
    graduateVisible:graduate.items.length,graduateEligible:eligible.length,graduateEligibleCareers:activeCareers,
    graduateUnknownCohort:graduate.items.filter(x=>!x.job.cohorts.length).length,
    priorityEligible:eligible.filter(x=>x.job.regionCodes.some(r=>area.has(r))).length,
    reviewedRows:reviewRows.length,withoutCriteria,editorialKeywords,overdue,statusDifferences,byCareer:metricsByCareer};
}

/** Replays the bundled board, its cumulative seed and graduate catalog without public network or personal data. */
export function auditJobs(at:string){
  const issues=new Set<string>(),gaps:string[]=[];
  try{
    const now=timestamp(at);
    if(!Number.isFinite(now))throw Error('审计时点必须是明确时区的有效时间');
    const metrics=measure(at,now,issues,gaps);
    return {issues:[...issues],gaps,metrics};
  }catch(error){
    issues.add(error instanceof Error?error.message:String(error));
    return {issues:[...issues],gaps,metrics:null};
  }
}
