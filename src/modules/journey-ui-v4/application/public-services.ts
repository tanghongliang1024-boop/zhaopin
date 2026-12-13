import {queryJobs,jobWithSourceTerms,requirementOrigin,hasSource,type Query,type Result,type Facts} from '../../graduation';
import {compareCities,profileEvidence,scoreCandidate,type MatchInput,type MarketPosting,loadAdmissionOptions,extractJobKeywords} from '../../journey-match-v4';
import type {AcademicDraft,AdmissionOption,Atlas,Services} from '../contracts';
import type {JobOption,PublicReads} from '../contracts';
import {recruitmentRule} from '../../career-atlas-v4';
const opening:Record<string,string>={open:'报名期内',closed:'已截止',withdrawn:'已撤岗',upcoming:'尚未开始',unknown:'报名状态待核实'};
type AdmissionEvidence=(option:AdmissionOption,draft:AcademicDraft)=>MatchInput['evidence'];
function catalogEvidence(atlas:Atlas,option:AdmissionOption,draft:AcademicDraft){
  const programs=option.educationLevel&&option.level==='major'&&option.sourceUrl?atlas.majors.filter(x=>{
    if(x.level!==option.educationLevel)return false;
    if(option.catalogMajorCode&&option.catalogSourceUrl&&option.nationalSourceUrl)return x.code===option.catalogMajorCode;
    return x.name===option.majorName&&(!option.majorCode||x.code===option.majorCode);
  }):[];
  const m=programs.length===1?programs[0]:undefined;
  const mapping=m?atlas.exploreMajor(m.level,m.code):null;
  const aligned=mapping?.matches.find(x=>x.careerId===draft.scoreCareer);
  const reference=atlas.sources.find(x=>x.kind==='school'&&x.school===option.schoolName&&m?.code===x.majorCode&&x.careerId===draft.scoreCareer);
  const entryMonth=draft.input.year+'-09';
  const cert=atlas.sources.find(x=>x.kind==='certificate'&&x.careerId===draft.scoreCareer&&x.school===option.schoolName&&m?.code===x.majorCode&&x.validFrom&&x.validThrough&&x.validFrom<=entryMonth&&x.validThrough>=entryMonth);
  const source=atlas.sources.find(x=>x.kind==='city'&&x.regionCode===draft.region&&x.careerId===draft.scoreCareer);
  const clearSubjects=!draft.constraints&&option.qualification==='eligible';
  const gate=option.qualification==='eligible'?'met':option.qualification==='ineligible'?'unmet':'unknown';
  const level=aligned?.kind==='direct'?'direct':aligned?.kind==='related'?'related':'unknown';
  return profileEvidence({careerSelected:!!draft.scoreCareer,careerAlignment:level,
    citySelected:!!draft.region,cityEvidence:source?.sourceUrl??'',programAlignment:cert?'certified':reference?'direct':'unknown',programEvidence:cert?.excerpt??reference?.excerpt??'',programSource:cert?.sourceUrl??reference?.sourceUrl??'',
    risk:gate==='unmet'?'conflict':clearSubjects?'clear':'unknown',riskEvidence:gate==='unmet'||clearSubjects?option.sourceUrl:'',careerSource:aligned?.sourceUrl??''});
}

// All inputs are observations. A data source cannot supply the total or override eligibility.
export function publicReads(atlas:Atlas,query:(input:Query)=>Result=queryJobs,
  evidence:AdmissionEvidence=(option,draft)=>catalogEvidence(atlas,option,draft)):PublicReads{
  return {
    admissions:input=>loadAdmissionOptions(input),
    match(option,draft){
      const state=option.qualification==='eligible'?'met':option.qualification==='ineligible'?'unmet':'unknown';
      const details=evidence(option,draft);
      const result=scoreCandidate({weights:draft.weights,evidence:details,
        gates:[{label:'公告选科要求',state,source:option.sourceUrl}]});
      return {...result,details:{P:[...details.P],C:[...details.C],S:[...details.S],R:[...details.R]}};
    },
    jobs(careerId,region,cohort,at){
      const result=query({careerId,...(region?{regionCode:region}:{}),cohort,at});
      const items:JobOption[]=result.items.map(({job:raw,status})=>{
        const job=jobWithSourceTerms(raw),rule=recruitmentRule(job,atlas.sources);
        const originals=hasSource(job.sourceUrl)?job.requirements.filter(r=>requirementOrigin(r)==='source'):[];
        return {
        ...(status==='unknown'&&job.timingEvidence?{timingEvidence:job.timingEvidence}:{}),
        ...(rule.basis?{recruitmentBasis:rule.basis}:{}),
        ...(job.reviewNote?{reviewNote:job.reviewNote}:{}),
        id:job.id,batch:job.batch,version:job.version,title:job.title,company:job.company,location:job.location,
        regionCodes:job.regionCodes,sourceUrl:job.sourceUrl,salary:job.salary,shift:job.shift,major:job.major,certificate:job.certificate,status:opening[status]??'待核实',quotes:originals.map(r=>r.quote),careerId,
        inputs:job.requirements.flatMap(req=>req.conditions.map(cond=>({key:cond.key,value:cond.value,label:req.quote}))),
        checks:(facts:Facts)=>rule.assess(facts).items.map(i=>({label:i.requirement.quote,status:i.label,detail:i.detail,priority:i.requirement.priority,when:i.requirement.when,keys:i.requirement.conditions.map(c=>c.key)})),
        keywords:extractJobKeywords(originals.map(r=>({id:r.id,quote:r.quote,source:job.sourceUrl})),[])
        };
      });
      return {items,coverage:result.coverage,reason:result.coverageReason};
    }
  };
}

type MarketScope=Pick<Query,'careerId'|'cohort'|'at'>;
export function publicMarket(postings:(scope:MarketScope)=>readonly MarketPosting[],
  query:(scope:Query)=>Result):NonNullable<Services['market']>{
  return (careerId,cohort,at,regions)=>{
    const scope={careerId,cohort,at};
    const market=compareCities(postings(scope),{careerId,cohort,at,cities:regions,payBasis:'before-tax',period:'month',currency:'CNY'});
    const cities=market.cities.map(row=>{
      const local=query({...scope,regionCode:row.cityCode});
      return {...row,code:row.cityCode,coverage:local.coverage,observedOpen:local.openCount,
        sourceUrls:local.coverageSources,asOf:local.lastCheckedAt,reason:local.coverageReason,searchUrl:local.searchUrl};
    });
    // Current openings and rolling samples have different time scopes. Keep
    // postings without known workplaces in the national opening count only.
    const national=query(scope);
    return {cities,uniqueOpen:national.openCount,windowDays:market.windowDays,asOf:at};
  };
}
