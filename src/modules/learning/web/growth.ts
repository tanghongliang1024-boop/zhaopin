import { publicJobKey } from '../../../contracts/growth.ts';
import type { Assessment, CareerId, DiagnosisState, Evidence, GrowthRecord, GrowthUIOptions, Profile, Snapshot, Source, TaskStatus } from '../../../contracts/growth.ts';

const pages = [['','规划概览'],['profile','我的档案'],['targets','职业目标'],['evidence','能力证据'],['gaps','能力诊断'],['tasks','成长任务'],['history','历史快照'],['jobs','真实岗位'],['feedback','使用反馈']] as const;
const stateLabels:Record<DiagnosisState,string> = {met:'已具备（自报）',gap:'待补齐',unknown:'待确认',not_applicable:'不适用（阶段规则）'};
const taskLabels:Record<TaskStatus,string> = {todo:'待开始',doing:'进行中',done:'已完成',dismissed:'暂不安排'};
const stageLabels:Record<Profile['stage'],string> = {'high-school':'高中阶段',university:'大学在校',graduate:'毕业求职'};
const educationLabels:Record<Profile['education'],string> = {unknown:'暂未填写',college:'专科',bachelor:'本科',master:'硕士',doctor:'博士'};
const emptyProfile = ():Profile => ({stage:'university',education:'unknown',major:'',term:'',goals:[],travel:'unknown',shifts:'unknown',evidence:[],taskStates:{},taskNotes:{}});
const emptyRecord = ():GrowthRecord => ({revision:0,deleted:false,current:null,history:[]});
const safeUrl = (value:string):string => {try {const url=new URL(value);return ['https:','http:'].includes(url.protocol)&&!url.username&&!url.password?url.href:'';}catch{return '';}};

/** UI owns only in-memory drafts. Authentication and persistence are injected. */
export function mountGrowth(root:HTMLElement, options:GrowthUIOptions):{render:()=>void;dispose:()=>void} {
  const doc=root.ownerDocument;
  const viewWindow=doc.defaultView;
  if(!viewWindow)throw new Error('成长规划需要浏览器环境。');
  const browser:Window=viewWindow;
  const {catalog,service,account}=options;
  let draft=emptyProfile(),record=emptyRecord(),owner:string|null=null;
  let initialized=false,hydrated=false,busy=false,disposed=false,epoch=0,dirty=false,notice='',error='',errorCode='';
  let feedbackText='',feedbackTime='',jobPage=1;
  let jobScope='current';
  let privacyConfirmed=false;
  const downloadUrls=new Set<string>();
  const careerName=(id:CareerId)=>catalog.careers.find(c=>c.id===id)?.name||id;
  const regionName=(code:string)=>catalog.regions.find(r=>r.code===code)?.name||code;
  const currentPage=():string=>{const path=browser.location.hash.slice(1).split('?')[0]||'growth';return path==='growth'?'':path.startsWith('growth/')?path.slice(7):'';};
  const visible=()=>/^#growth(?:\/|\?|$)/.test(browser.location.hash);
  function el<K extends keyof HTMLElementTagNameMap>(tag:K,text?:string,cls?:string):HTMLElementTagNameMap[K] {
    const node=doc.createElement(tag);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;return node;
  }
  function button(text:string,action:()=>void,primary=false):HTMLButtonElement {
    const node=el('button',text,primary?'gr-button gr-primary':'gr-button');node.type='button';node.addEventListener('click',action);return node;
  }
  function link(text:string,href:string,external=false):HTMLAnchorElement {
    const node=el('a',text);node.href=href;if(external){node.target='_blank';node.rel='noopener noreferrer';}return node;
  }
  function card(title:string):HTMLElement {const node=el('section',undefined,'gr-card');node.append(el('h2',title));return node;}
  function paragraph(text:string,cls='gr-muted'):HTMLParagraphElement{return el('p',text,cls);}
  function sourceNote(source:Source):HTMLElement {
    const line=el('p',undefined,'gr-source'),url=safeUrl(source.url);
    line.append(doc.createTextNode((source.kind==='advisory'?'规划参考':'官方来源')+' · '));
    line.append(url?link(source.title,url,true):doc.createTextNode(source.title));
    line.append(doc.createTextNode(' · 核对日期 '+source.checkedAt));return line;
  }
  function badge(state:DiagnosisState):HTMLElement{return el('span',stateLabels[state],'gr-badge gr-state-'+state);}
  function setNotice(text:string):void {notice=text;const node=root.querySelector('[data-growth-status]');if(node)node.textContent=text;}
  function changed():void {dirty=true;error='';errorCode='';root.querySelector('[data-growth-error]')?.remove();setNotice('有未保存的修改；诊断预览仅在本页计算。');}
  function field(label:string,value:string,change:(value:string)=>void,maxLength:number,multiline=false,type='text'):HTMLElement {
    const wrap=el('label',undefined,'gr-field');wrap.append(el('span',label));
    const input=multiline?el('textarea'):el('input');
    if(input instanceof HTMLInputElement){input.type=type;if(type==='date'){input.min='1900-01-01';input.max='2100-12-31';}}else input.rows=3;
    input.value=value;input.maxLength=maxLength*2;input.title='最多 '+maxLength+' 个字符；保存时会按实际字符数校验。';input.setAttribute('aria-label',label);
    input.addEventListener('input',()=>{change(input.value);changed();});wrap.append(input);return wrap;
  }
  function select<T extends string>(label:string,value:T,values:Record<T,string>,change:(value:T)=>void):HTMLElement {
    const wrap=el('label',undefined,'gr-field');wrap.append(el('span',label));const input=el('select');input.setAttribute('aria-label',label);
    for(const [key,text] of Object.entries(values)){const option=el('option',String(text));option.value=key;input.append(option);}
    input.value=value;input.addEventListener('change',()=>{change(input.value as T);changed();});wrap.append(input);return wrap;
  }
  function errorMessage(cause:unknown):void {
    const code=typeof cause==='object'&&cause!==null&&'code' in cause?String(cause.code):'unknown';
    errorCode=['conflict','session','network','validation'].includes(code)?code:'unknown';
    const messages:Record<string,string>={conflict:'保存冲突：云端已有更新。当前修改仍留在本页，请先核对，再重新读取云端档案。',session:'登录状态已变化，请重新登录后读取档案。',network:'网络请求未完成。修改仍留在本页，请检查网络后重试。',validation:'资料未通过校验。请确认选择 1—3 个不同职业，每个目标至少一个地区，并检查成果标题、说明、日期与链接。',unknown:'操作未完成。当前修改仍留在本页，可以重试或在使用反馈中记录问题。'};
    error=messages[errorCode]||messages.unknown!;
    // Domain validation and the account adapter provide user-facing messages;
    // never serialize HTTP details, hints, stacks, or unknown errors into the UI.
    if(errorCode==='validation'&&typeof cause==='object'&&cause!==null&&'message' in cause&&typeof cause.message==='string'){
      const detail=[...cause.message.replace(/[\u0000-\u001f\u007f]/g,' ').trim()].slice(0,300).join('');
      if(detail)error=detail+'。'+error;
    }
  }
  function assess():Assessment|null {
    if(!draft.goals.length)return null;
    try {return service.preview(draft);}catch(cause){errorMessage(cause);return null;}
  }
  function activeRequest(version:number,id:string):boolean{return !disposed&&version===epoch&&owner===id&&account.user()?.id===id;}
  async function reload():Promise<void> {
    const id=owner;if(!id||busy)return;
    const version=epoch;busy=true;error='';setNotice('正在读取成长档案…');render();
    try {const next=await service.read();if(!activeRequest(version,id))return;record=next;draft=structuredClone(next.current?.profile||emptyProfile());dirty=false;hydrated=true;notice=next.current?'已读取已保存的成长档案。':'还没有成长档案，从当前目标开始填写。';}
    catch(cause){if(activeRequest(version,id))errorMessage(cause);}
    finally {if(activeRequest(version,id)){busy=false;render();}}
  }
  async function save():Promise<void> {
    if(!owner){setNotice('请先登录，再保存成长档案。当前预览仅保存在本页内存。');account.signInUI();return;}
    if(!privacyConfirmed){setNotice('请先阅读保存说明，并主动勾选同意后再保存。');return;}
    if(!hydrated){setNotice('请先成功读取云端档案，再保存修改。');return;}
    if(busy)return;
    const id=owner,version=epoch;let submitted:Profile;
    try {submitted=service.validate(structuredClone(draft));}catch(cause){errorMessage(cause);render();return;}
    busy=true;error='';notice='正在保存档案与快照…';render();
    try {const next=await service.save(submitted,record.revision,true);if(!activeRequest(version,id))return;record=next;draft=structuredClone(next.current?.profile||submitted);dirty=false;notice='已保存档案与快照 · 版本 '+next.revision+'。';}
    catch(cause){if(activeRequest(version,id))errorMessage(cause);}
    finally {if(activeRequest(version,id)){busy=false;render();}}
  }
  async function remove():Promise<void> {
    const id=owner;if(!id||!hydrated||busy)return;
    const version=epoch;busy=true;error='';notice='正在删除成长档案及历史…';render();
    try {const next=await service.remove(record.revision);if(!activeRequest(version,id))return;record=next;draft=emptyProfile();dirty=false;notice='成长档案及全部历史快照已删除。';}
    catch(cause){if(activeRequest(version,id))errorMessage(cause);}
    finally {if(activeRequest(version,id)){busy=false;render();}}
  }
  function ownerChanged(user:{id:string}|null):void {
    const next=user?.id||null;if(initialized&&next===owner)return;
    initialized=true;epoch++;owner=next;record=emptyRecord();draft=emptyProfile();hydrated=!next;busy=false;dirty=false;privacyConfirmed=false;notice=next?'正在读取成长档案…':'游客预览仅在本页内存中，刷新后不保留。';error='';errorCode='';feedbackText='';feedbackTime='';jobPage=1;root.replaceChildren();render();
    if(next&&visible())queueMicrotask(()=>{if(owner===next&&!disposed&&visible())void reload();});
  }
  function toolbar():HTMLElement {
    const wrap=el('section',undefined,'gr-save-area');const privacy=el('div',undefined,'gr-privacy');privacy.append(el('h2','保存前请了解'),paragraph('成长档案用于本人的职业规划、能力对照、学期任务与历史回看。云端服务位于新加坡；仅保存你在成长模块新填写的数据，不自动导入原高考或求职资料，也不需要姓名或身份证件。'),paragraph('当前测试版不提供备份恢复承诺。删除会清除应用内成长档案及历史快照，但不承诺供应商底层即时擦除。请自行保留需要的资料。'));
    const label=el('label',undefined,'gr-check'),checkbox=el('input');checkbox.type='checkbox';checkbox.checked=privacyConfirmed;checkbox.setAttribute('aria-label','我了解上述用途与存储位置，同意保存本次成长资料');checkbox.addEventListener('change',()=>{privacyConfirmed=checkbox.checked;setNotice(privacyConfirmed?'已确认保存说明。本次登录会话内有效，切换账号后需要重新确认。':'尚未同意云端保存，可以继续在本页预览。');});label.append(checkbox,doc.createTextNode('我了解上述用途与存储位置，同意保存本次成长资料'));privacy.append(label);wrap.append(privacy);
    const node=el('div',undefined,'gr-actions');
    const preview=button('更新诊断预览',()=>{error='';const result=assess();if(result){notice='诊断预览已更新，尚未保存。';dirty=true;}else if(!draft.goals.length)notice='请先在职业目标中添加至少一个目标。';render();});preview.disabled=busy;
    const saveButton=button('保存档案与快照',()=>void save(),true);saveButton.disabled=busy||!initialized;
    node.append(preview,saveButton);wrap.append(node);return wrap;
  }
  function overview():HTMLElement {
    const view=el('div',undefined,'gr-stack');
    const intro=card('把目标变成这个学期的行动');
    intro.append(paragraph('先选职业与未来就业地区，再记录已有经历。系统按试点要求列出待确认项与下一步行动。'));
    const steps=el('div',undefined,'gr-steps');
    for(const [url,title,description] of [['profile','01 填写档案','记录实际专业、学期与工作偏好'],['targets','02 选择目标','每个职业分别选择就业地区'],['evidence','03 补充证据','如实描述课程、项目与实践'],['tasks','04 推进行动','完成任务后补充成果并重新诊断']]){
      const item=el('article');item.append(link(title||'', '#growth/'+url),paragraph(description||''));steps.append(item);
    }
    intro.append(steps);view.append(intro);
    const targets=card('当前职业目标');
    if(draft.goals.length)for(const goal of draft.goals){targets.append(el('h3',careerName(goal.careerId)),paragraph(goal.regionCodes.map(regionName).join('、')||'尚未选择就业地区'));}
    else targets.append(paragraph('还没有职业目标。可以先浏览目录，再按自己的意愿选择。'));
    targets.append(link('设置职业目标','#growth/targets'));view.append(targets);
    const assessment=assess();if(assessment){const report=card('当前预览');report.append(paragraph('已具备 '+assessment.items.filter(i=>i.state==='met').length+' 项 · 待补齐 '+assessment.items.filter(i=>i.state==='gap').length+' 项 · 待确认 '+assessment.items.filter(i=>i.state==='unknown').length+' 项'),link('查看逐项诊断','#growth/gaps'));view.append(report);}
    return view;
  }
  function profilePage():HTMLElement {
    const view=card('我的档案');view.append(paragraph('仅填写规划需要的信息，不需要姓名、身份证号或联系方式。这里记录的是实际学习情况。'));
    const grid=el('div',undefined,'gr-form-grid');
    grid.append(select('当前阶段',draft.stage,stageLabels,v=>draft.stage=v),select('当前学历层次',draft.education,educationLabels,v=>draft.education=v),field('实际专业',draft.major,v=>draft.major=v,100),field('当前学期',draft.term,v=>draft.term=v,32));
    const choices={unknown:'尚未确定',yes:'可以接受',no:'不接受'} as const;
    grid.append(select('是否接受出差',draft.travel,choices,v=>draft.travel=v),select('是否接受倒班',draft.shifts,choices,v=>draft.shifts=v));view.append(grid);
    view.append(paragraph('当前学期为必填项，例如：2026 秋季。修改当前阶段后，不适用项由阶段规则判断；任务打卡不会自动变成能力认证。'));return view;
  }
  function targetsPage():HTMLElement {
    const view=el('div',undefined,'gr-stack');const intro=card('职业目标');
    intro.append(paragraph('选择 1—3 个不同职业，每个目标至少选择一个未来就业地区。地区是你希望工作的地方，不是院校所在地。'));
    const catalogCards=el('div',undefined,'gr-catalog');
    for(const career of catalog.careers){const c=el('article');c.append(el('h3',career.name),paragraph(career.description));catalogCards.append(c);}intro.append(catalogCards);view.append(intro);
    draft.goals.forEach((goal,index)=>{
      const box=card('目标 '+(index+1)+' · '+careerName(goal.careerId));
      const values=Object.fromEntries(catalog.careers.filter(c=>c.id===goal.careerId||!draft.goals.some(g=>g.careerId===c.id)).map(c=>[c.id,c.name])) as Record<CareerId,string>;
      const chooser=select('目标 '+(index+1)+' · 职业',goal.careerId,values,v=>{goal.careerId=v;jobPage=1;queueMicrotask(render);});box.append(chooser);
      const countNote=paragraph('已选择 '+goal.regionCodes.length+' 个就业地区。可跨地区选择，也可全选试点地区。');box.append(countNote);
      const actions=el('div',undefined,'gr-actions');actions.append(button('全选该目标的试点地区',()=>{goal.regionCodes=catalog.regions.map(r=>r.code);changed();render();}),button('清空该目标地区',()=>{goal.regionCodes=[];changed();render();}),button('移除目标 '+(index+1),()=>{draft.goals.splice(index,1);changed();render();}));box.append(actions);
      const regions=el('fieldset',undefined,'gr-regions');regions.append(el('legend','选择就业地区'));
      for(const province of [...new Set(catalog.regions.map(r=>r.province))]){
        const group=el('div',undefined,'gr-region-group');group.append(el('h3',province));
        for(const region of catalog.regions.filter(r=>r.province===province)){
          const label=el('label',undefined,'gr-check'),input=el('input');input.type='checkbox';input.checked=goal.regionCodes.includes(region.code);input.setAttribute('aria-label',careerName(goal.careerId)+' · '+region.name);
          input.addEventListener('change',()=>{goal.regionCodes=input.checked?[...new Set([...goal.regionCodes,region.code])]:goal.regionCodes.filter(code=>code!==region.code);countNote.textContent='已选择 '+goal.regionCodes.length+' 个就业地区。可跨地区选择，也可全选试点地区。';changed();});label.append(input,doc.createTextNode(region.name));group.append(label);
        }regions.append(group);
      }box.append(regions);view.append(box);
    });
    const add=button('添加职业目标',()=>{const career=catalog.careers.find(c=>!draft.goals.some(g=>g.careerId===c.id));if(career&&draft.goals.length<3){draft.goals.push({careerId:career.id,regionCodes:[]});changed();render();}},true);add.disabled=draft.goals.length>=Math.min(3,catalog.careers.length);view.append(add);return view;
  }
  function evidenceFor(id:string):Evidence {
    let evidence=draft.evidence.find(item=>item.requirementId===id);
    if(!evidence){evidence={requirementId:id,state:'unknown',title:'',note:'',url:'',date:''};draft.evidence.push(evidence);}return evidence;
  }
  function evidencePage():HTMLElement {
    const view=el('div',undefined,'gr-stack'),intro=card('能力证据');intro.append(paragraph('“已有经历”需要成果标题与至少 20 字的具体说明。写清你做了什么、产出和可核对的依据；自报证据不等于认证。作品链接仅供本人保存，系统不会自动访问。'));view.append(intro);
    if(!draft.goals.length){intro.append(link('先选择职业目标','#growth/targets'));return view;}
    for(const goal of draft.goals){const career=catalog.careers.find(c=>c.id===goal.careerId);if(!career)continue;
      for(const requirement of career.requirements){const evidence=evidenceFor(requirement.id);const box=card(requirement.title);box.append(paragraph(career.name+' · '+requirement.description));
        const states={unknown:'尚未确认',has:'已有相关经历（需填写证据）',lacks:'目前还没有'} as const;
        box.append(select(requirement.title+' · 当前情况',evidence.state==='not_applicable'?'unknown':evidence.state,states,v=>evidence.state=v));
        box.append(field(requirement.title+' · 成果标题',evidence.title,v=>evidence.title=v,100),field(requirement.title+' · 证据说明',evidence.note,v=>evidence.note=v,2000,true));
        const pair=el('div',undefined,'gr-form-grid');pair.append(field(requirement.title+' · 作品链接（选填）',evidence.url,v=>evidence.url=v,2000,false,'url'),field(requirement.title+' · 成果日期（选填）',evidence.date,v=>evidence.date=v,10,false,'date'));box.append(pair,sourceNote(requirement.source));
        if(requirement.appliesTo&&!requirement.appliesTo.includes(draft.stage))box.append(paragraph('当前阶段不评价此项。规则仍保留，阶段改变后会重新判断。'));
        view.append(box);
      }
    }return view;
  }
  function diagnosticItem(item:Assessment['items'][number]):HTMLElement {
    const box=el('article',undefined,'gr-diagnosis');const heading=el('div',undefined,'gr-row');heading.append(el('h3',item.title),badge(item.state));box.append(heading,paragraph(careerName(item.careerId)+' · '+item.explanation),sourceNote(item.source));return box;
  }
  function gapsPage():HTMLElement {
    const view=card('能力诊断');view.append(paragraph('这是当前草稿的诊断预览。已具备仅代表自报证据满足本项描述；不代表岗位资格审核、录取或就业承诺。'));
    const result=assess();if(!result){view.append(paragraph('先选择目标并补充资料，才能逐项诊断。'),link('设置职业目标','#growth/targets'));return view;}
    for(const item of result.items)view.append(diagnosticItem(item));view.append(paragraph('规则版本 '+result.catalogVersion));return view;
  }
  function tasksPage():HTMLElement {
    const view=card('成长任务');view.append(paragraph('全学期跨目标合计优先安排 3—5 项；合理行动不足 3 项时按实际展示。任务完成后仍需补充能力证据，不能靠打卡自动变为“已具备”。'));
    const result=assess();if(!result?.tasks.length){view.append(paragraph('暂无待安排任务。可先确认目标和能力情况。'),link('补充能力证据','#growth/evidence'));return view;}
    for(const task of result.tasks){const box=el('article',undefined,'gr-task');box.append(el('h3',task.title),paragraph(careerName(task.careerId)+' · '+task.reason));
      box.append(select(task.title+' · 任务状态',draft.taskStates[task.id]||task.status,taskLabels,v=>draft.taskStates[task.id]=v));
      box.append(field(task.title+' · 任务备注',draft.taskNotes[task.id]||'',v=>draft.taskNotes[task.id]=v,1000,true),sourceNote(task.source));view.append(box);
    }return view;
  }
  function snapshotDetail(snapshot:Snapshot):HTMLElement {
    const box=el('details',undefined,'gr-snapshot');const summary=el('summary');summary.append(el('strong','版本 '+snapshot.revision),el('span',snapshot.savedAt.replace('T',' ').replace('Z',' UTC')));box.append(summary);
    box.append(paragraph('历史记录 · 只读 · 当时目录 '+snapshot.assessment.catalogVersion+' · 当时引擎 '+snapshot.assessment.engineVersion));
    box.append(paragraph([stageLabels[snapshot.profile.stage],educationLabels[snapshot.profile.education],snapshot.profile.major,snapshot.profile.term].filter(Boolean).join(' · ')));
    for(const goal of snapshot.profile.goals)box.append(paragraph(careerName(goal.careerId)+' → '+goal.regionCodes.map(regionName).join('、')));
    for(const item of snapshot.assessment.items)box.append(diagnosticItem(item));
    const evidence=snapshot.profile.evidence.filter(e=>e.title||e.note);if(evidence.length){box.append(el('h3','当时提交的证据'));for(const item of evidence)box.append(el('h4',item.title||item.requirementId),paragraph(item.note));}
    if(snapshot.assessment.tasks.length){box.append(el('h3','当时的任务'));for(const task of snapshot.assessment.tasks)box.append(paragraph(task.title+' · '+taskLabels[task.status]));}return box;
  }
  function historyPage():HTMLElement {
    const view=card('历史快照');view.append(paragraph('每次成功保存保留一份当时的档案与诊断。历史记录不会因当前规则或目标变化而重新计算。'));
    const snapshots=[...new Map(record.history.map(snapshot=>[snapshot.revision,snapshot])).values()].sort((a,b)=>b.revision-a.revision);
    if(!snapshots.length)view.append(paragraph('暂无历史快照'));
    else for(const snapshot of snapshots)view.append(snapshotDetail(snapshot));
    const danger=el('section',undefined,'gr-danger');danger.append(el('h3','删除成长档案'),paragraph('删除当前成长档案及全部历史快照。高考志愿和原求职模块记录不受影响。此操作完成后无法恢复。'));
    const confirmation=el('label',undefined,'gr-check'),check=el('input');check.type='checkbox';check.setAttribute('aria-label','我确认删除成长档案及全部历史快照');confirmation.append(check,doc.createTextNode('我确认删除成长档案及全部历史快照'));
    const removeButton=button('删除成长档案及历史',()=>void remove());removeButton.disabled=true;check.addEventListener('change',()=>{removeButton.disabled=!check.checked||!owner||!hydrated||busy;});danger.append(confirmation,removeButton);view.append(danger);return view;
  }
  function jobsPage():HTMLElement {
    const view=card('真实岗位');view.append(paragraph('把当前草稿与已收录招聘原文逐项对照。这里的记录不代表完整市场需求；毕业后实际招聘条件可能变化。'));
    let allComparisons;try {allComparisons=options.compare(draft,options.jobs());}catch(cause){errorMessage(cause);view.append(paragraph('岗位对照暂时无法计算，请稍后重试。'));return view;}
    const selectedRegions=[...new Set(draft.goals.flatMap(goal=>goal.regionCodes))];
    const currentSamples=allComparisons.filter(item=>item.status==='open'&&['certain','choice'].includes(item.regionState));
    const counts=el('details',undefined,'gr-snapshot gr-job-counts');counts.append(el('summary','所选地区 · 本站有效样本统计'));
    if(!selectedRegions.length)counts.append(paragraph('请先选择目标就业地区，再查看本站样本统计。'));
    else {
      const total=new Set<string>();
      for(const code of selectedRegions){
        const ids=new Set(currentSamples.filter(item=>item.matchedRegions.includes(code)).map(item=>publicJobKey(item.job.id,item.job.batch)));
        for(const id of ids)total.add(id);
        counts.append(paragraph(regionName(code)+'：'+ids.size+' 条'));
      }
      counts.append(paragraph('合计：'+total.size+' 条本站有效岗位样本（按岗位去重）'));
    }
    counts.append(paragraph('多地岗位可计入多个地区，合计按岗位去重；这是本站已收录且处于报名期内、地区明确或可选的岗位样本，不代表招聘人数或完整市场供给。0 仅表示本站当前符合条件的样本为 0。'),paragraph('计算时间：'+options.now().toISOString(),'gr-source'));view.append(counts);
    const scope=el('label',undefined,'gr-field'),scopeSelect=el('select');scope.append(el('span','岗位范围'));scopeSelect.setAttribute('aria-label','岗位范围');
    for(const [value,title] of [['current','当前可参考岗位'],['uncertain','待核验与未来岗位'],['history','已截止历史岗位'],['all','全部已收录样本']]){const option=el('option',title);option.value=value||'';scopeSelect.append(option);}
    scopeSelect.value=jobScope;scopeSelect.addEventListener('change',()=>{jobScope=scopeSelect.value;jobPage=1;render();});scope.append(scopeSelect);view.append(scope);
    const comparisons=allComparisons.filter(item=>jobScope==='all'||jobScope==='current'&&item.status==='open'&&['certain','choice'].includes(item.regionState)||jobScope==='history'&&item.status==='closed'||jobScope==='uncertain'&&item.status!=='closed'&&(item.status!=='open'||!['certain','choice'].includes(item.regionState)));
    if(!comparisons.length){
      if(jobScope==='current')view.append(paragraph('本站暂未收录符合条件的有效岗位'));
      view.append(paragraph('这个范围内暂无可参考的已收录岗位，不代表目标地区没有招聘机会。可切换范围查看历史或待核验样本，或浏览招聘目录。'),link('浏览现有招聘岗位','#positions'));return view;
    }
    const regionLabels={certain:'明确列出目标地区',choice:'包含目标地区，具体分配需确认',uncertain:'具体工作地待确认',outside:'不在目标地区'};
    const statusLabels={open:'报名期内',closed:'已截止',upcoming:'尚未开始',unknown:'招聘状态待核实'};
    const max=Math.max(1,Math.ceil(comparisons.length/12));jobPage=Math.min(jobPage,max);
    view.append(paragraph('已收录 '+comparisons.length+' 条对照记录 · 第 '+jobPage+' / '+max+' 页'));
    for(const comparison of comparisons.slice((jobPage-1)*12,jobPage*12)){
      const job=comparison.job,box=el('article',undefined,'gr-job');box.append(el('h3',job.title),paragraph(job.company));
      const tags=el('div',undefined,'gr-tags');tags.append(el('span',regionLabels[comparison.regionState],'gr-badge'),el('span',statusLabels[comparison.status],'gr-badge'));box.append(tags);
      box.append(paragraph('原文工作地：'+(job.location||'未提供')),paragraph('专业：'+(job.major||'未提供')+' · 学历：'+(job.education||'未提供')),paragraph('发布时间：'+(job.publishedAt||'未提供')+' · 截止时间：'+(job.deadline||'未提供')));
      box.append(paragraph('岗位信息核对时间：'+(job.verifiedAt||'未提供')));
      if(job.requirements)box.append(paragraph(job.requirements));
      for(const item of comparison.checks){const row=el('p',undefined,'gr-check-result');row.append(el('strong',item.label+'：'),badge(item.state),doc.createTextNode(' '+item.explanation));box.append(row);}
      const url=safeUrl(job.sourceUrl);if(url)box.append(link('查看招聘原文',url,true));else box.append(paragraph('来源链接不可用，请从招聘目录核对。'));
      if('legacyHref' in job&&typeof job.legacyHref==='string'&&/^#job\?id=[a-zA-Z0-9_-]+$/.test(job.legacyHref))box.append(doc.createTextNode(' · '),link('查看站内岗位详情',job.legacyHref));view.append(box);
    }
    const pagination=el('div',undefined,'gr-actions');const previous=button('上一页岗位',()=>{jobPage--;render();}),next=button('下一页岗位',()=>{jobPage++;render();});previous.disabled=jobPage<=1;next.disabled=jobPage>=max;pagination.append(previous,next);view.append(pagination);return view;
  }
  function feedbackPayload():string {
    if(!feedbackTime)feedbackTime=options.now().toISOString();
    return JSON.stringify({version:catalog.version,page:'growth/feedback',time:feedbackTime,errorCode:errorCode||'none',description:feedbackText},null,2);
  }
  function feedbackPage():HTMLElement {
    const view=card('使用反馈');view.append(paragraph('反馈只在本页生成，由你决定复制或下载，不会自动发送。自动内容仅含版本、页面、时间和错误码，不包含账号、档案、目标或作品链接。问题描述最多 3000 个字符，请勿填写个人信息。'));
    const label=el('label',undefined,'gr-field'),description=el('textarea');label.append(el('span','问题描述'));description.setAttribute('aria-label','问题描述');description.maxLength=6000;description.rows=4;description.value=feedbackText;label.append(description);view.append(label);
    const previewLabel=el('label',undefined,'gr-field'),preview=el('textarea');previewLabel.append(el('span','反馈预览'));preview.setAttribute('aria-label','反馈预览');preview.readOnly=true;preview.rows=12;preview.value=feedbackPayload();previewLabel.append(preview);view.append(previewLabel);
    description.addEventListener('input',()=>{feedbackText=description.value;preview.value=feedbackPayload();});
    const feedbackValid=()=>{if([...feedbackText].length<=3000)return true;setNotice('问题描述超过 3000 个字符，请缩短后再复制或下载。');return false;};
    const actions=el('div',undefined,'gr-actions');actions.append(button('复制反馈',()=>{if(!feedbackValid())return;void browser.navigator.clipboard?.writeText(preview.value).then(()=>setNotice('反馈已复制，可自行发送。')).catch(()=>{preview.focus();preview.select();setNotice('无法自动复制，已选中反馈，可手动复制或下载。');});if(!browser.navigator.clipboard){preview.focus();preview.select();setNotice('无法自动复制，已选中反馈，可手动复制或下载。');}},true),button('下载反馈 JSON',()=>{
      if(!feedbackValid())return;
      const url=URL.createObjectURL(new Blob([preview.value],{type:'application/json;charset=utf-8'}));downloadUrls.add(url);const anchor=link('下载',url);anchor.download='gaojiu-growth-feedback.json';doc.body.append(anchor);anchor.click();anchor.remove();setNotice('反馈文件已生成，请自行检查后发送。');
    }));view.append(actions);return view;
  }
  function render():void {
    if(disposed||!visible())return;
    root.classList.add('gr');root.replaceChildren();
    const header=el('header',undefined,'gr-hero');header.append(el('p','高就成长 · 外部测试版','gr-eyebrow'),el('h1','成长规划'),paragraph('从职业目标出发，记录证据，安排下一步。'));
    header.append(paragraph(catalog.careers.length+' 个试点职业 · '+catalog.regions.length+' 个试点地区 · 规则 '+catalog.version));root.append(header);
    const beta=el('aside',undefined,'gr-beta');beta.append(paragraph('测试版提供职业探索、学期行动与岗位条件对照，不提供录取概率、薪资预测或就业保证。成长档案独立保存，不会自动读取或导入原高考与求职资料。'));root.append(beta);
    const navigation=el('nav',undefined,'gr-nav');navigation.setAttribute('aria-label','成长规划导航');const current=currentPage();
    for(const [path,title] of pages){const item=link(title,'#growth'+(path?'/'+path:''));if(current===path)item.setAttribute('aria-current','page');navigation.append(item);}root.append(navigation);
    const status=paragraph(notice,'gr-status');status.setAttribute('role','status');status.dataset.growthStatus='';root.append(status);
    if(!initialized)root.append(paragraph('正在恢复登录状态…'));
    else if(!owner){const signIn=button('登录后保存',()=>account.signInUI());root.append(signIn);}
    if(owner&&!hydrated&&!busy){root.append(button('重新读取云端档案',()=>void reload(),true));}
    const views:Record<string,()=>HTMLElement>={'':overview,profile:profilePage,targets:targetsPage,evidence:evidencePage,gaps:gapsPage,tasks:tasksPage,history:historyPage,jobs:jobsPage,feedback:feedbackPage};
    const body=(views[current]||overview)();
    if(error){const alert=el('div',undefined,'gr-error');alert.setAttribute('role','alert');alert.dataset.growthError='';alert.append(paragraph(error));if(errorCode==='conflict'){const warning=el('label',undefined,'gr-check'),confirm=el('input');confirm.type='checkbox';warning.append(confirm,doc.createTextNode('我已保留未保存内容，同意重新读取云端版本'));const read=button('重新读取云端档案',()=>void reload());read.disabled=true;confirm.addEventListener('change',()=>read.disabled=!confirm.checked);alert.append(warning,read);}root.append(alert);}
    const region=el('div',undefined,'gr-content');region.setAttribute('aria-busy',String(busy));region.append(body);root.append(region);
    if(!['history','jobs','feedback'].includes(current))root.append(toolbar());
    root.append(paragraph(dirty?'当前有未保存修改。预览不会创建历史快照。':record.current?'当前保存版本 '+record.revision+'；可以修改后另存新版本。':'首次填写后请主动保存。'));
    if(busy)root.querySelectorAll<HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement|HTMLButtonElement>('input,select,textarea,button').forEach(input=>input.disabled=true);
    queueMicrotask(revealActiveTab);
  }
  function revealActiveTab():void {if(disposed||!visible())return;const nav=root.querySelector<HTMLElement>('.gr-nav'),active=nav?.querySelector<HTMLElement>('[aria-current="page"]');if(nav&&active)nav.scrollLeft=active.offsetLeft-nav.offsetLeft-(nav.clientWidth-active.offsetWidth)/2;}
  const onRoute=()=>{if(visible()&&owner&&!hydrated&&!busy)void reload();else render();};browser.addEventListener('hashchange',onRoute);
  browser.addEventListener('resize',revealActiveTab);
  const unsubscribe=account.subscribe(ownerChanged);
  render();void account.ready().then(()=>{if(!disposed)ownerChanged(account.user());}).catch(cause=>{if(!disposed){initialized=true;errorMessage(cause);render();}});
  return {render,dispose:()=>{if(disposed)return;disposed=true;epoch++;browser.removeEventListener('hashchange',onRoute);browser.removeEventListener('resize',revealActiveTab);if(typeof unsubscribe==='function')unsubscribe();for(const url of downloadUrls)URL.revokeObjectURL(url);downloadUrls.clear();draft=emptyProfile();record=emptyRecord();privacyConfirmed=false;root.replaceChildren();}};
}
