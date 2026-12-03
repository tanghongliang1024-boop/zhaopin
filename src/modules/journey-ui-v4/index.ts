import type {Command,Domain,Features,Page,Services,Workspace} from './contracts';
import {admissionsScreen} from './web/admissions';
import {formMemory} from './web/form-memory';
import {explore} from './web/explore';
import {btn,esc,panel,str} from './web/html';
import {jobsScreen} from './web/jobs';
import {managementScreen} from './web/management';
import {studyScreen} from './web/study';
import type {FormContext,PublicReads,Screen} from './web/controller';
const pages={explore:'探索职业与城市',admissions:'高考与录取',study:'学期成长',jobs:'求职与录用',personal:'授权与反馈',staff:'学校与运营'} as const;
function workspace(raw:unknown):Workspace{
  if(!raw||typeof raw!=='object')throw Error('未能读取个人工作区，请重试。');
  const x=raw as Workspace;
  if(!Number.isSafeInteger(x.revision)||!x.records||!x.consents||!Array.isArray(x.roles)||!Array.isArray(x.opportunities)||!Array.isArray(x.notifications))throw Error('服务返回的工作区不完整，请重新读取。');
  return x;
}
const errorText=(e:unknown)=>e instanceof Error?e.message:'操作未完成，请检查网络后重试。';
export function mountJourney(root:HTMLElement,svc:Services & PublicReads){
  const browser=root.ownerDocument.defaultView!,drafts=formMemory();
  const account=svc.account,panes:{[K in Exclude<Page,'explore'>]:Screen}={admissions:admissionsScreen(),study:studyScreen(),jobs:jobsScreen(),personal:managementScreen(),staff:managementScreen()};
  let epoch=0,viewTicket=0,disposed=false,writing=false,pending:{domain:Domain;envelope:Record<string,unknown>;owner:string}|undefined;
  let message='',failure=false,initializing=false;
  const reads={admissions:0,career:0},loading={admissions:false,career:false};
  const route=():Page=>{const key=browser.location.hash.slice(1);return Object.hasOwn(pages,key)?key as Page:'explore';};
  const defaultView=()=>({skillTerm:'',cohort:svc.now().getFullYear()+(svc.now().getMonth()>=6?1:0),careerId:svc.atlas.careers[0]?.id??'',region:'',otherRegion:'',majorText:'',majorCode:'',majorLevel:'bachelor' as const});
  const disabled=():Features=>({recommendations:false,transfer:false,notifications:false,schoolReports:false});
  let featureTicket=0;
  async function refreshFeatures(){const seq=++featureTicket;let next=disabled();const policy=await svc.policy().catch(()=>({admissions:null,study:null,career:null}));try{const r=await svc.features();for(const k of Object.keys(next) as (keyof Features)[])next[k]=r[k]===true;}catch{/* Public reads and revocation remain available during an outage. */}if(disposed||seq!==featureTicket)return;const changed=JSON.stringify(next)!==JSON.stringify(c.features)||JSON.stringify(policy)!==JSON.stringify(c.policy);c.features=next;c.policy=policy;if(changed){if(!next.schoolReports)panes.staff.clear();render();}}
  const c:FormContext={features:disabled(),policy:{admissions:null,study:null,career:null},
    svc,owner:'',page:route(),view:defaultView(),work:{},render,say,login:()=>account.login(),active:u=>!disposed&&u!==''&&u===c.owner&&u===account.user()?.id,
    confirm:t=>browser.confirm(t),currentTicket:()=>viewTicket,read,write,
    askLogin:()=>'<p>个人资料由本人登录后读取和保存。</p>'+btn('登录后保存个人资料','login'),
    request:async input=>{if(!c.active(c.owner))throw Error('请登录后重试。');return account.rpc(input);}
  };
  function say(text:string,bad=false){message=text;failure=bad;const p=root.querySelector('[data-message]');if(p){p.textContent=text;p.setAttribute('role',bad?'alert':'status');}}
  function render(){
    if(disposed)return;
    const norm:Domain=c.page==='admissions'?'admissions':'career';
    const nav=Object.entries(pages).map(([k,l])=>'<button type="button" data-nav="'+k+'"'+(k===c.page?' aria-current="page"':'')+'>'+l+'</button>').join('');
    const guestPublic=['admissions','jobs','explore'].includes(c.page);
    const waiting=!!c.owner&&c.page!=='explore'&&(initializing||(!c.work[norm]&&loading[norm]&&!guestPublic));
    const body=waiting?panel('正在读取个人资料','<p>请稍候…</p>'):c.page==='explore'?explore(svc.atlas,c.view,svc.now(),svc.market):panes[c.page].render(c);
    root.innerHTML='<nav class="workflow" aria-label="规划阶段">'+nav+'</nav><div class="feedback" data-message role="'+(failure?'alert':'status')+'" aria-live="polite">'+esc(message)+'</div>'+
      (pending?'<div class="actions">'+btn('重试原操作','retry')+btn('放弃重试并刷新','reset-retry')+'</div>':'')+
      (c.owner&&c.page!=='explore'?'<div class="actions">'+btn('重新读取云端','refresh')+'</div>':'')+body;
    drafts.restore(root);
    if(writing)root.querySelectorAll<HTMLButtonElement>('form button,button[data-act]').forEach(x=>x.disabled=true);
  }
  async function read(domain:Domain){
    const who=c.owner,g=epoch,seq=++reads[domain];if(!c.active(who)||writing)return false;
    loading[domain]=true;render();
    try{const result=workspace(await account.rpc({op:'read',domain}));if(!c.active(who)||g!==epoch||seq!==reads[domain])return false;
      if(result.revision<(c.work[domain]?.revision??0))return false;
      if(domain==='career'&&c.work.career?.consents.transfer&&!result.consents.transfer){delete c.work.admissions;panes.study.clear();}
      c.work[domain]=result;return true;
    }catch(e){if(g===epoch&&c.active(who)&&seq===reads[domain]){delete c.work[domain];say('读取失败。'+errorText(e),true);}return false;}
    finally{if(g===epoch&&seq===reads[domain]){loading[domain]=false;render();}}
  }
  async function send(q:NonNullable<typeof pending>){
    const g=epoch,who=q.owner;if(!c.active(who)||writing)return false;
    writing=true;reads[q.domain]++;loading[q.domain]=false;say('正在同步…');render();
    try{const raw=await account.rpc(q.envelope);if(!c.active(who)||g!==epoch)return false;
      if((q.envelope.command as Command).type==='account.erase'&&raw&&typeof raw==='object'&&'erased' in raw&&raw.erased===true){pending=undefined;c.work={};Object.values(panes).forEach(p=>p.clear());await account.afterErase?.();say('账号资料已清理。');return true;}
      const result=workspace(raw);
      reads[q.domain]++;loading[q.domain]=false;c.work[q.domain]=result;pending=undefined;
      const kind=(q.envelope.command as Command).type;
      const clear:{[kind:string]:string[]}={'admission.confirm':['admission-confirm'],'profile.save':['study-profile','study-evidence'],'plan.save':['study-task'],'evidence.save':['study-evidence'],'offer.save':['offer'],'application.save':['external-apply'],'correction.save':['correct'],'opportunity.save':['event-edit'],'calibration.propose':['calibration']};for(const form of clear[kind]??[])drafts.clear(form);
      if(kind==='domain.clear')drafts.clear();if(kind==='domain.clear'){if(q.domain==='admissions'){delete c.work.career;panes.study.clear();panes.admissions.clear();}else{panes.study.clear();panes.jobs.clear();panes.staff.clear();}}say('已同步');return true;
    }catch(e){if(!c.active(who)||g!==epoch)return false;
      const error=e as {code?:string;status?:number},known=['conflict','validation','forbidden','session','consent','not_found'].includes(error?.code??'')||[400,401,403,404,409,422].includes(error?.status??0);
      pending=known?undefined:q;say('未同步。'+errorText(e),true);
      if(error.code==='conflict'||error.status===409)delete c.work[q.domain];return false;
    }finally{if(g===epoch){writing=false;render();}}
  }
  async function write(domain:Domain,cmd:Command){
    if(!c.active(c.owner)){account.login();return false;}
    if(writing||pending||!c.work[domain]){say('请先重新读取云端，或处理未完成的操作。',true);return false;}
    return send({owner:c.owner,domain,envelope:{op:'mutate',domain,commandId:svc.id(),expectedRevision:c.work[domain]!.revision,command:cmd}});
  }
  async function onPage(){
    viewTicket++;panes.staff.clear();c.page=route();message='';failure=false;initializing=!!c.owner&&c.page!=='explore';render();
    const flags=refreshFeatures();if(!initializing){await flags;return;}
    const target=c.page,who=c.owner,stamp=viewTicket;
    try{const [ok]=await Promise.all([read(target==='admissions'?'admissions':'career'),flags]);
      if(ok&&target==='study'&&stamp===viewTicket&&c.active(who))await write('career',{type:'study.enter',data:{}});
    }finally{if(stamp===viewTicket&&c.active(who)){initializing=false;render();}}
  }
  function switchOwner(){
    const next=account.user()?.id??'';if(disposed||c.owner===next)return;
    epoch++;viewTicket++;drafts.clear();reads.admissions++;reads.career++;loading.admissions=false;loading.career=false;writing=false;pending=undefined;c.work={};initializing=false;c.owner=next;c.view=defaultView();
    Object.values(panes).forEach(p=>p.clear());message='';failure=false;render();
    if(next&&c.page!=='explore')void onPage();
  }
  function run(fn:(ctx:FormContext)=>void|Promise<void>){const g=epoch,v=viewTicket,who=c.owner;
    const current=()=>!disposed&&g===epoch&&v===viewTicket&&c.owner===who&&(account.user()?.id??'')===who;
    const bound:FormContext={...c,read:d=>current()?read(d):Promise.resolve(false),write:(d,cmd)=>current()?write(d,cmd):Promise.resolve(false),request:r=>current()?c.request(r):Promise.reject(Error('账号或页面已变更。')),say:(m,b)=>{if(current())say(m,b);},render:()=>{if(current())render();},active:u=>u===who&&current()};
    void Promise.resolve().then(()=>{if(current())return fn(bound);}).catch(e=>{if(current())say(errorText(e),true);});}
  function click(ev:Event){const target=(ev.target as HTMLElement).closest<HTMLButtonElement>('button');if(!target)return;
    const nav=target.dataset.nav;if(nav&&Object.hasOwn(pages,nav)){if(c.page!==nav)browser.location.hash=nav;return;}
    const k=target.dataset.act,id=target.dataset.value??'';if(!k)return;
    if(k==='login'){account.login();return;}if(k==='browse'){c.view.careerId=id;render();return;}
    if(k==='retry'&&pending){const q=pending;void send(q);return;}if(k==='reset-retry')pending=undefined;
    if(k==='reset-retry'||k==='refresh'){void onPage();return;}
    if(c.page!=='explore'){const screen=panes[c.page];run(ctx=>screen.click?.(ctx,k,id));}
  }
  function submit(ev:Event){const form=ev.target as HTMLFormElement,k=form.dataset.form;if(!k)return;ev.preventDefault();
    const data=new FormData(form);if(c.page==='explore'&&k==='find-skill'){c.view.skillTerm=str(data,'skill-term');render();return;}if(c.page==='explore'&&k==='find-major'){c.view.majorText=str(data,'major-text');c.view.majorLevel=str(data,'major-level') as typeof c.view.majorLevel;c.view.majorCode='';render();return;}
    if(c.page!=='explore'){const screen=panes[c.page];run(ctx=>screen.submit?.(ctx,k,data));}
  }
  function change(ev:Event){const field=ev.target as HTMLInputElement,k=field.name,v=field.value;
    if(c.page==='explore'){
      if(k==='browse-career')c.view.careerId=v;else if(k==='browse-city'){c.view.region=v;if(c.view.otherRegion===v)c.view.otherRegion='';}else if(k==='other-city')c.view.otherRegion=v;else if(k==='market-cohort')c.view.cohort=Number(v);else if(k==='browse-major')c.view.majorCode=v;else return;render();
    }else panes[c.page].change?.(c,k,v);
  }
  function visibility(){
    if(c.page==='staff'){viewTicket++;panes.staff.clear();delete c.work.career;render();}
    if(!root.ownerDocument.hidden)void refreshFeatures();
    if(!root.ownerDocument.hidden&&c.page!=='explore'&&c.owner)void read(c.page==='admissions'?'admissions':'career');
  }
  root.addEventListener('input',drafts.capture);
  root.addEventListener('click',click);root.addEventListener('change',change);root.addEventListener('submit',submit);
  browser.addEventListener('hashchange',onPage);root.ownerDocument.addEventListener('visibilitychange',visibility);
  const unsub=account.subscribe(switchOwner);render();void refreshFeatures();void account.ready().then(switchOwner).catch(e=>say(errorText(e),true));switchOwner();
  return ()=>{disposed=true;epoch++;drafts.clear();root.removeEventListener('input',drafts.capture);unsub();browser.removeEventListener('hashchange',onPage);root.ownerDocument.removeEventListener('visibilitychange',visibility);root.removeEventListener('click',click);root.removeEventListener('submit',submit);root.removeEventListener('change',change);Object.values(panes).forEach(p=>p.clear());root.replaceChildren();};
}
