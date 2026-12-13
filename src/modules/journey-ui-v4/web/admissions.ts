import {decisionHistory} from './decision-history';
import {downloadChoiceComparison} from './comparison-csv';
import {stageWeights,rankCandidates,type Mode} from '../../journey-match-v4';
import {entries,latest,value,type Fields} from '../contracts';
import {careerOptions,educationOptions,regionOptions} from './explore';
import {btn,check,esc,facts,field,grid,item,link,note,panel,save,select,str,strings} from './html';
import type {AcademicDraft,AdmissionOption,Screen} from './controller';
const modes:[string,string][]=[['stage','高三预设'],['career','职业优先'],['city','城市优先'],['balanced','均衡'],['custom','自定义']];
const factors=['P','C','S','R'] as const;
const names={P:'职业',C:'城市',S:'院校专业',R:'风险修正'};
export function admissionsScreen():Screen{
  let warningId='',warningUnit='',warningText='',draft:AcademicDraft|undefined,options:readonly AdmissionOption[]=[],picks:string[]=[],searched=false,ticket=0,mode='stage',reuse:Fields|undefined;
  return {
    clear(){warningId='';warningUnit='';warningText='';draft=undefined;options=[];picks=[];searched=false;ticket++;mode='stage';reuse=undefined;},
    render(c){
      const w=c.work.admissions,decisions=entries(w,'decision');
      const selected=draft?.careerIds??(Array.isArray(reuse?.careerIds)?reuse.careerIds.map(String):[c.view.careerId]);
      const choiceOpts:[string,string][]=[['','未选择'],...careerOptions(c.svc.atlas)];
      const weights=draft?.weights??(mode==='stage'?c.policy.admissions?.weights:undefined)??stageWeights('admissions',mode==='custom'?'stage':mode as Mode);
      const selectedCards=options.filter(o=>picks.includes(o.id));
      const scored=options.map(option=>{const match=draft&&c.svc.match?.(option,draft);return {id:option.id,option,score:match?.score??null,qualification:match?.qualification??option.qualification};});
      const ranked=rankCandidates(scored);
      const tied=new Set(ranked.ranked.filter(r=>r.tied).map(r=>r.id));
      const card=(o:AdmissionOption)=>{
        const match=draft&&c.svc.match?.(o,draft);
        const lines=o.history?.filter(h=>o.band.years.includes(h.year)).map(h=>
          '<p>'+esc(h.year+' 年参考位次 '+(h.referenceRank??'待核实')+'，本人同口径位次 '+(h.studentRank??'待补'))+
          ' '+link(h.source,'核对 '+h.year+' 年录取依据')+'</p>').join('');
        const history=lines?'<details><summary>核对历史参考线</summary>'+lines+note('仅供历史比较，不能预测录取结果。')+'</details>':'';
        return item(o.schoolName+' · '+o.majorName,(tied.has(o.id)?note('并列'): '')+(o.qualification!=='eligible'||o.band.hits===null?btn('查看该单位的报考风险','ad-warning',o.id):'')+(warningUnit===o.id?note(warningText):'')+facts([['招生条件',o.qualification==='eligible'?'可核对报名':o.qualification==='ineligible'?'明确不符':'待核实'],['选科',o.subjectRequirements||'待核实'],['历史分层',o.band.label],['比较年份',o.band.years.join('、')||'资料不足'],['命中年份',o.band.hits===null?'无法核对':o.band.hitYears?.join('、')||(o.band.hits===0?'无命中年份':'待核对')],['就业适配',match?.score??'资料不足，暂无总分']])+note(o.reason)+history+(match?'<details><summary>查看分项与权重</summary>'+facts(factors.map(k=>[names[k]+' · '+draft!.weights[k]+'%',match.factors[k]??'待补资料']))+Object.entries(match.details??{}).flatMap(([k,items])=>items.map(v=>'<p>'+esc(k+' · '+v.label+'　'+(v.points??'待核实'))+' '+link(v.source,'核查分项依据')+'</p>')).join('')+note(match.gaps.join('、'))+(match.factors.C==null?note('缺少与所选职业和城市对应的产业或岗位依据。薪资缺少同口径样本、政策缺少适用条件或来源时，不据此补分。'):'')+note(match.ruleVersion)+'</details>':'')+(o.majorCode?facts([['计划原专业号',o.majorCode]]):'')+(o.catalogMajorCode?facts([['对应目录专业代码',o.catalogMajorCode]])+link(o.catalogSourceUrl??'','核对学校培养方案')+' '+link(o.nationalSourceUrl??'','核对教育部目录')+' ':'')+link(o.sourceUrl,'查看招生原文')+' '+(o.qualification==='ineligible'?'':btn(picks.includes(o.id)?'移出方案比较':'加入方案比较','pick-option',o.id)));
      };
      const query=panel('志愿方案', '<form data-form="ad-search">'+note('专业关键词会同时查找专业名称、代码和备注。大类备注提及某个专业时，请核对是否单列招生。院校和专业至少填一项。只填学校全名可查该校在所选省份、年份和科类下的各专业。综合评价、中外合作等条件按原表显示。')+grid(
        field('province','生源省份',draft?.input.province??reuse?.province??'','text',true)+field('year','招生年份',draft?.input.year??Math.max(c.svc.now().getFullYear(),Number(reuse?.year??0)+1),'number',true)+field('subjectGroup','科类或首选科目',draft?.input.subjectGroup??String((reuse?.scheme as Fields|undefined)?.subjectGroup??''),'text',true)+field('subjects','已选科目（用顿号分隔）',draft?.subjectsText??(Array.isArray(reuse?.subjects)?reuse.subjects.join('、'):''))+field('rank','当年本人位次',draft?.input.studentRank??'','number')+
        select('education','拟读学历',educationOptions,draft?.education??String(reuse?.education??'bachelor'))+field('major','想查询的招生专业',draft?.input.majorQuery??reuse?.major??'')+field('school','院校名称（选填）',draft?.input.school??'')+
        [0,1,2].map(i=>select('career'+i,'意向职业 '+(i+1),choiceOpts,selected[i]??'',i===0)).join('')+
        select('primary','本人首选职业（选填）',choiceOpts,draft?.primaryCareer??String(reuse?.primaryCareer??''))+select('scoreCareer','本次评分所用职业',[['','用本人首选，其次用所列第一个目标'],...careerOptions(c.svc.atlas)],draft?.scoreCareer??'')+select('region','意向就业城市',[['','暂未确定'],...regionOptions(c.svc.atlas)],draft?.region??String(reuse?.region??c.view.region))+field('constraints','排除条件与学制学费要求',draft?.constraints??String(reuse?.constraints??'')))+
        '<details><summary>历年可比位次与偏好权重</summary>'+note('阶段预设版本　'+(draft?.policyVersion??c.policy.admissions?.ruleVersion??'v4.0-2026-12'))+note('填写本人已核对的同口径历史位次。缺少可比依据时显示无法分层。')+
        grid([1,2,3].map(n=>field('rankYear'+n,'前 '+n+' 年同口径位次',draft?.input.rankByYear?.[(draft.input.year??0)-n]??'','number')).join('')+select('weight-mode','评分权重模式',modes,mode)+factors.map(k=>field(k,names[k]+'权重（仅自定义时采用）',weights[k],'number')).join(''))+'</details>'+save('查询并比较方案')+'</form>'+
        (searched?options.length?[['可推荐单位',ranked.ranked],['就业适配资料不足',ranked.unranked.filter(x=>x.qualification==='eligible')],['招生条件待核实',ranked.unranked.filter(x=>x.qualification==='unknown')],['条件不符',ranked.unranked.filter(x=>x.qualification==='ineligible')]].map(group=>{const title=group[0] as string,rows=group[1] as typeof scored;return rows.length?'<section aria-label="'+title+'"><h2>'+title+'</h2><div class="cards">'+rows.map(x=>card(x.option)).join('')+'</div></section>':'';}).join(''):note('当前条件未查到可核对的招生单位。可调整省份、科类或专业，或查看既有志愿草稿。'):'')+
        '<a href="./index.html#admissions/plans">打开已有志愿草稿、排序和 CSV 导出</a>');
      const compare=selectedCards.length?panel('已选方案比较',btn('导出当前比较 CSV','export-comparison')+'<div class="cards">'+selectedCards.map(o=>item(o.schoolName,facts([['专业',o.majorName],['历史分层',o.band.label],['就业城市',c.svc.atlas.cities.find(x=>x.code===draft?.region)?.name??'待定'],['限制',draft?.constraints||'未填'],['资料出处',o.reason]])+link(o.sourceUrl,'核对方案原文'))).join('')+'</div>'+(c.owner?'<form data-form="ad-freeze">'+select('chosen','确认采用的单位',selectedCards.map(o=>[o.id,o.schoolName+' · '+o.majorName]))+field('reason','本次选择或放弃其他方案的理由','','text',true)+(warningId&&warningUnit?check('risk-change','本次选择调整了我刚查看风险提示的原方案'):'')+save('确认并保存决策快照')+'</form>':c.askLogin())):'';
      const records=panel('决策历史',c.owner?(decisions.length?decisions.map(r=>item('版本 '+r.version+' · '+(r.hidden?'已隐藏':value(r,'major')||'志愿决定'),(r.hidden?'':decisionHistory(r.data))+
          btn(r.hidden?'恢复显示':'隐藏此快照',r.hidden?'decision-show':'decision-hide',JSON.stringify([r.id,r.version]))+' '+btn('复制为新年度草稿','decision-copy',JSON.stringify([r.id,r.version])))).join(''):note('尚无已确认的决策快照。')):c.askLogin());
      const admission=panel('录取登记',c.owner?'<form data-form="admission-confirm">'+grid(field('school','实际录取院校','','text',true)+field('major','实际录取专业','','text',true)+select('education','录取学历',[['college','高职专科'],['bachelor','普通本科'],['vocational-bachelor','职业本科'],['master','硕士'],['doctor','博士']])+field('entryMonth','实际入学年月','','month',true)+field('graduationMonth','预计毕业年月','','month')+select('decisionId','关联本人志愿决定',[['','独立登记'],...latest(w,'decision').filter(e=>!e.hidden).map(e=>[e.id,'版本 '+e.version+' · '+value(e,'major')] as [string,string])]))+save('确认实际录取')+'</form>'+latest(w,'admission').map(r=>note(value(r,'school')+' · '+value(r,'major')+' · '+value(r,'entryMonth'))).join(''):c.askLogin());
      return (c.features.recommendations?query+compare:panel('志愿推荐',note('推荐暂时停用，仍可登记录取、查阅历史或打开已有志愿草稿。')+'<a href="./index.html#admissions/plans">查看志愿草稿</a>'))+admission+records;
    },
    async submit(c,k,f){
      if(['ad-search','ad-freeze'].includes(k)&&!c.features.recommendations)throw Error('推荐已暂停。');
      if(k==='ad-search'){
        if(!str(f,'school')&&!str(f,'major'))throw Error('请至少填写院校名称或招生专业。');
        const primary=str(f,'primary'),careerIds=[0,1,2].map(i=>str(f,'career'+i)).filter(Boolean);
        if(new Set(careerIds).size!==careerIds.length||primary&&!careerIds.includes(primary))throw Error('请核对职业目标。首选职业须来自已选目标，各目标不能重复。');
        const scoreCareer=str(f,'scoreCareer')||primary||careerIds[0]!;if(!careerIds.includes(scoreCareer))throw Error('评分职业必须来自本次已选职业目标。');
        mode=str(f,'weight-mode');
        const weights=mode==='custom'?{P:Number(str(f,'P')),C:Number(str(f,'C')),S:Number(str(f,'S')),R:Number(str(f,'R'))}:(mode==='stage'?c.policy.admissions?.weights:undefined)??stageWeights('admissions',mode as Mode);
        if(Object.values(weights).some(x=>x<0||!Number.isFinite(x))||Object.values(weights).reduce((a,b)=>a+b,0)!==100)throw Error('四项权重须非负且合计 100%。');
        const year=Number(str(f,'year')),rankByYear:Record<number,number>={};for(const n of [1,2,3])if(str(f,'rankYear'+n))rankByYear[year-n]=Number(str(f,'rankYear'+n));
        const subjectsText=str(f,'subjects');
        draft={careerIds,primaryCareer:primary,scoreCareer,region:str(f,'region'),policyVersion:mode==='stage'&&c.policy.admissions?c.policy.admissions.ruleVersion:'v4.0-2026-12',education:str(f,'education') as AcademicDraft['education'],mode,weights,subjectsText,constraints:str(f,'constraints'),input:{year,province:str(f,'province'),subjectGroup:str(f,'subjectGroup'),majorQuery:str(f,'major'),studentRank:str(f,'rank')?Number(str(f,'rank')):null,subjects:subjectsText.split(/[、,，\s]+/).filter(Boolean),rankByYear,school:str(f,'school')}};
        const generation=++ticket; options=[];picks=[];searched=false;c.say('正在查询招生资料…');
        const results=await c.svc.admissions(draft.input);if(generation!==ticket)return;
        options=results;searched=true;c.say('招生资料查询完成。');c.render();
      }else if(k==='ad-freeze'&&draft){
        const row=options.find(o=>o.id===str(f,'chosen'));if(!row||!picks.includes(row.id))throw Error('请重新选择拟确认的方案。');
        const scored=c.svc.match?.(row,draft);const sources=[...new Set([row.sourceUrl,...Object.values(scored?.details??{}).flatMap(items=>items.map(i=>i.source)).filter(Boolean)])];
        const snapshot={school:row.schoolName,major:row.majorName,majorCode:row.majorCode??null,catalogMajorCode:row.catalogMajorCode??null,educationLevel:row.educationLevel??null,catalogSourceUrl:row.catalogSourceUrl??null,nationalSourceUrl:row.nationalSourceUrl??null,sourceUrl:row.sourceUrl,band:{label:row.band.label,years:row.band.years,hits:row.band.hits,hitYears:row.band.hitYears??[]},history:row.history?.map(h=>({...h}))??[],qualification:row.qualification,unit:row.id,year:draft.input.year,costConstraints:draft.constraints,scoreCareer:draft.scoreCareer,studentRank:draft.input.studentRank,rankByYear:{...draft.input.rankByYear},subjectGroup:draft.input.subjectGroup,compared:options.filter(o=>picks.includes(o.id)).map(o=>({unit:o.id,school:o.schoolName,major:o.majorName,source:o.sourceUrl,band:o.band.label,score:c.svc.match?.(o,draft!).score??null})),evidence:scored?.details??{},gaps:scored?.gaps??[]};
        const decisionId=c.svc.id();const didSave=await c.write('admissions',{type:'decision.save',id:decisionId,data:{school:row.schoolName,year:draft.input.year,education:draft.education,sources,scores:{total:scored?.score??null,...scored?.factors},preferences:{mode:draft.mode},constraints:draft.constraints,careerIds:draft.careerIds,primaryCareer:draft.primaryCareer,region:draft.region,major:row.majorName,province:draft.input.province,rank:draft.input.studentRank,subjects:draft.input.subjects??[],weights:draft.weights,rulesVersion:draft.policyVersion,scheme:snapshot,reason:str(f,'reason'),catalogVersion:c.svc.atlas.version,scoreVersion:scored?.ruleVersion??'待核实'}});
        if(didSave&&str(f,'risk-change')&&warningId&&warningUnit&&warningUnit!==row.id)await c.write('admissions',{type:'choice.change',id:c.svc.id(),data:{objectId:warningUnit,context:'admissions',warningId,replacementId:row.id}});
      }else if(k==='admission-confirm'){const data=Object.fromEntries(['school','major','education','entryMonth','graduationMonth','decisionId'].map(key=>[key,str(f,key)]).filter(pair=>pair[1]));const id='admission:'+str(f,'entryMonth');const prior=latest(c.work.admissions,'admission').find(e=>e.id===id);if(prior&&Object.entries(data).every(([key,v])=>prior.data[key]===v)){c.say('此录取信息已经确认。');return;}await c.write('admissions',{type:'admission.confirm',id,data:{...data,...(data.graduationMonth?{cohort:Number(data.graduationMonth.slice(0,4))}:{})}});}
    },
    async click(c,k,id){
      if(k==='export-comparison'&&draft){const d=draft,now=c.svc.now().toISOString();const rows=options.filter(o=>picks.includes(o.id)).map(o=>{const m=c.svc.match?.(o,d);return [o.schoolName,o.majorName,o.band.label,o.band.hits??'未知',o.band.hitYears?.join('、')||'未知',o.qualification,d.scoreCareer,d.region,m?.score??'资料不足',...factors.map(f=>m?.factors[f]??'资料不足'),factors.map(f=>f+' '+d.weights[f]+'%').join(' / '),m?.gaps.join('、')||'无附加说明',o.sourceUrl,o.majorCode??'',o.catalogMajorCode??'',o.catalogSourceUrl??'',o.nationalSourceUrl??'',...[d.policyVersion,now,'历史资料仅供参考，由招生机构确定参加与录取条件。']];});downloadChoiceComparison([['院校','专业','历史分层','历史命中数','命中年份','资格状态','评分职业','意向城市','就业适配','职业项','城市项','院校专业项','风险项','权重','未知与限制','招生来源','计划原专业号','对应目录专业代码','学校培养方案','教育部目录','采用版本','导出时间','说明'],...rows]);return;}
      if(k==='ad-warning'){const row=options.find(o=>o.id===id);if(!row)return;warningUnit=id;warningText=row.reason+'。历史分层：'+row.band.label+'，请核对原文和可比年份。';warningId='';c.render();if(c.owner&&c.work.admissions){const wid=c.svc.id();if(await c.write('admissions',{type:'warning.seen',id:wid,data:{objectId:id,context:'admissions',category:'admission-eligibility',ruleVersion:draft?.policyVersion??'v4.0-2026-12'}})){warningId=wid;c.render();}}return;}
      if(k==='pick-option'){if(picks.includes(id))picks=picks.filter(x=>x!==id);else if(picks.length>=2)throw Error('最多同时比较两份方案。');else picks.push(id);c.render();}
      if(k==='decision-hide'||k==='decision-show'){const [key,version]=JSON.parse(id) as [string,number];await c.write('admissions',{type:k==='decision-hide'?'decision.hide':'decision.show',id:key,data:{version}});}
      if(k==='decision-copy'){const [key,v]=JSON.parse(id) as [string,number];reuse=entries(c.work.admissions,'decision').find(e=>e.id===key&&e.version===v)?.data;draft=undefined;options=[];picks=[];searched=false;c.say('已复制为草稿，请选择新年度并重新核验。');c.render();}
    }
  };
}
