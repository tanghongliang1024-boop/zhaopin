import {
  atlasVersion, careers, cities, exploreMajor, majors, pilotSources,
  type AtlasCareer, type PilotSource, type Phase
} from '../../../src/modules/career-atlas-v4';
import {studyMatch} from '../../../src/modules/journey-ui-v4/application/stage-matching';
import type {Atlas, Entry, Workspace} from '../../../src/modules/journey-ui-v4/contracts';

const phases:readonly Phase[]=['foundation','project','internship','job'];
const aiPlaceholder='可整理学习材料；本职业专项 AI 应用待核对。';
const onsitePlaceholder='现场责任和授权按具体岗位核实。';
const electric='electrical-automation';
const teacher='school-teacher';
const scope='在校准备度合成回放：默认阶段权重、基础学习任务已完成并有本人材料，使用目录可核对的院校专业及城市。结果只衡量当前资料能否形成四项总分。';

function replay(atlas:Atlas,career:AtlasCareer,school:PilotSource|undefined,city:PilotSource|undefined) {
  const major=majors.find(m=>m.code===school?.majorCode);
  const term={careerId:career.id,term:'合成学期',directionId:''};
  const profile:Entry={id:'profile',version:1,data:{...term,phase:'foundation',region:city?.regionCode??'',
    major:major?.code??'',school:school?.school??'',education:major?.level??''}};
  const tasks=career.tasks.filter(t=>t.phase==='foundation');
  const work:Workspace={revision:1,roles:[],consents:{},opportunities:[],notifications:[],records:{
    plan:tasks.map(t=>({id:t.id,version:1,data:{...term,taskId:t.id,status:'done'}})),
    evidence:tasks.map(t=>({id:'evidence-'+t.id,version:1,data:{...term,taskId:t.id,title:'合成成果',contribution:'本人完成规定动作'}}))
  }};
  return studyMatch(atlas,work,profile,'2026-12-12',{admissions:null,study:null,career:null},{mode:'stage'}).score;
}

export function auditStudy(paths:readonly AtlasCareer[]=careers,sources:readonly PilotSource[]=pilotSources) {
  const issues:string[]=[],gaps:string[]=[];
  const referenced=sources.filter(s=>s.sourceUrl.trim()&&s.excerpt.trim());
  const atlas:Atlas={version:atlasVersion,careers:paths,cities,exploreMajor,majors,sources:referenced};
  const scorableCareers:string[]=[];
  let completePaths=0,tasks=0,electricalPilotScore:number|null=null;
  for(const path of paths){
    tasks+=path.tasks.length;
    const missing=phases.filter(phase=>!path.tasks.some(t=>t.phase===phase&&t.action.trim()&&t.deliverable.trim()));
    if(missing.length||!path.evidence.trim())issues.push(path.id+' 缺少学生可展示的成果或阶段行动与交付物：'+missing.join('、'));
    else completePaths++;

    const schools=referenced.filter(s=>s.careerId===path.id&&s.kind==='school');
    const regions=referenced.filter(s=>s.careerId===path.id&&s.kind==='city');
    // Try every available source pairing so a newly added, incomplete row cannot mask a valid one.
    const scores=(schools.length?schools:[undefined]).flatMap(school=>
      (regions.length?regions:[undefined]).map(region=>{
        const score=replay(atlas,path,school,region);
        if(path.id===electric&&school?.school==='湖南机电职业技术学院'&&school.majorCode==='460306'&&region?.regionCode==='430100')
          electricalPilotScore=score;
        return score;
      })
    );
    if(scores.some(score=>score!==null))scorableCareers.push(path.id);
  }
  if(electricalPilotScore===null)issues.push('电气自动化长沙试点缺失可回放的院校专业、城市依据或任务。');
  if(!referenced.some(s=>s.careerId===teacher&&s.kind==='school'&&s.school==='湖南师范大学'&&s.majorCode==='050101'))
    issues.push('中小学教师试点缺失湖南师范大学汉语言文学专业依据。');
  const genericAi=paths.filter(c=>!c.aiSupport.trim()||c.aiSupport===aiPlaceholder).length;
  const genericOnsite=paths.filter(c=>!c.onsite.trim()||c.onsite===onsitePlaceholder).length;
  if(scorableCareers.length<paths.length)gaps.push('默认权重在校总分可回放 '+scorableCareers.length+'/'+paths.length+' 个职业；其余保留分项及待核实提示。');
  if(genericAi)gaps.push(genericAi+' 个职业的专项 AI 影响说明待补。');
  if(genericOnsite)gaps.push(genericOnsite+' 个职业的现场责任或授权说明待补。');
  return {issues,gaps,metrics:{scope,careers:paths.length,completePaths,tasks,scorableCareers,electricalPilotScore,genericAi,genericOnsite}};
}
