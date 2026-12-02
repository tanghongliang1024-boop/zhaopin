import type { CatalogReleaseV2, GrowthPhaseV2, TaskTemplateV2 } from '../../../contracts/growth-v2';
import { CATALOG } from './catalog';

const stages: {phase:GrowthPhaseV2;title:string;description:string;prefix:string}[] = [
  {phase:'foundation',title:'基础学习',description:'从课程和合成练习了解要求，记录自己做过什么与仍需帮助的地方。',prefix:'基础练习'},
  {phase:'project',title:'项目实践',description:'围绕明确问题完成可演示成果，写明个人贡献与可重复的验证步骤。',prefix:'项目实践'},
  {phase:'internship',title:'实习准备',description:'对照公开实习要求整理已有成果与不足，不把学习材料当作真实岗位邀请。',prefix:'实习准备'},
  {phase:'job-search',title:'求职准备',description:'选择具体招聘原文逐项核对，准备真实经历说明，未知条件留待核实。',prefix:'求职准备'},
];
const taskTemplates:TaskTemplateV2[]=stages.flatMap(stage=>CATALOG.careers.flatMap(career=>career.requirements.map(requirement=>({
  id:`${career.id}:${requirement.id}:${stage.phase}`,careerId:career.id,requirementId:requirement.id,
  phase:stage.phase,title:`${stage.prefix}：${requirement.title}`,priority:requirement.priority,
  description:stage.phase==='foundation'?requirement.description:stage.phase==='project'
    ?`将“${requirement.title}”应用于可控教学项目；说明问题、自己承担的部分与验证结果。${career.id==='electrical-automation'?'仅用教学仿真或经机构许可的实验；不要求带电作业。':''}`
    :stage.phase==='internship'?`找一份目标地区的公开实习说明，对照“${requirement.title}”整理可展示的材料，标注尚未核实的条件。`
    :`对照一个具体招聘岗位说明“${requirement.title}”相关真实经历，准备可复核的过程记录；条件不明确时先询问招聘方。`,
  source:requirement.source,...(requirement.appliesTo?{appliesTo:requirement.appliesTo}:{}),
}))));
function release(version:string,publishedAt:string,templates:TaskTemplateV2[]):CatalogReleaseV2 {
  return {schemaVersion:2,version,engineVersion:'growth-rules-2.0.0',status:'published',publishedAt,
    catalog:{...CATALOG,version},taskTemplates:templates,
    paths:stages.map(stage=>({phase:stage.phase,title:stage.title,description:stage.description,templateIds:templates.filter(t=>t.phase===stage.phase).map(t=>t.id)}))};
}
/** Curricular sources support topics; stage sequencing and wording are product guidance. */
export const GROWTH_CATALOG_RELEASES_V2:readonly CatalogReleaseV2[]=[
  release('growth-2026-12-v2.0','2026-12-02T08:00:00Z',taskTemplates),
  release('growth-2026-12-v2.1','2026-12-02T08:01:00Z',taskTemplates.map(template=>template.phase==='project'
    ?{...template,description:template.description+' 成果记录需分别填写个人贡献、验证方法；材料完整也不表示通过第三方认证。'}:{...template})),
];
export const GROWTH_CATALOG_V2=GROWTH_CATALOG_RELEASES_V2[1]!;
