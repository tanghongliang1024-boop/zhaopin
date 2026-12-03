import {queryJobs,assessRequirements,type Query,type Result,type Facts} from '../../graduation';
import {deriveMatch,loadAdmissionOptions,extractJobKeywords} from '../../journey-match-v4';
import type {Atlas} from '../contracts';
import type {JobOption,PublicReads} from '../contracts';
const opening:Record<string,string>={open:'报名期内',closed:'已截止',withdrawn:'已撤岗',upcoming:'尚未开始',unknown:'报名状态待核实'};
export function publicReads(atlas:Atlas,query:(input:Query)=>Result=queryJobs):PublicReads{
  return {
    admissions:input=>loadAdmissionOptions(input),
    match(option,draft){
      const m=option.educationLevel?atlas.majors.find(x=>x.level===option.educationLevel&&(option.majorCode?x.code===option.majorCode:x.name===option.majorName)):undefined;
      const mapping=m?atlas.exploreMajor(m.level,m.code):null;
      const aligned=mapping?.matches.find(x=>x.careerId===draft.scoreCareer);
      const reference=atlas.sources.find(x=>x.kind==='school'&&x.school===option.schoolName&&m?.code===x.majorCode&&x.careerId===draft.scoreCareer);
      const entryMonth=draft.input.year+'-09';
      const cert=atlas.sources.find(x=>x.kind==='certificate'&&x.careerId===draft.scoreCareer&&x.school===option.schoolName&&m?.code===x.majorCode&&x.validFrom&&x.validThrough&&x.validFrom<=entryMonth&&x.validThrough>=entryMonth);
      const source=atlas.sources.find(x=>x.kind==='city'&&x.regionCode===draft.region&&x.careerId===draft.scoreCareer);
      const clearSubjects=!draft.constraints&&option.qualification==='eligible';
      const gate=option.qualification==='eligible'?'met':option.qualification==='ineligible'?'unmet':'unknown';
      const level=aligned?.kind==='direct'?'direct':aligned?.kind==='related'?'related':'unknown';
      return deriveMatch({stage:'admissions',weights:draft.weights,careerSelected:!!draft.scoreCareer,careerAlignment:level,
        citySelected:!!draft.region,cityEvidence:source?.sourceUrl??'',programAlignment:cert?'certified':reference?'direct':'unknown',programEvidence:cert?.excerpt??reference?.excerpt??'',programSource:cert?.sourceUrl??reference?.sourceUrl??'',
        risk:gate==='unmet'?'conflict':clearSubjects?'clear':'unknown',riskEvidence:gate==='unmet'||clearSubjects?option.sourceUrl:'',careerSource:aligned?.sourceUrl??'',
        gates:[{label:'公告选科要求',state:gate,source:option.sourceUrl}]});
    },
    jobs(careerId,region,cohort,at){
      const result=query({careerId,...(region?{regionCode:region}:{}),cohort,at});
      const items:JobOption[]=result.items.map(({job,status})=>({
        id:job.id,batch:job.batch,version:job.version,title:job.title,company:job.company,location:job.location,
        sourceUrl:job.sourceUrl,salary:job.salary,shift:job.shift,major:job.major,certificate:job.certificate,status:opening[status]??'待核实',quotes:job.requirements.map(r=>r.quote),careerId,
        inputs:job.requirements.flatMap(req=>req.conditions.map(cond=>({key:cond.key,value:cond.value,label:req.quote}))),
        checks:(facts:Facts)=>assessRequirements(job.requirements,facts).items.map(i=>({label:i.requirement.quote,status:i.label,detail:i.detail})),
        keywords:extractJobKeywords(job.requirements.map(r=>({id:r.id,quote:r.quote,source:job.sourceUrl})),[])
      }));
      return {items,coverage:result.coverage,reason:result.coverageReason};
    }
  };
}
