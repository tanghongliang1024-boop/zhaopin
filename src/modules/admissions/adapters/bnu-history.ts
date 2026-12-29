import type {Fact} from '../domain/simulation.ts';

const majorName='生物科学类（含生物科学、生物技术<智慧育种>、生态学）';
const links=[
  ["bnu-beijing-2026-43-43-19", "bnu-beijing-2026-43", "湖南", "本科批", 638, 4156, "gkspecialscore20252644508", "https://admission.bnu.edu.cn/docs/2026-06/8e9445d1ceb74c4bb382afaba594f132.pdf"],
  ["bnu-beijing-2026-42-42-21", "bnu-beijing-2026-42", "湖北", "本科普通批", 626, 5869, "gkspecialscore20252629920", "https://admission.bnu.edu.cn/docs/2026-06/94fcc2f1ad5b4b818f1bf92a96ad409f.pdf"],
  ["bnu-beijing-2026-36-36-27", "bnu-beijing-2026-36", "江西", "本科", 617, 4350, "gkspecialscore20252304830", "https://admission.bnu.edu.cn/docs/2026-06/48d60a4544614196a2b7f252038d54c2.pdf"],
] as const;

export function bnuHistory(plans:readonly Fact[],year:number){
  const records:Fact[]=[];
  const sources:{id:string,title:string,url:string}[]=[];
  if(year===2025)for(const [id,origin,province,batch,minScore,minRank,ref,url] of links){
    const matches=plans.filter(p=>p.id===id);
    const p=matches[0];
    if(!p||matches.length!==1||p.sourceId!==origin||p.type!=='plan'||p.level!=='major'||p.year!==2026||
       p.schoolName!=='北京师范大学'||p.province!==province||p.category!=='物理类'||p.admissionType!=='普通类'||
       p.campus!=='北京校区'||p.batch!==batch||p.majorName!==majorName)continue;
    const sourceId=origin+'-biology-2025';
    sources.push({id:sourceId,title:'北京师范大学 · '+province+'招生计划及上年录取分数',url});
    records.push({id:ref,sourceId,referencePlanId:id,year,province,category:p.category,schoolName:p.schoolName,
      majorName,admissionType:'普通类',type:'admission',level:'major',minScore,minRank,
      historyNote:'北京校区 2025 年生物科学类历史参考，位次来自掌上高考。智慧育种为 2026 年计划标注。',
      sourceLocator:province+' / 第1页北京校区 / 生物科学类 / 2025 年最低分，掌上高考 '+ref});
  }
  return {records,sources};
}
