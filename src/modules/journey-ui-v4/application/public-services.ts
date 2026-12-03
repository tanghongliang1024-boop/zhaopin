import {queryJobs,assessRequirements,type Query,type Result,type Facts} from '../../graduation';
import {deriveMatch,loadAdmissionOptions,extractJobKeywords} from '../../journey-match-v4';
import type {Atlas} from '../contracts';
import type {JobOption,PublicReads} from '../web/controller';
const opening:Record<string,string>={open:'报名期内',closed:'已截止',withdrawn:'已撤岗',upcoming:'尚未开始',unknown:'报名状态待核实'};
export function publicReads(atlas:Atlas,query:(input:Query)=>Result=queryJobs):PublicReads{
  return {
    admissions:input=>loadAdmissionOptions(input),
    match(option,draft){
      const m=atlas.majors.find(x=>x.name===option.majorName&&x.level===('专科'===option.level?'college':option.level.includes('职业本科')?'vocational-bachelor':'bachelor'));
      const mapping=m?atlas.exploreMajor(m.level,m.code):null;
      const aligned=mapping?.matches.find(x=>draft.careerIds.includes(x.careerId));
      const source=atlas.sources.find(x=>x.kind==='city'&&x.regionCode===draft.region&&draft.careerIds.includes(x.careerId));
      const clearSubjects=!draft.constraints&&option.qualification==='eligible';
      const gate=option.qualification==='eligible'?'met':option.qualification==='ineligible'?'unmet':'unknown';
      const level=aligned&&mapping?.state==='direct'?'direct':aligned?'related':'unknown';
      return deriveMatch({stage:'admissions',weights:draft.weights,careerSelected:draft.careerIds.length>0,careerAlignment:level,
        citySelected:!!draft.region,cityEvidence:source?.sourceUrl??'',programAlignment:aligned?'direct':'unknown',programEvidence:aligned?.reason??'',programSource:aligned?.sourceUrl??'',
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
