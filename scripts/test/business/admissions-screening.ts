import {schoolNameFilter} from '../../../src/modules/admissions/domain/school-query';
import type {AdmissionRecord} from '../../../src/modules/journey-match-v4/domain/admissions';

type School={code:string;name:string;ownership?:string};
export type PlanRow=AdmissionRecord & {planCount?:number|null;universityMajorCode?:string};
export type Reference=Pick<PlanRow,'year'|'province'|'groupCode'|'majorCode'|'schoolCode'|'educationLevel'|'admissionType'|'subjectRequirements'|'universityMajorCode'> & {
  code:string;majorName:string;category:string;batch:string;planCount:number;url:string;locator:string;
};
type Cell=Pick<School,'code'|'name'> & {province:string;year:number;plans:number;admissions:number};
type Bucket={cell:Cell;plans:PlanRow[];results:PlanRow[]};
const dimensions=['schoolCode','category','batch','groupCode','educationLevel','admissionType','majorCode','majorName'] as const;

// Exact published labels only. Discrepancies (including an absent field) need review.
// A group or school result is never a source for a major, capacity or zero plan.
function corresponds(plan:PlanRow,result:PlanRow){
  if(result.level==='group'&&!result.groupCode?.trim())return false;
  if(result.level==='major'&&!result.majorName?.trim())return false;
  return dimensions.every(key=>!result[key]?.trim()||plan[key]?.trim()===result[key]?.trim());
}

// Scope is explicit and independent of shard presence. Process one province at a time.
export function createPlanScreen(directory:readonly School[],provinces:readonly string[],years:readonly number[],references:readonly Reference[]){
  const schools=directory.map(({code,name})=>({code,name}));
  const codes=new Set(schools.map(s=>s.code));
  const pending=new Set(provinces);
  if(!schools.length||!pending.size||!years.length||pending.size!==provinces.length||
    new Set(years).size!==years.length||codes.size!==schools.length||schools.some(s=>!s.name||!/^\d{10}$/.test(s.code)))
    throw Error('招生初筛范围为空、重复或院校标识无效');
  if(references.some(r=>!codes.has(r.code)||!pending.has(r.province)||!years.includes(r.year)))
    throw Error('官网核对样本超出范围');
  const matchers=schools.map(s=>({school:s,matches:schoolNameFilter(s.name,directory,'link')}));
  // Ordinary link matches are equality or prefix checks. Run the complete
  // directory for sources that can link a differently named published unit.
  const byInitial=new Map<string,typeof matchers>();
  for(const matcher of matchers){
    const initial=matcher.school.name.charAt(0);
    const group=byInitial.get(initial)??[];
    group.push(matcher);
    byInitial.set(initial,group);
  }
  function candidates(r:PlanRow){
    const initial=r.schoolName?.charAt(0);
    if(!initial||'()（）'.includes(initial)||r.sourceId?.startsWith('national-hb2026-')||
       (r.type==='plan'&&/^\d{4}$/.test(r.schoolCode??'')))return matchers;
    return byInitial.get(initial)??[];
  }
  const observed:Cell[]=[],queue:(Cell & {unmatched:PlanRow[]})[]=[];
  const referenceGaps:{reference:Reference;candidates:PlanRow[]}[]=[];
  const unlinked:PlanRow[]=[],nonMajor:PlanRow[]=[];
  const planned=new Set<string>();
  let mappedPlans=0,mappedAdmissions=0,unlinkedPlans=0;
  function province(province:string,rows:PlanRow[]){
    if(!pending.delete(province))throw Error('生源地重复或超出范围 '+province);
    const cache=new Map<string,School|null>(),buckets=new Map<string,Bucket>();
    for(const r of rows){
      if(r.province!==province||!years.includes(r.year)||!['plan','admission'].includes(r.type))
        throw Error('分片记录超出招生初筛范围 '+r.id);
      // Include every field used by the production school matcher. Do not guess a parent school.
      const key=JSON.stringify([r.schoolName,r.schoolCode,r.year,r.type,r.sourceId,r.batch,r.round,r.category]);
      if(!cache.has(key)){
        const hits=candidates(r).filter(m=>m.matches(r.schoolName,r));
        cache.set(key,hits.length===1?hits[0]!.school:null);
      }
      const school=cache.get(key);
      if(!school){unlinked.push(r);if(r.type==='plan')unlinkedPlans++;continue;}
      const id=school.code+'-'+r.year;
      const bucket:Bucket=buckets.get(id)??{cell:{...school,province,year:r.year,plans:0,admissions:0},plans:[],results:[]};
      buckets.set(id,bucket);
      if(r.type==='plan'){
        if(r.level!=='major'||!r.majorName?.trim()){nonMajor.push(r);continue;}
        bucket.plans.push(r);planned.add(school.code);mappedPlans++;
      }else{bucket.results.push(r);mappedAdmissions++;}
    }
    for(const {cell,plans,results} of buckets.values()){
      cell.plans=plans.length;cell.admissions=results.length;
      observed.push(cell);
      const unmatched=results.filter(r=>!plans.some(p=>corresponds(p,r)));
      if(unmatched.length)queue.push({...cell,unmatched});
    }
    // Compare from the official side, including cells with no local admission or plan row.
    for(const ref of references.filter(r=>r.province===province)){
      const plans=buckets.get(ref.code+'-'+ref.year)?.plans??[];
      const candidates=plans.filter(p=>p.majorName===ref.majorName);
      const same=candidates.filter(p=>[...dimensions,'subjectRequirements' as const,'universityMajorCode' as const].every(k=>
        ref[k]===undefined||p[k]===ref[k]));
      if(same.length!==1||same[0]!.planCount!==ref.planCount)referenceGaps.push({reference:ref,candidates});
    }
  }
  function finish(){
    if(pending.size)throw Error('未扫描生源地 '+[...pending].join('、'));
    const noPlanSchools=schools.filter(s=>!planned.has(s.code));
    const missing=queue.filter(c=>!c.plans);
    const cells=schools.length*provinces.length*years.length;
    const blocked=!!(queue.length||referenceGaps.length||noPlanSchools.length||unlinked.length||nonMajor.length);
    const summary={
      status:blocked?'待补录核查':'待独立复核',blocked,cells,withoutRecords:cells-observed.length,
      noPlanSchools:noPlanSchools.length,resultsWithoutPlan:missing.length,
      partialSchools:new Set(missing.filter(c=>planned.has(c.code)).map(c=>c.code)).size,
      partialCells:queue.length-missing.length,mappedPlans,mappedAdmissions,unlinkedPlans,
      unlinkedAdmissions:unlinked.length-unlinkedPlans,nonMajorPlans:nonMajor.length,
      references:references.length,referenceGaps:referenceGaps.length
    };
    return {summary,scope:{schools,provinces,years},observed,noPlanSchools,queue,unlinked,nonMajor,references,referenceGaps};
  }
  return {province,finish};
}
