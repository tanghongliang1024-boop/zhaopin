import {careers,nationalRegions,atlasJobs,queryAtlasJobs,fieldDeployment,recruitmentRule,pilotSources} from '../../career-atlas-v4';
import {reviewedWindow,careers as archivedCareers} from '../../graduation';
import type {Condition,Facts,Fact,Job,RecruitmentKind} from '../../graduation';
import {esc,option,external,statusNames,kindNames,textFor} from './html';
export interface EvidenceSelection {facts:Facts; evidence:readonly string[]; tasks:readonly {key:string;label:string;requirementId:string}[]; careerId:string}
export interface PublicActions {
  add(job:Job):void;
  view(job:Job):void;
  locateGrowth():void;
  confirmTask(key:string):void;
  taskRequirement(key:string):{careerId:string;requirementId:string}|undefined;
}
const fields = {education:'学历',major:'专业',experience:'经验',certificate:'证书与时点',location:'工作地',shift:'班次',salary:'薪资口径'} as const;
const edu = [['college','专科'],['bachelor','本科'],['master','硕士'],['doctor','博士']];
const unique = (j:Job)=>JSON.stringify([j.id,j.batch]);
export function mountPublic(doc:Document,actions:PublicActions,now:()=>Date){
  const root=doc.getElementById('v3-find')!, filters=doc.getElementById('v3-filters')!, result=doc.getElementById('v3-results')!;
  const detail=doc.getElementById('v3-detail')!, compare=doc.getElementById('v3-compare')!;
  const disposals:(()=>void)[]=[];
  function listen(el:HTMLElement,event:string,fn:EventListener){el.addEventListener(event,fn);disposals.push(()=>el.removeEventListener(event,fn));}
  let chosen:Job|null=null, evidence:EvidenceSelection|null=null, pageSize=18;
  let ownFacts:Record<string,Fact>={};
  const picks = new Map<string,Job>();
  const params=new URLSearchParams(doc.defaultView?.location.search??'');
  const requested=params.get('career');
  const requestedCohort=params.get('cohort')??'';
  const cohorts=new Set(['2027','2026','2028']);
  if(/^20\d{2}$/.test(requestedCohort))cohorts.add(requestedCohort);
  const records = new Map(atlasJobs.map(j=>[unique(j),j]));
  filters.innerHTML=`<label>职业<select id="v3-career">${option('','全部职业')}${careers.map(c=>option(c.id,c.name)).join('')}</select></label>
<label id="v3-direction-label" hidden>职业方向<select id="v3-direction">${option('','全部方向')}${option(fieldDeployment.id,fieldDeployment.name)}</select></label>
<label>工作省份<select id="v3-province">${option('','全国')}${[...new Set(nationalRegions.map(r=>r.province))].map(p=>option(p,p)).join('')}</select></label>
<label>工作地区<select id="v3-region">${option('','全部地区')}${nationalRegions.map(r=>option(r.code,r.province+' · '+r.name)).join('')}</select></label>
<label>招聘类型<select id="v3-kind">${option('','全部类型')}${Object.entries(kindNames).map(([v,l])=>option(v,l)).join('')}</select></label>
<label>毕业届别<select id="v3-cohort">${[...cohorts].map(y=>option(y,y+' 届',y===requestedCohort)).join('')}</select></label>
<label>岗位条件<input id="v3-condition" type="search" placeholder="岗位名称、学历、专业或经验"></label>
<label><span>报名状态</span><span><input id="v3-open" type="checkbox"> 仅看当届可投</span></label>`;
  const field=(id:string)=>doc.getElementById(id) as HTMLSelectElement;
  const select=(id:string)=>field(id).value;
  if(requested===fieldDeployment.id){
    field('v3-career').value=fieldDeployment.parent;
    field('v3-direction').value=fieldDeployment.id;
  }else if(requested&&careers.some(c=>c.id===requested))field('v3-career').value=requested;
  const requestedRegion=nationalRegions.find(region=>region.code===params.get('region'));
  if(requestedRegion)field('v3-region').value=requestedRegion.code;
  const clientKey=(job:Job)=>esc(unique(job));
  function button(job:Job,action:string,label:string){return `<button type="button" data-job-key="${clientKey(job)}" data-action="${action}">${label}</button>`;}
  function renderResults(){
    const parent=select('v3-career');
    const direction=parent===fieldDeployment.parent?select('v3-direction'):'';
    doc.getElementById('v3-direction-label')!.hidden=parent!==fieldDeployment.parent;
    const careerId=direction||parent,regionCode=select('v3-region'),kind=select('v3-kind') as RecruitmentKind|'';
    const cohort=Number(select('v3-cohort')),openOnly=(doc.getElementById('v3-open') as HTMLInputElement).checked;
    const province=select('v3-province');
    const data=queryAtlasJobs({at:now().toISOString(),cohort,openOnly,...(careerId?{careerId}:{}),...(province?{province}:{}),...(regionCode?{regionCode}:{}),...(kind?{kind}:{})});
    for(const {job} of data.items) records.set(unique(job),job);
    const term = select('v3-condition').trim().toLowerCase();
    const all = data.items.filter(({job}) => {
      const searchable = [job.title, job.company, job.training, job.onsite,
        ...Object.keys(fields).map(key => job[key as keyof typeof fields])];
      return !term || searchable.some(text => text?.toLowerCase().includes(term));
    });
    const coverage={complete:'盘点完成',partial:'盘点未完成',unreviewed:'尚未盘点',unavailable:'来源暂不可读'}[data.coverage];
    const matchingOpenCount=all.filter(row=>row.eligible).length;
    const heading=data.coverage==='complete'?`本站已核验可投 ${matchingOpenCount} 条`:
      matchingOpenCount?`已核验可投至少 ${matchingOpenCount} 条 · ${coverage}`:coverage;
    const c=direction?archivedCareers.find(c=>c.id===direction):careers.find(c=>c.id===parent);
    const boardLink=parent?`<p><a href="./index.html#positions?career=${esc(encodeURIComponent(parent))}">${direction?'查看招聘端 AI 应用方向所属职业的岗位':'查看招聘端同职业岗位'}</a></p>`:'';
    result.innerHTML=`${c?`<aside><b>${esc(c.name)}</b> · ${esc(c.evidence)}${c.aiSupport?`<p>AI 可辅助 · ${esc(c.aiSupport)}</p>`:''}${c.onsite?`<p>现场任务 · ${esc(c.onsite)}</p>`:''}</aside>`:''}${boardLink}
    <p><b>${esc(heading)}</b> · ${esc(cohort)} 届</p><p class="muted">${esc(data.coverageReason)} ${external(data.searchUrl,'查找招聘原文')}</p>
    <small>盘点版本 ${esc(data.catalogVersion)} · 数据截至 ${esc(data.asOf)}${data.lastCheckedAt?' · 最近核验 '+esc(data.lastCheckedAt):''}</small>
    <div class="job-grid">${all.slice(0,pageSize).map(({job,status,eligible})=>`<article data-job-id="${esc(job.id)}"><small>${esc(kindNames[job.kind])} · ${esc(eligible?'本届可投':statusNames[status])} · ${esc(job.cohorts.join('、')||'届别待核实')}</small><h3>${esc(job.title)}</h3><p>${esc(job.company)}<br>${esc(textFor(job.location))}</p><small>${esc(job.batch)} · ${external(job.sourceUrl,'招聘原文',job.title+'的招聘原文')}</small><div class="actions">${button(job,'detail','查看岗位')}${button(job,'pick',picks.has(unique(job))?'移出比较':'加入比较')}</div></article>`).join('')}</div>
    ${all.length===0?'<p>当前筛选下暂无可展示的具体职位。</p>':''}${all.length>pageSize?'<button type="button" data-more>显示更多岗位</button>':''}`;
  }
  function renderCompare(){
    const list=[...picks.values()];
    compare.innerHTML=`<h2>比较岗位</h2>${list.length?`<div class="table-scroll" tabindex="0" aria-label="岗位条件比较"><table><thead><tr><th>条件</th>${list.map(j=>`<th scope="col">${esc(j.title)} · ${esc(j.company)}</th>`).join('')}</tr></thead><tbody>
    ${(Object.entries(fields) as [keyof typeof fields,string][]).map(([k,l])=>`<tr><th scope="row">${l}</th>${list.map(j=>`<td>${esc(textFor(j[k]))}</td>`).join('')}</tr>`).join('')}
    <tr><th>届别</th>${list.map(j=>`<td>${esc(j.cohorts.join('、')||'待核实')}</td>`).join('')}</tr>
    <tr><th>操作</th>${list.map(j=>`<td>${button(j,'detail','查看岗位')} ${button(j,'add','加入待投递')} ${button(j,'pick','移出比较')}</td>`).join('')}</tr></tbody></table></div>`:'<p class="muted">在岗位旁选择“加入比较”，即可逐项核对学历、证书、班次和薪资口径。</p>'}`;
  }
  function requirementInput(condition:Condition,quote:string){
    const {key}=condition;
    const values=Array.isArray(condition.value)?condition.value:[String(condition.value)];
    const minimum=condition.operator==='atLeast'&&key!=='education';
    const label=({education:'本人学历',major:'本人专业',cohort:'本人毕业届别',experienceMonths:'本人累计相关工作月数',shift:'本人可接受轮班',fullTime:'全日制学习经历',processInternship:'有工艺或组装相关实习','electrical-drawing':'具备二次电气原理图识图能力','dev-code':'具备公告要求的软件开发能力',travel:'本人可接受出差'} as Record<string,string>)[key]??key.replace(/^experienceMonths:/,'本人累计工作月数 · ').replace(/^employerWaiver:/,'招聘方已确认放宽要求 · ').replace(/^cert:/,'本人持证 · ').replace(/^authorization:/,'单位授权 · ');
    const value=ownFacts[key]?.value??'';
    const choices = key==='education'?edu:
      typeof condition.value==='boolean'?[['true','是'],['false','否']]:[];
    const input=choices.length?`<select data-fact="${esc(key)}">${option('','未填写')}${choices.map(([v,l])=>option(v!,l!,String(value)===v)).join('')}</select>`:
      `<input data-fact="${esc(key)}" type="${minimum||key==='cohort'?'number':'text'}" ${minimum?'min="0"':''} value="${esc(value)}" placeholder="${esc(values.slice(0,3).join(' / '))}">`;
    return `<label>${esc(label===key?quote:label)}${input}</label>`;
  }
  function renderDetail(){
    const instant=now();
    const j=chosen&&reviewedWindow(chosen,instant.getTime());detail.hidden=!j;if(!j){detail.replaceChildren();return;}
    const matched=evidence&&j.careerIds.includes(evidence.careerId)?evidence:null;
    const facts={...matched?.facts,...ownFacts};
    const rule=recruitmentRule(j,pilotSources),basis=rule.basis;
    const assessment=rule.assess(facts);
    const mapping=j.learningTask?actions.taskRequirement(j.learningTask):undefined;
    const gap=mapping&&assessment.items.some(i=>i.requirement.id===mapping.requirementId&&i.label==='明确缺口');
    const suggestion=mapping&&gap&&matched?.careerId===mapping.careerId
      ? matched.tasks.find(t=>t.requirementId===mapping.requirementId) : undefined;
    const conditions=new Map(j.requirements.flatMap(r=>r.conditions.map(c=>[c.key,{condition:c,quote:r.quote}] as const)));
    const current=queryAtlasJobs({at:instant.toISOString(),cohort:Number(select('v3-cohort'))}).items.find(e=>unique(e.job)===unique(j));
    const note=current?statusNames[current.status]:'当前版本待核实';
    detail.innerHTML=`<small>${esc(j.company)} · ${esc(j.batch)}</small><h2>${esc(j.title)}</h2><p>${esc(note)} · ${esc(j.timingEvidence)}</p>
    <dl>${(Object.entries(fields) as [keyof typeof fields,string][]).map(([k,label])=>`<dt>${label}</dt><dd>${esc(textFor(j[k]))}</dd>`).join('')}<dt>招聘人数</dt><dd>${esc(j.headcount??'未列明')}</dd><dt>报名期间</dt><dd>${esc(j.opensAt||'未列明')} 至 ${esc(j.closesAt||'未列明')}</dd></dl>
    ${basis?`<p>${esc(basis.publisher)} · ${esc(basis.publishedAt)} · 岗位代码 ${esc(basis.jobCode)} · ${external(basis.directoryUrl,basis.professionalDirectory)}</p>`:''}
    ${j.classificationEvidence?`<p><b>职业归类依据</b> · ${esc(j.classificationEvidence)}</p>`:''}
    <p>${external(j.sourceUrl,'查看招聘原文')} · 核验 ${esc(j.verifiedAt)} · 版本 ${esc(j.version)}</p>
    ${j.training?`<p>培养方式 · ${esc(j.training)}</p>`:''}${j.onsite?`<p>现场职责 · ${esc(j.onsite)}</p>`:''}<h3>个人条件核对</h3><p>${esc(j.reviewNote&&assessment.summary!=='有明确缺口'?'需要核实':assessment.summary)}</p>
    ${j.reviewNote?`<p class="muted">核对提示 · ${esc(j.reviewNote)}</p>`:''}
    ${assessment.items.map(i=>`<article><b>${esc(i.label)}</b> · ${i.requirement.priority==='preferred'?'优先项':'硬条件'}<p>${esc(i.requirement.quote)}</p><small>${esc(i.detail)}</small></article>`).join('')}
    ${conditions.size?`<form data-facts><fieldset><legend>补充此次比较的本人信息</legend><div class="grid">${[...conditions.values()].map(c=>requirementInput(c.condition,c.quote)).join('')}</div><button>重新核对</button></fieldset></form>`:''}
    ${matched?`<p>已带入本人选择的成长档案。</p>${matched.evidence.map(e=>`<p>本人材料 · ${esc(e)}</p>`).join('')}`:''}
    <div class="actions"><button data-growth type="button">选择成长档案</button>${button(j,'pick',picks.has(unique(j))?'移出比较':'加入比较')}${button(j,'add','加入待投递')}
    ${suggestion?`<span>${esc(suggestion.label)}</span><button data-task="${esc(suggestion.key)}" type="button">确认加入成长计划</button>`:''}</div>`;
  }
  function clearPrivate(leavingAccount:boolean){
    ownFacts={};evidence=null;
    if(leavingAccount){picks.clear();chosen=null;renderCompare();renderResults();}
    renderDetail();
  }
  function doClick(event:Event) {
    const el=(event.target as HTMLElement).closest<HTMLElement>('button');if(!el)return;
    if(el.hasAttribute('data-growth')){actions.locateGrowth();return;}
    if(el.dataset.task){actions.confirmTask(el.dataset.task);return;}
    if(el.hasAttribute('data-more')){pageSize+=18;renderResults();return;}
    const j=records.get(el.dataset.jobKey??'');if(!j)return;
    if(el.dataset.action==='detail'){chosen=j;renderDetail();detail.focus();actions.view(j);}
    if(el.dataset.action==='add')actions.add(j);
    if(el.dataset.action==='pick'){const k=unique(j);if(picks.has(k))picks.delete(k);else picks.set(k,j);renderCompare();renderDetail();renderResults();}
  }
  for(const el of [root,detail,compare])listen(el,'click',doClick);
  listen(filters,'change',e=>{
    // Text filtering already ran on input. Replacing cards on blur would discard the first click.
    if((e.target as HTMLElement).id==='v3-condition')return;
    if((e.target as HTMLElement).id==='v3-career')field('v3-direction').value='';
    if((e.target as HTMLElement).id==='v3-province'){
      const province=select('v3-province'),previous=select('v3-region');
      const region=doc.getElementById('v3-region') as HTMLSelectElement;
      region.innerHTML=option('','全部地区')+nationalRegions.filter(r=>!province||r.province===province).map(r=>option(r.code,r.province+' · '+r.name,r.code===previous)).join('');
    }
    pageSize=18;chosen=null;renderDetail();renderResults();
  });
  listen(filters,'input',e=>{if((e.target as HTMLElement).id==='v3-condition')renderResults();});
  listen(detail,'submit',e=>{e.preventDefault();const form=e.target as HTMLFormElement;for(const input of form.querySelectorAll<HTMLInputElement|HTMLSelectElement>('[data-fact]')){
    const k=input.dataset.fact!,str=input.value.trim();if(!str){delete ownFacts[k];continue;}
    const value=input.type==='number'?Number(str):(str==='true'?true:(str==='false'?false:str));
    ownFacts[k]={value,source:'self'};
  }renderDetail();});
  renderCompare();renderResults();
  return {showJob(j:Job){chosen=j;renderDetail();detail.focus();},addComparison(j:Job){picks.set(unique(j),j);renderCompare();renderDetail();renderResults();compare.scrollIntoView();},clearPrivate,setEvidence(next:EvidenceSelection|null){evidence=next;renderDetail();},dispose(){for(const fn of disposals)fn();}};
}
