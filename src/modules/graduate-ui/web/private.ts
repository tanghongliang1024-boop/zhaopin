import type {AccountPort} from '../../../contracts/growth';
import {atlasJobs as jobs,nationalRegions,careers,fieldDeployment} from '../../career-atlas-v4';
import {requirementOrigin,type Job} from '../../graduation';
import {esc,external,option,selectValue,stages} from './html';
import type {EvidenceSelection} from './public';
import {coverageReport} from './coverage-report';
import {trackedJob as resolveTrackedJob} from '../application/tracked-job';

interface Application {
  id:string;jobId:string;batch:string;attempt:number;stage:string;reason?:string;interviewAt?:string;
  snapshot?:Record<string,unknown>|null;applicationIntent?:string;
}
interface Outcome {status:'seeking'|'employed'|'other';workRegion?:string;month?:string;source?:string;employer?:string;applicationId?:string}
interface Choice {revision:number;careerId:string;label:string}
interface Legacy {key:string;title:string;company:string;stage:string;candidates:readonly {jobId:string;batch:string}[]}
interface Workspace {revision:number;applications:Application[];outcome:Outcome|null;statsConsent:boolean;growthLink:Omit<Choice,'label'>|null;firstIntent:string|null}
interface Metric {metric:string;group:string;dimension?:'all'|'career'|'region';status:string;numerator?:number;denominator?:number}
interface Metrics {month:string;state:string;groups:Metric[];correctionRate?:{status:string;numerator:number;denominator:number}}
type Command=Record<string,unknown>&{type:string};
export interface Services {
  account:AccountPort;
  rpc(name:string,args:Record<string,unknown>):Promise<unknown>;
  choices():Promise<Choice[]>;
  evidence(revision:number,careerId:string):Promise<Omit<EvidenceSelection,'careerId'>>;
  confirmTask(revision:number,careerId:string,key:string,id:string):Promise<void>;
  legacy():Legacy[];
  id():string;
  now():Date;
}
interface Pending {owner:string;id:string;command:Command;revision:number}
const regionName=(code:string|undefined)=>nationalRegions.find(r=>r.code===code)?.name??code??'未知';
const regionOptions=(v?:string|null)=>option('','未知或未填写')+nationalRegions.map(r=>option(r.code,r.province+' · '+r.name,r.code===v)).join('');

const workspace=(value:unknown):Workspace=>{
  if(!value||typeof value!=='object'||!('revision' in value)||!Number.isSafeInteger(value.revision)||!('applications' in value)||!Array.isArray(value.applications))throw Error('服务器尚未返回有效的求职记录。');
  return value as Workspace;
};
const errText=(e:unknown)=>e instanceof Error&&/[\u4e00-\u9fff]/.test(e.message)?e.message:'请求未完成，请重试。';
const summaryFields:Readonly<Record<string,string>>={title:'职位',company:'单位',location:'公告工作地',education:'学历',major:'专业',experience:'经验',certificate:'证书',salary:'薪资',shift:'班次',version:'职位版本',sourceUrl:'来源',reason:'确认时选岗理由',intent:'确认时意向',confirmedAt:'确认时间',timingEvidence:'报名依据',termsAt:'条款时点',revision:'档案版本',careerId:'职业目标',ruleVersion:'规则版本'};
function careerName(id:string) {
  return id===fieldDeployment.id?fieldDeployment.name:careers.find(c=>c.id===id)?.name??id;
}
function snapshotFields(snapshot:Record<string,unknown>,depth=0):string {
  if(depth>2)return '';
  return Object.entries(snapshot).map(([key,value])=>{
    if(value===null||value==='')return '';
    if(value&&typeof value==='object'&&!Array.isArray(value))return snapshotFields(value as Record<string,unknown>,depth+1);
    if(key==='requirements'&&Array.isArray(value))return value.flatMap(r=>r&&typeof r.quote==='string'?[`<dt>${requirementOrigin(r)==='editorial'?'核对提示':'招聘条件'}</dt><dd>${esc(r.quote)}</dd>`]:[]).join('');
    return summaryFields[key]&&['string','number'].includes(typeof value)?`<dt>${summaryFields[key]}</dt><dd>${esc(value)}</dd>`:'';
  }).join('');
}

export function mountPrivate(doc:Document,svc:Services,displayEvidence:(x:EvidenceSelection|null)=>void,clearPrivate:(leavingAccount:boolean)=>void,compareJob:(j:Job)=>void,showJob:(j:Job)=>void){
  const host=doc.getElementById('v3-personal')!, status=doc.getElementById('v3-message')!;
  let owner:string|null=null,epoch=0,request=0,pickerRequest=0,loading=false,busy=false,conflict=false;
  let state:Workspace|null=null,retry:Pending|null=null,choices:Choice[]|null=null,metrics:Metrics|null=null,withdrawing=false,legacy:Legacy[]=[];
  let pickerSelection='',confirmedChoice:Choice|null=null,reportRequest=0;
  let alive=true,guestIntent:Job|null=null,needsRecheck=false,resumeChoice:Choice|null=null;
  const loginDialog=doc.getElementById('accountDialog') as HTMLDialogElement|null;
  const cancelGuestIntent=()=>{if(!svc.account.user())guestIntent=null;};
  loginDialog?.addEventListener('close',cancelGuestIntent);
  const message=(s:string)=>{status.textContent=s;};
  const active=(v:number,id:string|null)=>alive&&epoch===v&&owner===id&&svc.account.user()?.id===id;
  const trackedJob=(identity:{jobId:string;batch:string})=>resolveTrackedJob(identity,jobs,svc.now());
  const readJob=(a:Application)=>trackedJob(a)?.title??a.jobId;
  function formApplication(a:Application){
    const j=trackedJob(a);
    return `<article data-app="${esc(a.id)}"><h4>${esc(readJob(a))} · 第 ${esc(a.attempt)} 次申请</h4><small>${esc(a.batch)} · ${esc(a.stage)}</small>
    ${j?`<button type="button" data-compare-app="${esc(a.id)}">在比较表查看</button>`:''}<form data-change="${esc(a.id)}"><div class="grid">
    <label>投递阶段<select name="stage" aria-label="投递阶段">${stages.map(s=>option(s,s,a.stage===s)).join('')}</select></label>
    <label>申请时意向<select name="intent">${regionOptions(a.applicationIntent)}</select></label>
    <label>面试时间<input name="interviewAt" type="datetime-local" value="${esc(a.interviewAt?.slice(0,16))}"></label></div>
    ${!a.snapshot&&j?`<details><summary>当前公告条件 · ${esc(j.version)}</summary><p>${esc(j.company)} · ${esc(j.location)}</p>${j.reviewNote?`<p>核对提示 · ${esc(j.reviewNote)}</p>`:''}${j.requirements.map(r=>`<p>${esc(r.quote)}</p>`).join('')}${external(j.sourceUrl,'查看招聘原文')}</details>`:''}<label>选岗理由<textarea name="reason" maxlength="1000">${esc(a.reason)}</textarea></label>
    ${!a.snapshot&&j?`<label><input type="checkbox" name="current" value="${esc(j.version)}"> 我确认当前展示的条款是实际提交时的条款</label>`:''}
    <div class="actions"><button class="primary">保存进度</button>${j?`<button type="button" data-again="${esc(a.id)}">再次申请</button>`:''}</div></form>
    <details><summary>申请时的依据</summary>${a.snapshot?`${a.snapshot.applicationTermsRetained!==true?'<p>申请时条款未留存</p><p>以下为确认时看到的版本。</p>':'<p>本人已确认申请时条款</p>'}${a.snapshot.growthRevoked===true?'<p>关联材料已撤回</p>':''}<dl>${snapshotFields(a.snapshot)}</dl>`:'<p>申请时条款未留存</p>'}<p>申请时意向 · ${esc(regionName(a.applicationIntent))}</p></details></article>`;
  }
  function outcomeForm(o:Outcome|null,apps:Application[]){
    return `<form id="v3-outcome"><h3>去向回填</h3><label>去向状态<select name="status" aria-label="去向状态">${[['','请选择'],['seeking','继续求职'],['employed','已入职'],['other','其他去向']].map(([k,v])=>option(k!,v!,o?.status===k)).join('')}</select></label>
    <div class="grid" data-employed ${o?.status==='employed'?'':'hidden'}><label>实际工作地<select name="workRegion">${regionOptions(o?.workRegion)}</select></label><label>入职月份<input type="month" name="month" value="${esc(o?.month)}"></label>
    <label>机会来源<select name="source">${option('','未知')}${option('external','站外机会',o?.source==='external')}${option('internal','站内岗位',o?.source==='internal')}</select></label>
    <label>关联申请<select name="applicationId">${option('','独立记录')}${apps.map(a=>option(a.id,readJob(a)+' · '+a.batch,o?.applicationId===a.id)).join('')}</select></label>
    <label>单位（选填，仅本人可见）<input name="employer" maxlength="180" value="${esc(o?.employer)}"></label></div>
    <div class="actions"><button>保存去向</button>${o?`<button type="button" data-withdraw>撤回去向</button>`:''}
    ${withdrawing?'<button type="button" data-confirm-withdraw>确认撤回去向</button><button type="button" data-cancel-withdraw>取消</button>':''}</div></form>`;
  }
  function growth(w:Workspace){
    return `<section aria-label="成长档案授权"><h3>成长档案</h3>${w.growthLink?`<p>已授权 · ${esc(careerName(w.growthLink.careerId))} · 版本 ${w.growthLink.revision}</p><button type="button" data-revoke>撤回档案授权</button>`:'<p>可以直接跟踪岗位，也可以选择一版档案对照条件。</p>'}
    <button type="button" data-choices>选择档案版本</button>${choices?choices.length?`<label>目标与版本<select id="v3-choice">${option('','请选择')}${choices.map((c,i)=>option(String(i),c.label,String(i)===pickerSelection)).join('')}</select></label><button type="button" data-apply>确认带入所选档案</button>`:'<p>暂没有可带入的成长目标。</p>':''}
    <a href="./index.html#growth">打开成长规划</a></section>`;
  }
  function report(m:Metrics){
    const rate=m.correctionRate;
    const ratio=rate?.status==='ok'&&rate.denominator>0?`${rate.numerator} / ${rate.denominator}（${Number((100*rate.numerator/rate.denominator).toFixed(1))}%）`:'暂无可计算数据';
    const labels:Record<string,string>={viewToAdd:'选岗后加入待投递',interviewToOutcome:'面试后回填',externalOutcome:'独立站外回填'};
    return `<div data-private-report>${coverageReport(svc.now().toISOString())}<p>${esc(m.month)} · ${m.state==='observing'?'观察中':'已结束观察'}</p>
      <p>岗位纠错率 · ${esc(ratio)}</p>
      ${m.groups.map(g=>{
        const group=g.dimension==='career'?careerName(g.group):g.dimension==='region'?regionName(g.group):g.group;
        const value=g.status==='suppressed'?'样本不足':g.status==='empty'?'暂无可计算数据':String(g.numerator)+(g.denominator===undefined?'':' / '+g.denominator);
        return `<p>${esc(labels[g.metric]??g.metric)} · ${esc(group)} · ${esc(value)}</p>`;
      }).join('')}</div>`;
  }
  function invalidateReport(){
    reportRequest++;metrics=null;host.querySelector('[data-private-report]')?.remove();
  }
  function toggleReport(e:Event){
    const pane=e.target as HTMLDetailsElement;
    if(pane.matches('[data-operator]')&&pane.isConnected&&!pane.open)invalidateReport();
  }
  function suspendPrivate(){
    invalidateReport();
    if(owner&&(confirmedChoice||state?.growthLink)){
      needsRecheck=true;resumeChoice=confirmedChoice??resumeChoice;confirmedChoice=null;
      pickerRequest++;displayEvidence(null);
    }
  }
  async function resumePrivate(){
    if(!needsRecheck||!owner||busy||loading||doc.visibilityState==='hidden')return;
    needsRecheck=false;
    const restore=resumeChoice,who=owner,session=epoch,ticket=++pickerRequest;resumeChoice=null;
    await reload();
    if(!restore||!active(session,who)||ticket!==pickerRequest||state?.growthLink?.revision!==restore.revision||state.growthLink.careerId!==restore.careerId)return;
    try{
      const data=await svc.evidence(restore.revision,restore.careerId);
      if(active(session,who)&&ticket===pickerRequest){confirmedChoice=restore;displayEvidence({...data,careerId:restore.careerId});}
    }catch(e){if(active(session,who)&&ticket===pickerRequest)message(errText(e));}
  }
  function visibilityChanged(){if(doc.visibilityState==='hidden')suspendPrivate();else void resumePrivate();}
  doc.addEventListener('visibilitychange',visibilityChanged);
  doc.defaultView?.addEventListener('blur',suspendPrivate);doc.defaultView?.addEventListener('focus',resumePrivate);
  host.addEventListener('toggle',toggleReport,true);
  function render(){
    if(!owner){host.innerHTML='<p>登录后可保存申请、回填去向，并管理档案授权。</p><button type="button" data-login>登录 / 注册</button>';return;}
    if(!state){host.innerHTML=loading?'<p>正在读取个人记录…</p>':'<button type="button" data-reload>重新读取个人记录</button>';return;}
    const w=state;
    host.innerHTML=`<div class="actions">${(conflict||!busy)?'<button type="button" data-reload>重新读取</button>':''}${retry?'<button type="button" data-retry>重试未同步操作</button><button type="button" data-dismiss-retry>放弃重试并核对云端</button>':''}</div>
    <form data-intent><h3>求职意向</h3><label>最初意向地区<select name="region" ${w.firstIntent?'disabled':''}>${regionOptions(w.firstIntent)}</select></label>${w.firstIntent?'':'<button>保存最初意向</button>'}</form>
    ${growth(w)}
    <div id="v3-applications"><h3>我的投递</h3>${w.applications.map(formApplication).join('')||'<p>从岗位详情或比较页加入第一条待投递记录。</p>'}</div>
    ${outcomeForm(w.outcome,w.applications)}
    <div><h3>统计授权</h3><p>自愿参加后才记录选岗与回填事件。退出后移除统计贡献，保留个人求职记录。</p><button type="button" data-consent>${w.statsConsent?'退出统计':'同意参与统计'}</button></div>
    <details><summary>关联旧投递记录</summary><p>${legacy.length?'请核对原记录、批次和职位，再选择关联。':'当前账号暂无可显示的旧投递记录。'}</p>${legacy.map((l,i)=>`<article>${esc(l.title)} · ${esc(l.company)} · ${esc(l.stage)}${l.candidates.length?`<label>候选职位<select data-old-select="${i}">${option('','请选择')}${l.candidates.map((c,n)=>option(String(n),(trackedJob(c)?.title??c.jobId)+' · '+c.batch)).join('')}</select></label><button type="button" data-link-old="${i}">确认关联</button>`:'<p>历史岗位待关联</p>'}</article>`).join('')}<a href="./index.html#tracking">回看旧投递记录</a></details>
    <details data-operator><summary>运营月报</summary><form data-metrics><label>统计月份<input type="month" required name="month" value="${esc(metrics?.month.slice(0,7)??svc.now().toISOString().slice(0,7))}"></label><button>读取授权月报</button></form>
    ${metrics?report(metrics):''}</details>`;
    host.querySelectorAll<HTMLButtonElement>('button').forEach(b=>{if(!b.hasAttribute('data-reload')&&!b.hasAttribute('data-retry')&&!b.hasAttribute('data-dismiss-retry'))b.disabled=busy||loading||!!retry||conflict; else b.disabled=busy||loading;});
  }
  async function reload(){
    if(!owner)return;const ticket=++request,session=epoch,who=owner;
    loading=true;render();
    try{
      const fresh=workspace(await svc.rpc('read_job_workspace_v3',{}));
      if(!active(session,who)||ticket!==request)return;
      state=fresh;legacy=svc.legacy();conflict=false;
      if(!fresh.growthLink||confirmedChoice?.revision!==fresh.growthLink.revision||confirmedChoice.careerId!==fresh.growthLink.careerId){confirmedChoice=null;displayEvidence(null);}
      if(guestIntent){const job=guestIntent;guestIntent=null;loginDialog?.close();showJob(job);message('已登录，请核对原岗位并再次点击“加入待投递”确认保存。');}
      else if(!retry)message('');
    }catch(e){if(active(session,who)&&ticket===request){state=null;message(errText(e));}}
    finally{if(active(session,who)&&ticket===request){loading=false;render();}}
  }
  async function send(p:Pending,quiet=false):Promise<boolean>{
    if(!state||busy||loading||conflict||p.owner!==owner)return false;
    const cell=epoch,who=owner;busy=true;retry=null;
    if(!quiet){message('正在同步…');render();}
    try{
      const fresh=workspace(await svc.rpc('mutate_job_workspace_v3',{p_expected_revision:p.revision,p_command_id:p.id,p_command:p.command}));
      if(!active(cell,who))return false;
      state=fresh;retry=null;withdrawing=false;
      if(!fresh.growthLink){confirmedChoice=null;displayEvidence(null);}
      if(!quiet){metrics=null;reportRequest++;}
      if(!quiet)message('已同步');return true;
    }catch(e){
      if(active(cell,who)){
        const code=(e as {code?:string}).code;
        if(code==='conflict'){conflict=true;message('未同步。云端已有更新，请重新读取后核对。');}
        else if(code==='validation'||code==='session'||code==='paused'){message('未同步。'+errText(e));}
        else{retry=p;message('未同步。请恢复网络后重试。');}
      }
      return false;
    }finally{if(active(cell,who)){busy=false;if(!quiet||retry||conflict)render();}}
  }
  function command(c:Command,quiet=false):Promise<boolean>{
    if(!owner){svc.account.signInUI();return Promise.resolve(false);}
    if(!state||loading||busy||retry||conflict){if(!quiet)message('请先完成当前同步或重新读取。');return Promise.resolve(false);}
    return send({owner,id:svc.id(),command:c,revision:state.revision},quiet);
  }
  function sessionChanged(){
    const next=svc.account.user()?.id??null;
    if(next===owner)return;
    const leavingAccount=owner!==null;
    owner=next;epoch++;request++;pickerRequest++;state=null;retry=null;choices=null;metrics=null;legacy=[];busy=false;loading=false;conflict=false;withdrawing=false;confirmedChoice=null;resumeChoice=null;needsRecheck=false;pickerSelection='';clearPrivate(leavingAccount);message('');render();
    if(owner)void reload();
  }
  async function listChoices(){
    if(!owner){svc.account.signInUI();return;}const who=owner,session=epoch,ticket=++pickerRequest;
    try {const data=await svc.choices();if(active(session,who)&&ticket===pickerRequest){choices=data;pickerSelection='';render();host.querySelector<HTMLElement>('#v3-choice')?.focus();}}
    catch(e){if(active(session,who)&&ticket===pickerRequest)message(errText(e));}
  }
  async function applyChoice(){
    const c=pickerSelection!==''?choices?.[Number(pickerSelection)]:null;
    if(!c||!owner)return message('请先选择职业目标和档案版本。');
    const ticket=++pickerRequest,session=epoch,who=owner;
    const ok=await command({type:'consent.growth',revision:c.revision,careerId:c.careerId});
    if(!ok||!active(session,who)||ticket!==pickerRequest)return;
    try {const data=await svc.evidence(c.revision,c.careerId);if(active(session,who)&&ticket===pickerRequest&&state?.growthLink?.revision===c.revision&&state.growthLink.careerId===c.careerId){
      confirmedChoice=c;displayEvidence({...data,careerId:c.careerId});message('已带入所选目标与版本。');}}
    catch(e){if(active(session,who)&&ticket===pickerRequest)message(errText(e));}
  }
  function change(event:Event){
    const el=event.target as HTMLSelectElement;if(el.id==='v3-choice'){pickerRequest++;pickerSelection=el.value;confirmedChoice=null;displayEvidence(null);}
    if(el.name==='status'){const dependent=el.closest('form')?.querySelector<HTMLElement>('[data-employed]');if(dependent)dependent.hidden=el.value!=='employed';}
  }
  function submit(event:Event){
    event.preventDefault();const form=event.target as HTMLFormElement;const field=(k:string)=>selectValue(form,k);
    if(form.matches('[data-intent]')){if(field('region'))void command({type:'intent.save',region:field('region')});return;}
    if(form.matches('[data-metrics]')){void readMetrics(field('month'));return;}
    if(form.id==='v3-outcome'){
      const s=field('status');if(!s){message('请选择去向状态。');return;}
      const c:Command={type:'outcome.save',status:s};
      if(s==='employed')for(const k of ['month','workRegion','source','applicationId','employer'])if(field(k))c[k]=field(k);
      void command(c);return;
    }
    if(form.dataset.change){
      const app=state?.applications.find(a=>a.id===form.dataset.change);if(!app)return;
      const j=trackedJob(app),stage=field('stage');
      const c:Command={type:'application.update',id:app.id,stage,reason:field('reason'),interviewAt:field('interviewAt')};
      if(field('intent'))c.intent=field('intent');
      if(field('current')&&j&&stage==='已投递'){c.confirmCurrent=true;c.version=field('current');}
      void command(c);
    }
  }
  async function readMetrics(month:string){
    if(!owner)return;const session=epoch,who=owner,ticket=++reportRequest;
    try{const r=await svc.rpc('read_job_metrics_v3',{p_month:month+'-01'}) as Metrics;
      if(active(session,who)&&ticket===reportRequest){metrics=r;render();host.querySelector('form[data-metrics]')?.closest('details')?.setAttribute('open','');}}
    catch{if(active(session,who)&&ticket===reportRequest){metrics=null;render();message('当前账号未获得该月报，或服务暂不可用。');}}
  }
  function click(event:Event){
    const el=(event.target as HTMLElement).closest<HTMLButtonElement>('button');if(!el)return;
    if(el.dataset.compareApp){const a=state?.applications.find(a=>a.id===el.dataset.compareApp);const j=a&&trackedJob(a);if(j)compareJob(j);}
    else if(el.hasAttribute('data-login'))svc.account.signInUI();
    else if(el.hasAttribute('data-reload'))void reload();
    else if(el.hasAttribute('data-dismiss-retry')){retry=null;void reload();}
    else if(el.hasAttribute('data-retry')&&retry)void send(retry);
    else if(el.hasAttribute('data-choices'))void listChoices();
    else if(el.hasAttribute('data-apply'))void applyChoice();
    else if(el.hasAttribute('data-revoke')){pickerRequest++;choices=null;confirmedChoice=null;displayEvidence(null);void command({type:'consent.growth',enabled:false});}
    else if(el.hasAttribute('data-consent'))void command({type:'consent.stats',enabled:!state?.statsConsent});
    else if(el.hasAttribute('data-withdraw')){withdrawing=true;render();host.querySelector<HTMLElement>('[data-confirm-withdraw]')?.focus();}
    else if(el.hasAttribute('data-cancel-withdraw')){withdrawing=false;render();}
    else if(el.hasAttribute('data-confirm-withdraw'))void command({type:'outcome.withdraw'});
    else if(el.dataset.again){const a=state?.applications.find(a=>a.id===el.dataset.again);if(a)void command({type:'application.add',jobId:a.jobId,batch:a.batch,again:true});}
    else if(el.dataset.linkOld){const l=legacy[Number(el.dataset.linkOld)],v=host.querySelector<HTMLSelectElement>(`[data-old-select="${Number(el.dataset.linkOld)}"]`)?.value;
      const c=v!==''&&v!==undefined?l?.candidates[Number(v)]:null;if(l&&c)void command({type:'legacy.link',legacyKey:l.key,jobId:c.jobId,batch:c.batch});}
  }
  host.addEventListener('click',click);host.addEventListener('submit',submit);host.addEventListener('change',change);render();
  const unsub=svc.account.subscribe(sessionChanged);void svc.account.ready().then(()=>{if(alive)sessionChanged();}).catch(()=>{});
  return {add(j:Job){if(!owner)guestIntent=j;void command({type:'application.add',jobId:j.id,batch:j.batch});},view(j:Job){if(state?.statsConsent)void command({type:'job.view',jobId:j.id,batch:j.batch},true);},
    locateGrowth(){host.scrollIntoView();void listChoices();},
    async confirmTask(key:string){const c=confirmedChoice;if(!c||!owner)return;const who=owner,session=epoch;
      try{await svc.confirmTask(c.revision,c.careerId,key,svc.id());if(active(session,who))message('已加入成长计划。');}
      catch(e){if(active(session,who))message(errText(e));}},
    dispose(){alive=false;epoch++;unsub?.();doc.removeEventListener('visibilitychange',visibilityChanged);doc.defaultView?.removeEventListener('blur',suspendPrivate);doc.defaultView?.removeEventListener('focus',resumePrivate);host.removeEventListener('toggle',toggleReport,true);loginDialog?.removeEventListener('close',cancelGuestIntent);host.removeEventListener('click',click);host.removeEventListener('submit',submit);host.removeEventListener('change',change);}};
}
