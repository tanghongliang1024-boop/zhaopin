import { publicJobKey } from '../../../contracts/growth.ts';
import type {GrowthUIOptionsV2} from './growth-v2';
import type {GrowthWorkspaceV2,GrowthProfileV2,GrowthCommandV2,AssessmentV2,EvidenceInputV2,HistoryPageV2,GrowthSnapshotV2,TaskStatusV2,PersistentTaskV2} from '../../../contracts/growth-v2';
import type {Profile,Source,DiagnosisState} from '../../../contracts/growth';
import {jobQuality} from '../../careers/domain/job-quality';
import {createGrowthDOM,safeGrowthUrl} from './v2-dom';
const navigation=[['','规划概览'],['profile','我的档案'],['targets','职业目标'],['evidence','能力证据'],['gaps','能力诊断'],['tasks','成长任务'],['path','阶段路径'],['history','历史快照'],['jobs','真实岗位'],['feedback','使用反馈']] as const;
const phases={foundation:'基础学习',project:'项目实践',internship:'实习准备','job-search':'求职准备'} as const;
const stages={'high-school':'高中阶段',university:'大学在校',graduate:'毕业求职'} as const;
const education={unknown:'暂未填写',college:'专科',bachelor:'本科',master:'硕士',doctor:'博士'} as const;
const statusLabels:Record<TaskStatusV2,string>={todo:'待开始',doing:'进行中',done:'已完成',dismissed:'暂不安排',deferred:'已延期'};
const diagnosisLabels:Record<DiagnosisState,string>={met:'材料齐备（自报）',gap:'待补齐',unknown:'待确认',not_applicable:'不适用（阶段规则）'};
const emptyProfile=():GrowthProfileV2=>({stage:'university',education:'unknown',major:'',goals:[],travel:'unknown',shifts:'unknown',phase:'foundation',admissionDate:'',expectedGraduationDate:'',claims:{}});
const emptyWorkspace=():GrowthWorkspaceV2=>({apiVersion:2,schemaVersion:2,revision:0,deleted:false,needsUpgrade:false,profile:null,assessment:null,activePlanId:null,plans:[],tasks:[],evidence:[],feedback:[],catalog:null,availableCatalogs:[],legacyProfile:null});
const emptyEvidence=():EvidenceInputV2=>({kind:'project',title:'',description:'',contribution:'',verification:'',url:'',occurredOn:'',links:[]});
const emptyPlan=()=>({id:null as string|null,termKey:'',title:'',startsOn:'',endsOn:''});

export function mountGrowthV2(root:HTMLElement,options:GrowthUIOptionsV2):{render:()=>void;dispose:()=>void}{
  const doc=root.ownerDocument,viewWindow=doc.defaultView;if(!viewWindow)throw new Error('成长规划需要浏览器环境。');const browser:Window=viewWindow;
  const {el,paragraph,button,link,card,field,select,check,actions}=createGrowthDOM(doc),{account,service}=options;
  let workspace=emptyWorkspace(),draft=emptyProfile(),owner:string|null=null,epoch=0,initialized=false,hydrated=false,busy=false,disposed=false,dirty=false,consent=false;
  let notice='游客预览仅在本页内存中，刷新后不保留。',error='',errorCode='',preview:AssessmentV2|null=null;
  let evidenceDraft=emptyEvidence(),evidenceId:string|null=null,planDraft=emptyPlan(),viewedPlanId:string|null=null,showAllTasks=false;
  let history:HistoryPageV2|null=null,historyBusy=false,historyAttempted=false,historyGeneration=0,historyDetails=new Map<number,GrowthSnapshotV2>();
  let pending:{key:string;id:string;revision:number}|null=null,feedbackText='',feedbackCategory:'bug'|'data'|'suggestion'='bug',feedbackConfirmed=false,newVersion=options.catalog.version,jobScope='current',jobPage=1;
  const taskDrafts=new Map<string,{status:TaskStatusV2;note:string;dueDate:string}>(),downloadUrls=new Set<string>();
  const carryTargets=new Map<string,string>();
  const dirtySections=new Set<string>();
  const visible=()=>/^#growth(?:\/|\?|$)/.test(browser.location.hash);
  const page=()=>browser.location.hash.slice(1).split('?')[0]?.replace(/^growth\/?/,'')||'';
  const release=()=>workspace.catalog||options.catalog;
  const careerName=(id:string)=>release().catalog.careers.find(c=>c.id===id)?.name||id;
  const regionName=(code:string)=>release().catalog.regions.find(r=>r.code===code)?.name||code;
  const active=(id:string,version:number)=>!disposed&&owner===id&&epoch===version&&account.user()?.id===id;
  function setNotice(text:string){notice=text;const status=root.querySelector('[data-v2-status]');if(status)status.textContent=text;}
  function changed(section='profile'){dirtySections.add(section);dirty=true;preview=null;error='';errorCode='';root.querySelector('[data-v2-error]')?.remove();setNotice('有未保存的修改；保存或主动预览后再查看新的诊断。');}
  function clearDirty(section:string){dirtySections.delete(section);dirty=dirtySections.size>0;}
  function showError(cause:unknown){
    const code=typeof cause==='object'&&cause!==null&&'code'in cause?String(cause.code):'unknown';errorCode=code;
    const messages:Record<string,string>={conflict:'保存冲突：云端已有更新。当前修改仍留在本页，请核对后再重新读取。',session:'登录状态已改变，请重新登录后读取自己的资料。',consent:'请先主动勾选保存同意。',upgrade_required:'请先明确确认升级成长档案。',limit:'已达到本项数量上限，请整理已有记录。',not_found:'该记录已不存在，请重新读取。',network:'请求未完成，修改仍留在本页。重试将保留同一操作编号。',validation:'资料未通过校验，请按提示检查填写内容。'};
    error=messages[code]||'操作未完成，当前修改仍留在本页。请重试或记录反馈。';notice='操作未完成，当前修改仍留在本页。';
    if(code==='validation'&&cause&&typeof cause==='object'&&'message'in cause&&typeof cause.message==='string')error=[...cause.message.replace(/[\u0000-\u001f\u007f]/g,' ').trim()].slice(0,300).join('')+'。'+error;
  }
  function sourceNote(source:Source){const p=el('p',undefined,'gr-source'),url=safeGrowthUrl(source.url);p.append(doc.createTextNode((source.kind==='official'?'官方来源':'规划参考')+' · '),url?link(source.title,url,true):doc.createTextNode(source.title),doc.createTextNode(' · 核对 '+source.checkedAt));return p;}
  function resetForms(){draft=structuredClone(workspace.profile||emptyProfile());evidenceDraft=emptyEvidence();evidenceId=null;planDraft=emptyPlan();taskDrafts.clear();carryTargets.clear();viewedPlanId=workspace.activePlanId;preview=null;dirtySections.clear();dirty=false;}
  async function reload(){
    const id=owner;if(!id||busy)return;const version=epoch;busy=true;error='';setNotice('正在读取成长档案…');render();
    try{const next=await service.read();if(!active(id,version))return;workspace=next;hydrated=true;resetForms();history=null;historyBusy=false;historyAttempted=false;historyDetails.clear();historyGeneration++;notice=next.needsUpgrade?'请检查升级说明，读取不会自动修改旧资料。':next.profile?'已读取成长档案。':'还没有成长档案，可先填写目标。';}
    catch(cause){if(active(id,version))showError(cause);}finally{if(active(id,version)){busy=false;render();}}
  }
  async function mutate(command:GrowthCommandV2,onSuccess?:()=>void){
    if(!owner){setNotice('请先登录，再保存成长资料。当前修改仅在本页。');account.signInUI();return;}
    if(command.type!=='delete'&&!consent){setNotice('请先阅读保存说明并主动勾选同意。');return;}
    if(!hydrated){setNotice('请先成功读取自己的云端档案，再保存。');return;}if(busy)return;
    const id=owner,version=epoch,key=JSON.stringify(command);
    if(!pending||pending.key!==key)pending={key,id:options.id(),revision:workspace.revision};
    const request=pending;busy=true;error='';notice='正在保存，请稍候…';render();
    try{const result=await service.mutate({command:structuredClone(command),expectedRevision:request.revision,commandId:request.id,privacyConsent:consent});
      if(!active(id,version))return;
      if(result.replayed&&result.workspace.revision>result.appliedRevision){
        errorCode='conflict';error='保存冲突：原操作已经保存，但云端随后又有更新。当前草稿与原版本仍保留，请核对后重新读取。';notice='已确认原操作保存；请先处理后续版本冲突。';return;
      }
      workspace=result.workspace;pending=null;preview=null;
      if(command.type==='profile.save'){draft=structuredClone(workspace.profile||emptyProfile());clearDirty('profile');}
      if(['upgrade','delete'].includes(command.type))resetForms();
      if(command.type==='delete'){history=null;historyBusy=false;historyAttempted=false;historyDetails.clear();historyGeneration++;feedbackText='';feedbackConfirmed=false;notice='成长档案、计划、成果、反馈及全部历史已删除。';}else notice='已保存 · 版本 '+workspace.revision+(result.replayed?'（已确认此前操作结果）':'')+'。';onSuccess?.();
    }catch(cause){if(active(id,version))showError(cause);}finally{if(active(id,version)){busy=false;render();}}
  }
  function ownerChanged(user:{id:string}|null){
    const next=user?.id||null;if(initialized&&next===owner)return;initialized=true;epoch++;owner=next;workspace=emptyWorkspace();resetForms();hydrated=!next;busy=false;consent=false;pending=null;error='';errorCode='';feedbackText='';feedbackConfirmed=false;history=null;historyBusy=false;historyAttempted=false;historyGeneration++;historyDetails.clear();root.replaceChildren();notice=next?'等待进入成长模块后读取资料。':'游客预览仅在本页内存中，刷新后不保留。';render();
    if(next&&visible())queueMicrotask(()=>{if(owner===next&&visible()&&!disposed)void reload();});
  }
  function privacy(){const box=el('section',undefined,'gr-save-area');box.append(el('h2','保存前请了解'),paragraph('成长资料用于本人的规划、任务、成果、历史与自愿反馈。云端服务位于新加坡，只保存成长模块新填写或本人确认升级的成长资料，不自动导入招生与简历，也不需要姓名或身份证件。'),paragraph('测试版不提供备份恢复承诺。删除清除应用内新旧成长载荷、历史和反馈，不承诺供应商底层即时擦除。请勿填写证件、口令或他人隐私。'),check('我了解上述用途与存储位置，同意保存本次成长资料',consent,v=>{consent=v;setNotice(v?'本次登录会话已同意保存，切换账号后需重新确认。':'尚未同意云端保存，可继续本页预览。');}));return box;}
  function previewDraft(){try{preview=service.preview(draft,workspace.evidence,release());error='';notice='已更新本页诊断预览，尚未保存。';}catch(cause){showError(cause);}render();}
  function saveActions(){return actions(button('更新诊断预览',previewDraft),button('保存档案',()=>void mutate({type:'profile.save',profile:structuredClone(draft)}),true));}
  function upgradePage(){
    const box=card('升级成长档案');box.append(paragraph('V2 增加持久学期计划、多成果、阶段路径和反馈。只有点击升级才迁移原成长资料，原历史保持原样；原系统建议不会自动成为已确认任务。'));
    const old=workspace.legacyProfile;if(old)box.append(paragraph('原成长专业：'+(old.major||'未填写')+' · 原学期：'+(old.term||'未填写')));else box.append(paragraph(workspace.deleted?'此前资料已删除。升级只会创建新的空档，不恢复删除内容。':'当前没有旧成长档案。确认后建立 V2 档案。'));
    let confirmed=false;box.append(check('我确认仅升级已有成长资料，保留原历史记录',false,v=>confirmed=v));
    box.append(button('升级成长档案',()=>{if(!confirmed){setNotice('请先确认升级范围。');return;}const profile=old?{...emptyProfile(),stage:old.stage,education:old.education,major:old.major,goals:structuredClone(old.goals),travel:old.travel,shifts:old.shifts,claims:Object.fromEntries(old.evidence.map(e=>[e.requirementId,e.state]))}:structuredClone(draft);void mutate({type:'upgrade',profile,catalogVersion:options.catalog.version});},true));
    if(!old){box.append(paragraph('先填写至少一个职业和地区，再确认建档。'),profilePage(),targetsPage());}return box;
  }
  function overview(){const box=card('把目标变成持续行动');box.append(paragraph('选择目标，确认本学期任务，积累自己的成果；需要时主动复评。建议、完成记录和能力认证分别看待。'));const steps=el('div',undefined,'gr-steps');for(const [route,title]of [['profile','填写真实学习情况'],['tasks','确认学期计划'],['evidence','积累成果材料'],['gaps','主动检查变化']]){const item=el('article');item.append(link(title!,'#growth/'+route));steps.append(item);}box.append(steps,paragraph('已建计划 '+workspace.plans.length+' 个 · 已记录成果 '+workspace.evidence.length+' 条 · 当前阶段 '+phases[draft.phase]));return box;}
  function profilePage(){const box=card('我的档案'),grid=el('div',undefined,'gr-form-grid');box.append(paragraph('填写实际情况；入学与预计毕业日期可留空，不按统一四年制推算。'));grid.append(select('当前阶段',draft.stage,stages,v=>{draft.stage=v;changed();}),select('当前学历层次',draft.education,education,v=>{draft.education=v;changed();}),field('实际专业',draft.major,v=>{draft.major=v;changed();},{max:100}),select('成长阶段',draft.phase,phases,v=>{draft.phase=v;changed();}),field('实际入学日期',draft.admissionDate,v=>{draft.admissionDate=v;changed();},{type:'date'}),field('预计毕业日期',draft.expectedGraduationDate,v=>{draft.expectedGraduationDate=v;changed();},{type:'date'}),select('可接受出差',draft.travel,{unknown:'暂未确认',yes:'可以',no:'不接受'},v=>{draft.travel=v;changed();}),select('可接受倒班',draft.shifts,{unknown:'暂未确认',yes:'可以',no:'不接受'},v=>{draft.shifts=v;changed();}));box.append(grid);if(!workspace.needsUpgrade)box.append(saveActions());return box;}
  function targetsPage(){
    const box=card('职业目标');box.append(paragraph('选择 1—3 个不同职业，每个至少选择一个未来就业地区。修改目标不会删除旧学期计划。'));
    draft.goals.forEach((goal,index)=>{const section=el('section',undefined,'gr-v2-goal');section.append(el('h3','目标 '+(index+1)+' · '+careerName(goal.careerId)));const choices=Object.fromEntries(release().catalog.careers.filter(c=>c.id===goal.careerId||!draft.goals.some(g=>g.careerId===c.id)).map(c=>[c.id,c.name]));section.append(select('目标 '+(index+1)+' · 职业',goal.careerId,choices,v=>{goal.careerId=v;changed();render();}),actions(button('全选该目标的试点地区',()=>{goal.regionCodes=release().catalog.regions.map(r=>r.code);changed();render();}),button('清空该目标地区',()=>{goal.regionCodes=[];changed();render();}),button('移除目标 '+(index+1),()=>{draft.goals.splice(index,1);changed();render();})));
      const regions=el('fieldset',undefined,'gr-regions');regions.append(el('legend','选择就业地区'));for(const province of new Set(release().catalog.regions.map(r=>r.province))){const group=el('div',undefined,'gr-region-group');group.append(el('h3',province));for(const region of release().catalog.regions.filter(r=>r.province===province))group.append(check(careerName(goal.careerId)+' · '+region.name,goal.regionCodes.includes(region.code),v=>{goal.regionCodes=v?[...new Set([...goal.regionCodes,region.code])]:goal.regionCodes.filter(c=>c!==region.code);changed();}));regions.append(group);}section.append(regions);box.append(section);});
    const add=button('添加职业目标',()=>{const career=release().catalog.careers.find(c=>!draft.goals.some(g=>g.careerId===c.id));if(career){draft.goals.push({careerId:career.id,regionCodes:[]});changed();render();}},true);add.disabled=draft.goals.length>=3;box.append(add);if(!workspace.needsUpgrade)box.append(saveActions());return box;
  }
  function evidencePage(){
    const box=card('能力证据');box.append(paragraph('可记录多条成果并关联多项能力。分别说明个人承担部分和验证方法；材料齐备不等于第三方认证。证书材料也须核实具体资格要求。'));
    for(const item of workspace.evidence){const row=el('article',undefined,'gr-v2-evidence gr-diagnosis');row.append(el('h3',item.title),paragraph(item.description),paragraph('个人承担：'+(item.contribution||'待补充')),paragraph('验证方法：'+(item.verification||'待补充')),paragraph('自报材料 · 未经第三方认证 · '+item.links.length+' 项关联'),actions(button('编辑成果',()=>{evidenceId=item.id;const {id:_,createdAt:__,updatedAt:___,origin:____,verified:_____,...input}=item;evidenceDraft=structuredClone(input);render();}),button('删除成果',()=>{if(browser.confirm('删除这条成果及其能力关联？旧历史快照保持原样。'))void mutate({type:'evidence.delete',id:item.id});})));box.append(row);}
    box.append(el('h3',evidenceId?'编辑成果':'添加成果'),select('成果类别',evidenceDraft.kind,{project:'项目',course:'课程',internship:'实习',certificate:'证书',other:'其他'},v=>{evidenceDraft.kind=v;changed('evidence');}),field('成果标题',evidenceDraft.title,v=>{evidenceDraft.title=v;changed('evidence');},{max:100}),field('成果说明',evidenceDraft.description,v=>{evidenceDraft.description=v;changed('evidence');},{max:2000,multiline:true}),field('个人承担部分',evidenceDraft.contribution,v=>{evidenceDraft.contribution=v;changed('evidence');},{max:2000,multiline:true}),field('验证方法',evidenceDraft.verification,v=>{evidenceDraft.verification=v;changed('evidence');},{max:2000,multiline:true}),field('成果日期',evidenceDraft.occurredOn,v=>{evidenceDraft.occurredOn=v;changed('evidence');},{type:'date'}),field('成果链接',evidenceDraft.url,v=>{evidenceDraft.url=v;changed('evidence');},{max:2000,type:'url'}));
    const links=el('fieldset',undefined,'gr-regions');links.append(el('legend','关联能力'));for(const career of release().catalog.careers)for(const requirement of career.requirements)links.append(check('关联能力 · '+career.name+' · '+requirement.title,evidenceDraft.links.some(l=>l.careerId===career.id&&l.requirementId===requirement.id),v=>{evidenceDraft.links=evidenceDraft.links.filter(l=>!(l.careerId===career.id&&l.requirementId===requirement.id));if(v)evidenceDraft.links.push({careerId:career.id,requirementId:requirement.id});changed('evidence');}));
    box.append(links,actions(button('保存成果',()=>void mutate({type:'evidence.save',id:evidenceId,evidence:structuredClone(evidenceDraft)},()=>{evidenceDraft=emptyEvidence();evidenceId=null;clearDirty('evidence');}),true),button('清空成果表单',()=>{evidenceDraft=emptyEvidence();evidenceId=null;clearDirty('evidence');render();})));return box;
  }
  function diagnostic(assessment:AssessmentV2){const box=el('div');box.append(paragraph('目录 '+assessment.catalogVersion+' · 引擎 '+assessment.engineVersion+' · '+assessment.evaluatedAt,'gr-source'));for(const item of assessment.items){const row=el('article',undefined,'gr-diagnosis');row.append(el('h3',careerName(item.careerId)+' · '+item.title),el('span',diagnosisLabels[item.state],'gr-badge gr-state-'+item.state),paragraph(item.explanation),paragraph('关联成果 '+item.evidenceIds.length+' 条 · 未经第三方认证'),sourceNote(item.source));if(item.conflict)row.append(paragraph('自报与材料存在矛盾，请核对后再保存。','gr-error'));box.append(row);}return box;}
  function gapsPage(){
    const box=card('能力诊断');box.append(paragraph(preview?'以下为本页预览，尚未保存。':'以下为上次保存的服务端诊断。修改自报后需保存或更新预览。'));
    for(const goal of draft.goals){const career=release().catalog.careers.find(c=>c.id===goal.careerId);if(career)for(const requirement of career.requirements)box.append(select(career.name+' · '+requirement.title+' · 本人自报',draft.claims[requirement.id]||'unknown',{unknown:'暂不确定',has:'自报有相关经验',lacks:'自报尚缺少经验',not_applicable:'自报不适用（由规则核对）'},v=>{draft.claims[requirement.id]=v;changed();}));}
    const assessment=preview||workspace.assessment;if(assessment)box.append(diagnostic(assessment));else box.append(paragraph('尚无诊断。请选择目标后主动预览或保存。'));box.append(saveActions());
    const versions=card('模板版本与主动复评');versions.append(paragraph('当前采用 '+release().version+'。普通保存和任务操作不会自动切换版本，旧报告也不会重算。'));
    const choices=Object.fromEntries(options.releases.map(r=>[r.version,r.version]));versions.append(select('复评模板版本',newVersion,choices,v=>{newVersion=v;render();}));
    const target=options.releases.find(r=>r.version===newVersion);if(target){const changes=service.changes(release(),target);versions.append(paragraph('变化：新增 '+changes.added.length+' 项，移除 '+changes.removed.length+' 项，调整 '+changes.changed.length+' 项。'));const detail=el('details',undefined,'gr-snapshot');detail.append(el('summary','查看模板变化'));for(const key of [...changes.added,...changes.removed,...changes.changed]){const template=target.taskTemplates.find(t=>'task:'+t.id===key)||release().taskTemplates.find(t=>'task:'+t.id===key);detail.append(paragraph(template?.title||key));}versions.append(detail);}
    versions.append(actions(button('预览新版诊断',()=>{if(target){try{preview=service.preview(draft,workspace.evidence,target);notice='新版诊断仅在本页预览，采用版本尚未改变。';}catch(cause){showError(cause);}render();}}),button('采用新版并复评',()=>void mutate({type:'reassess',catalogVersion:newVersion}),true)));box.append(versions);return box;
  }
  function taskEditor(task:PersistentTaskV2,archived:boolean){
    const box=el('article',undefined,'gr-v2-task gr-task');let form=taskDrafts.get(task.id);if(!form){form={status:task.status,note:task.note,dueDate:task.dueDate};taskDrafts.set(task.id,form);}const current=form;
    const originTask=workspace.tasks.find(t=>t.id===task.carriedFromTaskId),originPlan=workspace.plans.find(p=>p.id===originTask?.planId);
    box.append(el('h3',task.title),paragraph(task.description),paragraph('确认时目录 '+task.catalogVersion+(task.carriedFromTaskId?' · 顺延自 '+(originPlan?.title||'其他学期任务'):''),'gr-source'),sourceNote(task.source));
    if(archived){box.append(paragraph(statusLabels[task.status]+' · 截止 '+(task.dueDate||'未设置')),paragraph(task.note||'没有备注'),paragraph('此计划已归档，仅供回看。'));return box;}
    box.append(select(task.title+' · 任务状态',current.status,statusLabels,v=>{current.status=v;changed('task:'+task.id);}),field(task.title+' · 任务备注',current.note,v=>{current.note=v;changed('task:'+task.id);},{max:1000,multiline:true}),field(task.title+' · 截止日期',current.dueDate,v=>{current.dueDate=v;changed('task:'+task.id);},{type:'date'}),button('保存任务',()=>void mutate({type:'task.update',id:task.id,...current},()=>{taskDrafts.delete(task.id);clearDirty('task:'+task.id);}),true));
    const targets=workspace.plans.filter(p=>p.status==='active'&&p.id!==task.planId);if(targets.length&&task.status!=='done'){let target=targets.find(p=>p.id===carryTargets.get(task.id))?.id||targets[0]!.id;box.append(select(task.title+' · 顺延学期',target,Object.fromEntries(targets.map(p=>[p.id,p.title])),v=>{target=v;carryTargets.set(task.id,v);}),button('顺延任务',()=>{if(dirtySections.has('task:'+task.id)){setNotice('请先保存这项任务的修改，再顺延。');return;}void mutate({type:'task.carry',id:task.id,targetPlanId:target},()=>taskDrafts.delete(task.id));}));}
    if(task.status==='todo')box.append(button('移除未开始任务',()=>{if(browser.confirm('移除此项尚未开始的任务？'))void mutate({type:'task.delete',id:task.id});}));return box;
  }
  function tasksPage(){
    const box=card('成长任务');box.append(paragraph('系统建议与已确认任务分别保存。优先展示至多 5 项，其余仍保留；完成任务不等于获得能力认证。'));
    if(workspace.plans.length)box.append(select('查看学期计划',viewedPlanId||workspace.plans[0]!.id,Object.fromEntries(workspace.plans.map(p=>[p.id,p.title+(p.status==='archived'?'（已归档）':'')])),v=>{viewedPlanId=v;showAllTasks=false;render();}));
    const plan=workspace.plans.find(p=>p.id===(viewedPlanId||workspace.activePlanId));
    if(plan){box.append(el('h3',plan.title),paragraph(plan.termKey+' · '+(plan.startsOn||'开始日期未知')+' 至 '+(plan.endsOn||'结束日期未知')));
      if(plan.status==='active')box.append(actions(button('编辑计划信息',()=>{planDraft={id:plan.id,termKey:plan.termKey,title:plan.title,startsOn:plan.startsOn,endsOn:plan.endsOn};render();}),button('归档当前计划',()=>{if(workspace.tasks.some(t=>t.planId===plan.id&&dirtySections.has('task:'+t.id))||(planDraft.id===plan.id&&dirtySections.has('plan'))){setNotice('请先保存当前计划和任务的修改，再归档。');return;}if(browser.confirm('归档后该计划与任务只读，确定归档？'))void mutate({type:'plan.save',id:plan.id,termKey:plan.termKey,title:plan.title,startsOn:plan.startsOn,endsOn:plan.endsOn,status:'archived'},()=>{if(planDraft.id===plan.id){planDraft=emptyPlan();clearDirty('plan');}});})));else box.append(paragraph('已归档：任务与完成记录只读保留。'));
      const stateOrder:Record<TaskStatusV2,number>={doing:0,todo:1,deferred:2,done:3,dismissed:3};
      const tasks=workspace.tasks.filter(t=>t.planId===plan.id).sort((a,b)=>(plan.status==='active'?stateOrder[a.status]-stateOrder[b.status]:0)||a.priority-b.priority||(a.id<b.id?-1:a.id>b.id?1:0));box.append(el('h3','已确认任务：'+tasks.length+' 项'));for(const task of tasks.slice(0,showAllTasks?tasks.length:5))box.append(taskEditor(task,plan.status==='archived'));
      if(tasks.length>5)box.append(button(showAllTasks?'收起其余任务':'查看其余 '+(tasks.length-5)+' 项任务',()=>{showAllTasks=!showAllTasks;render();}));
      if(plan.status==='active'){box.append(el('h3','系统建议（尚未确认）'));for(const suggestion of workspace.assessment?.suggestions||[]){const row=el('article',undefined,'gr-diagnosis');row.append(el('h3',suggestion.title),paragraph(suggestion.reason),sourceNote(suggestion.source));const confirmed=tasks.some(t=>t.templateKey===suggestion.templateKey);const confirm=button(confirmed?'本计划已确认':'确认加入计划',()=>void mutate({type:'task.confirm',planId:plan.id,templateKey:suggestion.templateKey}),true);confirm.disabled=confirmed;row.append(confirm);box.append(row);}}
    }else box.append(paragraph('先创建一个学期计划，再选择要确认的建议。'));
    const form=card(planDraft.id?'编辑学期计划':'新建学期计划');form.append(field('学期标识',planDraft.termKey,v=>{planDraft.termKey=v;changed('plan');},{max:32}),field('计划名称',planDraft.title,v=>{planDraft.title=v;changed('plan');},{max:100}),field('学期开始日期',planDraft.startsOn,v=>{planDraft.startsOn=v;changed('plan');},{type:'date'}),field('学期结束日期',planDraft.endsOn,v=>{planDraft.endsOn=v;changed('plan');},{type:'date'}),actions(button(planDraft.id?'保存计划信息':'创建学期计划',()=>void mutate({type:'plan.save',...planDraft,status:'active'},()=>{viewedPlanId=workspace.activePlanId;planDraft=emptyPlan();clearDirty('plan');}),true),button('清空计划表单',()=>{planDraft=emptyPlan();clearDirty('plan');render();})));box.append(form);return box;
  }
  function pathPage(){const box=card('阶段路径');box.append(paragraph('当前自主选择：'+phases[draft.phase]+'。日期未知时不会推算学制，阶段建议不会自动宣布能力达成。'));for(const path of release().paths){const row=el('article',undefined,'gr-diagnosis');row.append(el('h3',path.title+(path.phase===draft.phase?' · 当前选择':'')),paragraph(path.description));for(const goal of draft.goals){row.append(el('h4',careerName(goal.careerId)));for(const template of release().taskTemplates.filter(t=>t.phase===path.phase&&t.careerId===goal.careerId)){row.append(paragraph(template.title+'：'+template.description),sourceNote(template.source));}}box.append(row);}box.append(link('修改成长阶段','#growth/profile'));return box;}
  async function loadHistory(more=false){
    const id=owner;if(!id||!hydrated||historyBusy)return;const version=epoch,generation=historyGeneration;historyBusy=true;historyAttempted=true;error='';render();
    try{const result=await service.listHistory({anchorRevision:more?history!.anchorRevision:null,beforeRevision:more?history!.nextBeforeRevision:null,limit:20});if(!active(id,version)||generation!==historyGeneration)return;history=more?{...result,items:[...history!.items,...result.items]}:result;}
    catch(cause){if(active(id,version)&&generation===historyGeneration)showError(cause);}finally{if(active(id,version)&&generation===historyGeneration){historyBusy=false;render();}}
  }
  async function loadSnapshot(revision:number){const id=owner;if(!id||historyBusy)return;const version=epoch,generation=historyGeneration;historyBusy=true;render();try{const result=await service.getSnapshot(revision);if(active(id,version)&&generation===historyGeneration)historyDetails.set(revision,result);}catch(cause){if(active(id,version)&&generation===historyGeneration)showError(cause);}finally{if(active(id,version)&&generation===historyGeneration){historyBusy=false;render();}}}
  function snapshotBody(snapshot:GrowthSnapshotV2){
    const box=el('div');box.append(paragraph('历史只读 · '+snapshot.savedAt+' · 当时结构 V'+snapshot.schemaVersion));
    const payload=snapshot.snapshot&&typeof snapshot.snapshot==='object'?snapshot.snapshot as Record<string,unknown>:{};
    const body=snapshot.schemaVersion===2&&payload.workspace&&typeof payload.workspace==='object'?payload.workspace as Record<string,unknown>:payload;
    const profile=body.profile&&typeof body.profile==='object'?body.profile as Record<string,unknown>:{};
    box.append(paragraph([profile.major,profile.term,profile.admissionDate,profile.expectedGraduationDate].filter(v=>typeof v==='string'&&v).join(' · ')));
    const assessment=body.assessment&&typeof body.assessment==='object'?body.assessment as Record<string,unknown>:{};
    box.append(paragraph('当时目录 '+String(assessment.catalogVersion||'未提供')+' · 引擎 '+String(assessment.engineVersion||'未提供'),'gr-source'));
    if(Array.isArray(assessment.items))for(const item of assessment.items){if(item&&typeof item==='object'){const row=item as Record<string,unknown>;box.append(paragraph(String(row.title||'诊断条目')+' · '+(diagnosisLabels[row.state as DiagnosisState]||'待确认')+' · '+String(row.explanation||'')));}}
    const evidence=Array.isArray(body.evidence)?body.evidence:Array.isArray(profile.evidence)?profile.evidence:[];
    for(const item of evidence){if(item&&typeof item==='object'){const e=item as Record<string,unknown>;box.append(el('h4',String(e.title||'成果材料')),paragraph(String(e.description||e.note||'')),paragraph('个人承担：'+String(e.contribution||'当时未提供')),paragraph('验证方法：'+String(e.verification||'当时未提供')));}}
    if(Array.isArray(body.tasks))for(const item of body.tasks){if(item&&typeof item==='object'){const task=item as Record<string,unknown>;box.append(paragraph(String(task.title||'任务')+' · '+(statusLabels[task.status as TaskStatusV2]||'状态未知')+' · '+String(task.note||'')));}}return box;
  }
  function historyPage(){
    const box=card('历史快照');box.append(paragraph('每页 20 条摘要，固定首次读取的版本上界。展开详情才读取当时报告，当前修改不会重算旧历史。'));
    if(owner&&hydrated&&!history&&!historyAttempted&&!historyBusy)queueMicrotask(()=>{if(visible()&&page()==='history'&&!disposed)void loadHistory();});
    if(historyBusy)box.append(paragraph('正在读取历史…'));if(history&&!history.items.length)box.append(paragraph('暂无历史快照'));
    for(const item of history?.items||[]){const row=el('article',undefined,'gr-v2-history-item gr-snapshot');row.append(el('h3','版本 '+item.revision),paragraph(item.savedAt+' · '+item.eventType+' · '+item.catalogVersion,'gr-source'));const detail=historyDetails.get(item.revision);if(detail)row.append(snapshotBody(detail));else row.append(button('查看快照',()=>void loadSnapshot(item.revision)));box.append(row);}
    if(history?.nextBeforeRevision!==null&&history?.nextBeforeRevision!==undefined){const more=button('加载更多历史',()=>void loadHistory(true));more.disabled=historyBusy;box.append(more);}box.append(button('重新读取历史',()=>void loadHistory()));
    const danger=el('section',undefined,'gr-danger');let confirmed=false;danger.append(el('h3','删除全部成长资料'),paragraph('删除新旧成长档案、计划、任务、成果、反馈及全部历史。旧招生与求职记录不受影响，应用内无法恢复。'),check('我确认删除成长档案及全部历史、计划、成果和反馈',false,v=>confirmed=v),button('删除全部成长资料',()=>{if(!confirmed){setNotice('请先确认删除范围。');return;}void mutate({type:'delete'});}));box.append(danger);return box;
  }
  function legacyProfile():Profile{return {stage:draft.stage,education:draft.education,major:draft.major,goals:draft.goals,travel:draft.travel,shifts:draft.shifts,term:'v2',evidence:[],taskStates:{},taskNotes:{}};}
  function jobsPage(){
    const box=card('真实岗位');box.append(paragraph('只对照本站公开样本。资料时效与招聘状态分开判断；资料旧或链接无效不代表招聘关闭。'));
    let all;try{all=options.compare(legacyProfile(),options.jobs());}catch(cause){showError(cause);box.append(paragraph('岗位对照暂不可用，请稍后重试。'));return box;}
    const selected=[...new Set(draft.goals.flatMap(g=>g.regionCodes))],current=all.filter(c=>c.status==='open'&&['certain','choice'].includes(c.regionState));
    const count=el('details',undefined,'gr-snapshot');count.append(el('summary','所选地区 · 本站有效样本统计'));const total=new Set<string>();for(const code of selected){const ids=new Set(current.filter(c=>c.matchedRegions.includes(code)).map(c=>publicJobKey(c.job.id,c.job.batch)));for(const id of ids)total.add(id);count.append(paragraph(regionName(code)+'：'+ids.size+' 条'));}count.append(paragraph('合计：'+total.size+' 条（按岗位及批次去重）。多地岗位可计入多个地区；0 仅表示本站样本为 0，不代表完整市场供给或招聘人数。'),paragraph('计算时间：'+options.now().toISOString(),'gr-source'));box.append(count);
    box.append(select('岗位范围',jobScope,{current:'当前可参考岗位',uncertain:'待核验与未来岗位',history:'已截止历史岗位',all:'全部已收录样本'},v=>{jobScope=v;jobPage=1;render();}));
    const records=all.filter(c=>jobScope==='all'||jobScope==='current'&&c.status==='open'&&['certain','choice'].includes(c.regionState)||jobScope==='history'&&c.status==='closed'||jobScope==='uncertain'&&c.status!=='closed'&&(c.status!=='open'||!['certain','choice'].includes(c.regionState)));
    if(!records.length){box.append(paragraph(jobScope==='current'?'本站暂未收录符合条件的有效岗位':'该范围暂无本站已收录样本'),paragraph('不代表目标地区没有招聘机会。可查看其他范围或浏览现有招聘目录。'),link('浏览现有招聘岗位','#positions'));return box;}
    const pages=Math.ceil(records.length/12);jobPage=Math.min(jobPage,pages);box.append(paragraph('本站 '+records.length+' 条 · 第 '+jobPage+' / '+pages+' 页'));
    for(const comparison of records.slice((jobPage-1)*12,jobPage*12)){const {job}=comparison,quality=jobQuality(job,options.now().toISOString());const row=el('article',undefined,'gr-job');row.append(el('h3',job.title),paragraph(job.company),paragraph('原文工作地：'+(job.location||'未知')),paragraph('招聘状态：'+({open:'报名期内',closed:'已截止',upcoming:'尚未开始',unknown:'待核实'}[comparison.status])+' · 截止 '+(job.deadline||'未提供')),paragraph('地区依据：'+({certain:'明确列出目标地区',choice:'包含目标地区，具体分配待确认',uncertain:'具体工作地待确认',outside:'不在目标地区'}[comparison.regionState])),paragraph('资料核验时间：'+(quality.checkedAt||'未知')+' · '+({current:'近期核验',stale:'需重新核验',unknown:'时效未知'}[quality.freshness])),paragraph(quality.explanation),paragraph('发布时间：'+(job.publishedAt||'未提供')+' · 专业 '+(job.major||'未提供')+' · 学历 '+(job.education||'未提供')));
      if(job.batch)row.append(paragraph('招聘批次：'+job.batch));
      row.append(paragraph(job.localRevision ? '本地记录版本 '+job.version+' · 来源版本未提供' : '来源版本 '+(job.version||'未提供')));
      for(const check of comparison.checks)row.append(paragraph(check.label+'：'+diagnosisLabels[check.state]+' · '+check.explanation));
      const url=safeGrowthUrl(job.sourceUrl);
      if(url)row.append(link('查看招聘原文',url,true));
      if(job.legacyHref&&/^#job\?id=[a-zA-Z0-9_-]+$/.test(job.legacyHref)){
        row.append(doc.createTextNode(' · '),link('查看站内岗位详情',job.legacyHref));
      } else row.append(paragraph('无法确认对应的站内详情，请核对招聘原文。'));
      box.append(row);
    }
    const previous=button('上一页岗位',()=>{jobPage--;render();}),next=button('下一页岗位',()=>{jobPage++;render();});previous.disabled=jobPage<=1;next.disabled=jobPage>=pages;box.append(actions(previous,next));return box;
  }
  function feedbackPayload(){return {category:feedbackCategory,message:feedbackText,clientVersion:'2.0-beta',publicRoute:'#growth',publicJobId:''};}
  async function refreshFeedback(){const id=owner;if(!id||busy)return;const version=epoch;busy=true;render();try{const next=await service.read();if(active(id,version)){workspace={...workspace,feedback:next.feedback};notice='已读取反馈最新状态。其他未保存资料仍以原读取版本为基准。';}}catch(cause){if(active(id,version))showError(cause);}finally{if(active(id,version)){busy=false;render();}}}
  function feedbackPage(){
    const box=card('使用反馈');box.append(paragraph('先检查预览，再主动提交。默认只含类别、手工描述、产品版本和不含个人参数的页面标识，不附带档案、成果、邮箱或会话。请勿填写证件、口令或他人隐私。'));
    const previewField=field('反馈预览',JSON.stringify(feedbackPayload(),null,2),()=>{},{multiline:true,readonly:true});
    function updatePreview(){changed('feedback');feedbackConfirmed=false;const consentInput=root.querySelector<HTMLInputElement>('input[aria-label="我确认预览内容并同意提交反馈"]');if(consentInput)consentInput.checked=false;previewField.querySelector('textarea')!.value=JSON.stringify(feedbackPayload(),null,2);}
    box.append(select('反馈类别',feedbackCategory,{bug:'问题报告',data:'数据问题',suggestion:'改进建议'},v=>{feedbackCategory=v;updatePreview();}),field('问题描述',feedbackText,v=>{feedbackText=v;updatePreview();},{max:2000,multiline:true}),previewField,check('我确认预览内容并同意提交反馈',feedbackConfirmed,v=>feedbackConfirmed=v));
    const valid=()=>{if(!feedbackText.trim()){setNotice('请填写问题描述。');return false;}if([...feedbackText].length<=2000)return true;setNotice('问题描述最多 2000 个字符，请缩短后再操作。');return false;};
    box.append(actions(button('提交反馈',()=>{if(!feedbackConfirmed){setNotice('请先检查预览并确认提交反馈。');return;}if(valid())void mutate({type:'feedback.submit',feedback:feedbackPayload()},()=>{clearDirty('feedback');feedbackConfirmed=false;notice='反馈已接收，请查看回执与实际处理状态。';});},true),button('复制反馈',()=>{if(!valid())return;const text=JSON.stringify(feedbackPayload(),null,2);const fallback=()=>{const field=previewField.querySelector('textarea')!;field.focus();field.select();setNotice('无法自动复制，已选中反馈，可手动复制或下载。');};if(browser.navigator.clipboard)void browser.navigator.clipboard.writeText(text).then(()=>setNotice('反馈已复制，可自行发送。')).catch(fallback);else fallback();}),button('下载反馈 JSON',()=>{if(!valid())return;const url=URL.createObjectURL(new Blob([JSON.stringify(feedbackPayload(),null,2)],{type:'application/json;charset=utf-8'}));downloadUrls.add(url);const anchor=link('下载',url);anchor.download='gaojiu-growth-feedback.json';doc.body.append(anchor);anchor.click();anchor.remove();setNotice('反馈文件已生成。');})));
    box.append(el('h3','已提交反馈'),button('刷新反馈状态',()=>void refreshFeedback()));for(const report of workspace.feedback){const row=el('article',undefined,'gr-diagnosis');row.append(el('h4','回执 '+report.id),paragraph(({received:'已接收',processing:'处理中',resolved:'已解决'} as const)[report.status]),paragraph(report.message),paragraph('提交 '+report.createdAt+' · 更新 '+report.updatedAt,'gr-source'));box.append(row);}return box;
  }
  function render(){
    if(disposed)return;root.hidden=!visible();if(!visible())return;root.classList.add('gr');
    const hero=el('header',undefined,'gr-hero');hero.append(el('p','高就成长 · V2 外部测试版','gr-eyebrow'),el('h1','成长规划'),paragraph('持续安排学期行动，记录自己的成果，主动检查下一步。'),paragraph('3 个职业 · 42 个地区 · 当前目录 '+release().version));
    const beta=el('aside',undefined,'gr-beta');beta.append(paragraph('成长资料独立保存，不自动导入原招生与求职资料。职业探索和材料齐备不代表录取、就业承诺或第三方能力认证。'));
    const nav=el('nav',undefined,'gr-nav');nav.setAttribute('aria-label','成长规划导航');for(const [route,title]of navigation){const anchor=link(title,'#growth'+(route?'/'+route:''));if(page()===route)anchor.setAttribute('aria-current','page');nav.append(anchor);}
    const status=el('p',notice,'gr-status');status.setAttribute('role','status');status.dataset.v2Status='';root.replaceChildren(hero,beta,nav,status);
    if(error){const alert=el('div',undefined,'gr-error');alert.setAttribute('role','alert');alert.dataset.v2Error='';alert.append(paragraph(error));if(owner){let acknowledged=false;if(dirty||errorCode==='conflict')alert.append(check('我已核对未保存修改，同意重新读取云端档案',false,v=>acknowledged=v));alert.append(button('重新读取云端档案',()=>{if((dirty||errorCode==='conflict')&&!acknowledged){setNotice('请先确认已核对未保存修改。');return;}pending=null;void reload();}));}root.append(alert);}
    const views:Record<string,()=>HTMLElement>={'':overview,profile:profilePage,targets:targetsPage,evidence:evidencePage,gaps:gapsPage,tasks:tasksPage,path:pathPage,history:historyPage,jobs:jobsPage,feedback:feedbackPage};
    const content=el('div',undefined,'gr-content');content.append(workspace.needsUpgrade&&!['history','jobs'].includes(page())?upgradePage():(views[page()]||overview)());root.append(content);
    if(!['history','jobs'].includes(page()))root.append(privacy());
    root.setAttribute('aria-busy',String(busy));if(busy)root.querySelectorAll<HTMLInputElement|HTMLButtonElement|HTMLTextAreaElement|HTMLSelectElement>('input,button,textarea,select').forEach(node=>node.disabled=true);
    queueMicrotask(revealActiveTab);
  }
  function revealActiveTab(){if(disposed)return;const nav=root.querySelector<HTMLElement>('.gr-nav'),active=nav?.querySelector<HTMLElement>('[aria-current]');if(nav&&active&&nav.scrollWidth>nav.clientWidth){const n=nav.getBoundingClientRect(),a=active.getBoundingClientRect();if(a.left<n.left)nav.scrollLeft-=n.left-a.left+8;if(a.right>n.right)nav.scrollLeft+=a.right-n.right+8;}}
  function onRoute(){if(visible()&&owner&&!hydrated&&!busy)void reload();else render();}
  browser.addEventListener('hashchange',onRoute);browser.addEventListener('resize',revealActiveTab);const unsubscribe=account.subscribe(ownerChanged);
  render();void account.ready().then(()=>{if(!disposed)ownerChanged(account.user());}).catch(cause=>{if(!disposed){initialized=true;showError(cause);render();}});
  return {render,dispose:()=>{disposed=true;epoch++;browser.removeEventListener('hashchange',onRoute);browser.removeEventListener('resize',revealActiveTab);if(typeof unsubscribe==='function')unsubscribe();for(const url of downloadUrls)URL.revokeObjectURL(url);downloadUrls.clear();workspace=emptyWorkspace();resetForms();consent=false;feedbackText='';root.replaceChildren();}};
}
