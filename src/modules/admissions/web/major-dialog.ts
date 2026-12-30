import {subjectDescription,subjectSummary} from './subject-display.ts';
import type {HistoryQueries} from './history-queries.ts';
import {releaseOnScrollIntent} from './scroll-intent.ts';
import {followPlanSource,revealSource} from './source-visibility.ts';
import {professionalBand} from '../domain/band.ts';
import {majorHistoryScope,scoreRow} from './score-row.ts';
import {type Fact,type Candidate,type recommend} from '../domain/simulation.ts';
import {editGroup,majorAccess,groupDraft,hunanGroup,majorFacts,majorYear,sameGroup,toggleSlot,type SelectionEntry,type Adjustment} from '../domain/major-selection.ts';
import {groupAdjustment,sheetGroups,sheetRules,unitKey} from '../domain/voluntary.ts';

type Item=ReturnType<typeof recommend>['items'][number];
export type MajorGroup={items:Item[];all?:Item[];reference?:string};
export type PendingSelection={
  rows:SelectionEntry[];slots:(string|null)[];adjustment:string;search:string;sort:string;touched:boolean;
};
type Packet={records:Fact[];sources:{id:string;title:string;url:string}[];version:string};
type Options={
  preselect:boolean;resume:PendingSelection|undefined;suspend:(draft:PendingSelection)=>void;
  restoreFocus?:()=>void;
  host:HTMLElement;trigger:HTMLButtonElement;groups:MajorGroup[];selected:MajorGroup;profile:Candidate;
  reading:(plan:Fact,year:number,records?:Fact[])=>ReturnType<typeof majorYear>;roundNote:(item:Item)=>string;
  comparisonSpace:(plan:Fact,year:number)=>string|undefined;
  score:number|null;stored:SelectionEntry[];readonly:string;conflicts:ReadonlySet<string>;
  asEntry:(i:Item)=>SelectionEntry;commit:(next:SelectionEntry[],selected:Item,scope:readonly SelectionEntry[])=>string;
  school:(item:Item)=>{province?:string;city?:string;ownership?:string;supervisor?:string;admissionsUrl?:string}|undefined;
  major:(item:Item)=>{discipline?:string;category?:string;keywords?:string[]}|undefined;
  warning:(p:Fact)=>string|undefined;proof:(i:Item)=>HTMLElement;historyButton:(i:Item)=>HTMLButtonElement|null;
  history:HistoryQueries<Packet>|undefined;popup:(title:string)=>HTMLDialogElement;
  compare:(i:Item)=>HTMLElement|null;signal:AbortSignal;newPlan:boolean;
};

const iconPaths={
  campus:'M2 9h20L12 3 2 9ZM5 12v6m5-6v6m4-6v6m5-6v6M3 21h18',
  chart:'M4 19V9m6 10V5m6 14v-6m5 6H2M13 9l3-3 2 2 4-5',
  sort:'M3 5h10M3 10h7M3 15h4m10-10v14m-4-4 4 4 4-4',
  search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5',
  plus:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 7v10M7 12h10',
  cross:'M5 5l14 14M5 19 19 5',right:'M9 5l7 7-7 7'
};
// Moving a node out of the document clears native selections and cancels a pending click.
// Arrange siblings around the card (or year) currently in use, even if its rank changes.
function arrange(parent:HTMLElement,items:HTMLElement[],target:Node|null){
  const keep=new Set<Element>(items);
  for(const old of [...parent.children])if(!keep.has(old))old.remove();
  const index=items.findIndex(item=>item.parentNode===parent&&item.contains(target));
  const pivot=index<0?items.length:index;
  for(let i=pivot-1;i>=0;i--){
    const item=items[i]!,next=items[i+1]??null;
    if(item.parentNode!==parent||item.nextSibling!==next)parent.insertBefore(item,next);
  }
  for(let i=pivot+1;i<items.length;i++){
    const previous=items[i-1]!,item=items[i]!;
    if(previous.nextSibling!==item)previous.after(item);
  }
}
function difference(value:number){
  return (value>0?'+':'')+Number(value.toFixed(1))+'分';
}
export function title(item:Item){
  const suffix=item.kind==='中外合作办学'?'中外合作':item.plan.admissionType?.includes('专项')?item.plan.admissionType.replace('计划',''):'';
  return item.plan.schoolName!+suffix;
}

// A successful commit removes the dialog synchronously. Wait for the saved
// state to reach its first frame before measuring the next gesture. Keep the
// listener independent of the departed dialog, its draft and the account.
function guardRepeat(doc:Document,event:MouseEvent){
  const view=doc.defaultView;
  if(!view||!event.detail)return;
  const {clientX,clientY}=event;
  const near=(e:MouseEvent)=>Math.hypot(e.clientX-clientX,e.clientY-clientY)<=12;
  const stop=new AbortController();
  const options={capture:true,signal:stop.signal};
  let until=Infinity,repeatedPress=false;
  const frame=view.requestAnimationFrame(()=>{until=view.performance.now()+500});
  function release(){view?.cancelAnimationFrame(frame);stop.abort()}
  view.addEventListener('pagehide',release,options);
  view.addEventListener('hashchange',release,options);
  doc.addEventListener('pointerdown',e=>{
    repeatedPress=near(e)&&view.performance.now()<=until;
  },options);
  doc.addEventListener('click',next=>{
    // An early press may finish late. A browser-recognized double click
    // still counts even when the event queue was busy between clicks.
    if(next.detail&&near(next)&&(repeatedPress||next.detail>1||view.performance.now()<=until)){
      next.preventDefault();next.stopImmediatePropagation();
      repeatedPress=false;
    }else release();
  },options);
}

export function openMajorDialog(o:Options){
  const {host,trigger,groups,stored,profile,signal,popup}=o;
  if(signal.aborted||!host.isConnected||host.querySelector('dialog.md-picker[open]'))return;
  const doc=host.ownerDocument;
  function el<K extends keyof HTMLElementTagNameMap>(tag:K,cls='',text=''){
    const n=doc.createElement(tag);n.className=cls;n.textContent=text;return n;
  }
  function glyph(name:keyof typeof iconPaths){
    const svg=doc.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('aria-hidden','true');svg.setAttribute('viewBox','0 0 24 24');
    const path=doc.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',iconPaths[name]);svg.append(path);
    return svg;
  }
  function button(cls:string,label:string,action:(event:MouseEvent)=>void){
    const b=el('button',cls,label);b.type='button';b.onclick=action;return b;
  }
  function link(label:string,url:string|undefined){
    if(!url||!/^https?:\/\//.test(url))return el('span','','暂无原文链接');
    const a=el('a','',label+' ↗');a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;
  }
  const box=el('dialog','md-picker');
  const head=el('div','md-head'),schoolRow=el('div','md-intro'),schoolInfo=el('div','md-school');
  const controls=el('div','md-commands'),steer=el('div','md-searches');
  const back=button('md-close','',requestClose);back.setAttribute('aria-label','关闭');back.append(glyph('cross'));
  const emblem=el('span','md-seal');emblem.setAttribute('aria-hidden','true');
  emblem.append(glyph('campus'),el('span','',o.selected.items[0]!.plan.schoolName!.slice(0,2)));
  const details=button('md-outline','院校详情',()=>showSchool(false));
  const stats=button('md-outline','院校分析',()=>showSchool(true));
  details.prepend(glyph('campus'));stats.prepend(glyph('chart'));
  for(const b of [details,stats])b.append(glyph('right'));
  const sortLabel=el('label','md-sort'),sort=el('select');sort.setAttribute('aria-label','排序');
  for(const text of ['录取概率','招生人数','最低位次','学费'])sort.append(el('option','',text));
  sortLabel.append(glyph('sort'),sort);
  const searchLabel=el('label','md-find'),search=el('input');
  search.type='search';search.placeholder='请输入专业名称';search.setAttribute('aria-label',search.placeholder);
  searchLabel.append(search,glyph('search'));steer.append(sortLabel,searchLabel);
  controls.append(details,stats,steer);schoolRow.append(emblem,schoolInfo,back,controls);
  const strip=el('div','md-strip'),tabs=el('div','md-tabs');
  tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','院校专业组');
  strip.append(el('span','md-groups','院校\n专业组'),tabs);
  head.append(schoolRow,strip);
  const body=el('div','md-body'),list=el('div','md-list'),notice=el('p','md-notice'),status=el('div','md-history');
  body.setAttribute('role','tabpanel');body.tabIndex=0;
  body.append(notice,list,status);
  const footer=el('div','md-footer'),feedback=el('div','md-feedback'),count=el('span','md-count');
  count.setAttribute('aria-live','polite');
  const error=el('span','md-error');error.setAttribute('role','alert');
  const reset=button('md-reset','重置志愿',()=>{
    touched=true;slots=[];adjust.value=original;error.textContent='';update();
  });
  const save=button('md-save','保存志愿',submit);
  const adjustLabel=el('label','md-adjust','专业服从');
  const adjust=el('select');adjust.setAttribute('aria-label','专业服从');
  for(const v of ['','服从','不服从']){const option=el('option','',v||'未选择');option.value=v;adjust.append(option)}
  adjustLabel.append(adjust);
  feedback.append(count,error);footer.append(feedback,adjustLabel,reset,save);
  box.append(head,body,footer);host.append(box);
  trigger.setAttribute('aria-expanded','true');
  let active=o.selected,scope:SelectionEntry[]=[],initial:string[]=[],positions:number[]=[],slots:(string|null)[]=[];
  let manual=new Set<string>();
  let showPlanSubjects=false;
  let original:Adjustment='',others=0,limit=200,readonly='',saving=false,stale=false,touched=false;
  const buttons=new Map<string,HTMLButtonElement>();
  const history=new Map<number,Fact[]>(),failed=new Set<number>();
  const rendered=new Map<Item,HTMLElement>();
  const first=()=>active.items[0]!;
  const plan=()=>first().plan;
  const picked=()=>slots.filter((s):s is string=>s!==null);
  function dirty(){return (touched&&initial.length>0)||JSON.stringify(initial)!==JSON.stringify(picked())||(picked().length>0&&adjust.value!==original)}
  function initialize(){
    scope=active.items.map(o.asEntry);
    const target=scope[0]!;
    const related=stored.filter(e=>sameGroup(e,target));
    ({initial,positions,others}=groupDraft(stored,scope));
    slots=[...initial];touched=false;
    original=groupAdjustment(related);
    adjust.value=original;
    const grouped=hunanGroup(profile,target.groupCode);
    limit=grouped?Math.max(0,6-others):200;
    ({reason:readonly,manual}=majorAccess(profile,stored,scope,o.conflicts,active.reference||o.readonly));
    box.setAttribute('aria-label',readonly?'查看专业':'可填专业');
    error.textContent='';
  }
  function update(){
    const n=picked().length;
    adjustLabel.hidden=!!readonly||!n||!hunanGroup(profile,plan().groupCode||'');
    reset.disabled=!!readonly||(!n&&!initial.length)||saving||stale;
    save.disabled=!!readonly||!dirty()||saving||stale;
    adjust.disabled=stale;
    if(stale)error.textContent='其他页面的高考信息或方案已更新。已保留本页选择供核对，请关闭后刷新。';
    const total=n+others;
    count.textContent=readonly?'仅供查看':total?'已选 '+total+(limit<=6?' / 6':'')+' 个专业':o.newPlan?'首次保存将新建模拟志愿表':'仅保存当前专业组';
    for(const [id,b] of buttons){
      const pos=slots.indexOf(id);
      b.setAttribute('aria-pressed',String(pos>=0));
      b.disabled=stale||(pos<0&&n>=limit);
      if(pos<0){
        if(!b.firstElementChild)b.replaceChildren(glyph('plus'),'加入志愿表');
      }else{
        const label='专业'+(positions[pos]??(pos+others+1));
        if(b.textContent!==label)b.textContent=label;
      }
    }
    if(!readonly&&n>=limit)count.textContent+=' · 已达上限';
  }
  function clear(){
    doc.removeEventListener('selectionchange',resumeOrder);
    signal.removeEventListener('abort',dispose);
    trigger.setAttribute('aria-expanded','false');
    if(box.open)box.close();box.remove();
  }
  function dispose(){
    if(box.open&&dirty()&&!saving&&!stale&&!readonly){
      o.suspend({rows:scope,slots,adjustment:adjust.value,search:search.value,sort:sort.value,touched});
    }
    clear();
  }
  function leave(){
    clear();
    if(o.restoreFocus)o.restoreFocus();
    else if(trigger.isConnected)trigger.focus({preventScroll:true});
  }
  function submit(event:MouseEvent){
    if(save.disabled||saving||signal.aborted)return;
    const adjustment=adjustLabel.hidden?original:adjust.value as Adjustment;
    const result=editGroup(profile,stored,scope,slots,adjustment,'numbered');
    if(result.error){error.textContent=result.error;return}
    saving=true;update();
    const problem=o.commit(result.next,first(),scope);
    if(problem){saving=false;error.textContent=problem;update();return}
    guardRepeat(doc,event);clear();
  }
  function requestClose(){
    if(!dirty()||readonly){leave();return}
    const prompt=el('dialog','md-confirm');prompt.setAttribute('aria-label','提示');
    const entry=scope.find(e=>e.planId===picked()[0])||scope[0]!;
    const group=sheetGroups([...stored,entry],!!sheetRules(profile)).find(g=>g.key===unitKey(entry))!;
    const index=(group.reserve?'备选':'志愿')+group.position;
    const cancel=button('md-reset','取消',()=>{prompt.close();if(!stale)leave()});
    const ok=button('md-save',stale?'放弃并刷新':'确定',event=>{prompt.close();if(stale)leave();else submit(event)});
    const actions=el('div');actions.append(cancel,ok);
    prompt.append(el('h3','','提示'),el('p','',stale?'是否放弃本页修改并刷新？':index+'已经修改，是否保存？'),el('small','',stale?'其他页面已更新，无法覆盖新方案。':'取消将放弃本组未保存的修改。'),actions);
    box.append(prompt);prompt.onclose=()=>prompt.remove();prompt.showModal();
  }
  function displayedPlans(group:MajorGroup){
    return group.items[0]!.plan.groupCode&&group.all?group.all:group.items;
  }
  function showSchool(analysis:boolean){
    const item=first(),p=plan(),school=o.school(item);
    const sub=popup(analysis?'院校分析':'院校详情');
    sub.append(el('h4','',title(item)+' · '+(p.groupCode?p.groupCode+' 组':item.line?.groupCode?'参考 '+item.line.groupCode+' 组':'未列组号')));
    if(!analysis){
      sub.append(el('p','',[school?.province,school?.city,school?.ownership,school?.supervisor].filter(Boolean).join(' / ')),
        el('p','',[p.province,p.year+' 年',p.category,p.batch,p.admissionType].filter(Boolean).join(' · ')),
        link('院校招生官网',school?.admissionsUrl));
    }else{
      sub.append(el('p','','投档线 '+(item.line?item.line.minScore+' 分':'暂无')+' · 我的成绩 '+(o.score!==null?o.score+' 分':'待核')+
        ' · 组线同分末位 '+(item.lineRank?item.lineRank+' 名':'暂无')),
        el('p','','组线分档仅用于模拟。没有逐专业录取概率，默认按往年专业最低位次从大到小排列，同位次按专业代号排序。'));
      if(item.delta!==null)sub.append(el('p','','组线分差 '+difference(item.delta)+'（我的分数减当年组投档线）'));
      if(item.trend?.reference!=null&&item.referenceDelta!==null)
        sub.append(el('p','','演练分差 '+difference(item.referenceDelta)+'（我的分数减三年演练线，按此分档）'));
      const trend=o.compare(item);if(trend)sub.append(trend);
    }
    const rows=displayedPlans(active);
    const {subject,requirement}=subjectSummary(rows.map(row=>row.plan));
    sub.append(el('p','',(p.groupCode?'本组':'当前')+'匹配 '+rows.length+' 条计划 · 选科要求 '+(requirement||subject)));
    for(const row of rows){
      const plan=row.plan;
      const section=el('section');
      const proof=followPlanSource(o.proof(row),sub);
      proof.querySelector('summary')?.setAttribute('aria-label','查看'+plan.majorName+'的计划与来源');
      section.append(el('strong','',plan.majorName),
        el('p','',subjectDescription(plan)+' · 计划 '+plan.planCount+' 人'),proof);
      sub.append(section);
    }
  }
  function showMajor(item:Item,topic:string){
    const sub=popup(topic),p=item.plan,info=o.major(item),extra=majorFacts(p);
    sub.append(el('h4','',p.majorName),el('p','',[p.schoolName,p.admissionType,subjectDescription(p),p.campus].filter(Boolean).join(' · ')));
    if(topic==='专业优势'){
      sub.append(el('p','',[info?.discipline,info?.category,...(info?.keywords||[])].filter(Boolean).join(' / ')||'该方向暂无单列的优势评价。'),
        el('p','',p.text||'请结合学校公布的培养方案了解专业特点。'));
    }else{
      sub.append(el('p','',extra.notice||o.warning(p)||'暂未提取该专业的单项限制，请查阅当年招生章程。'));
    }
    const proof=followPlanSource(o.proof(item),sub);
    if(topic==='章程解析'||topic==='专业详情')proof.setAttribute('open','');
    sub.append(proof,link('招生官网',o.school(item)?.admissionsUrl));
  }
  function years(item:Item){
    const p=item.plan,rows=[o.reading(p,p.year)];
    for(let y=p.year-1;y>=Math.max(2024,p.year-2);y--){
      const records=history.get(y);
      if(!records)continue;
      const row=o.reading(p,y,records);
      if(row.seats!==null||row.score!==null)rows.push(row);
    }
    return rows;
  }
  function makeCard(item:Item){
    const p=item.plan,entry=o.asEntry(item),extra=majorFacts(p);
    const card=el('section','rec-major md-card'),main=el('div','md-main'),top=el('div','md-line');
    const band=el('span','md-band',active.reference?'专项':'组线 '+item.band);
    band.dataset.tier=active.reference?'专项':item.band;
    const name=button('md-name','',()=>showMajor(item,'专业详情'));
    name.append(el('strong','',p.majorName),glyph('right'));
    top.append(name);
    if(!active.reference){
      const level=professionalBand(o.score,o.reading(p,p.year));
      const tag=el('span','md-tag md-major-tier',level==='待核'?'专业待核':'专业 '+level);
      tag.dataset.tier=level;top.append(tag);
    }
    const limits=extra.notice||o.warning(p);
    const tags=[item.kind==='中外合作办学'?'中外合作':'',...['色盲','色弱'].filter(tag=>limits?.includes(tag))].filter(Boolean);
    for(const text of tags)top.append(el('span','md-tag',text));
    main.append(top);
    if(showPlanSubjects)
      main.append(el('p','md-summary','选科要求 '+subjectDescription(p)));
    if(item.trend?.reference!=null&&item.referenceDelta!==null)
      main.append(el('p','md-summary','按三年演练线分档 · 演练分差 '+difference(item.referenceDelta)));
    const description=[p.campus,p.text?.startsWith('含 ')?p.text.split('；')[0]:''].filter(Boolean).join(' · ');
    if(description&&description!==limits)main.append(el('p','md-summary',description));
    if(limits)main.append(el('p','rec-warning',limits));
    const actions=el('div','md-actions');
    for(const label of ['专业优势','章程解析']){
      const action=button('md-more',label,()=>showMajor(item,label));action.append(glyph('right'));actions.append(action);
    }
    const old=o.historyButton(item);if(old){old.className='md-more';old.append(glyph('right'));actions.append(old)}
    const proof=o.proof(item);
    const summary=el('div','md-figures');
    const duration=extra.duration||'—',fee=extra.fee||'—';
    const metrics=[
      [String(p.year).slice(-2)+'年招生',p.planCount+'人',''],
      ['专业代码',extra.code||'—',extra.auxiliary?'辅助表':''],
      ['学费/学制',fee+' / '+duration,extra.durationRef?'学制参考':''],
    ] as const;
    for(const [label,value,origin] of metrics){
      const metric=el('span','',label+' ');metric.append(el('b','',value));
      if(origin)metric.append(el('small','',origin));
      summary.append(metric);
    }
    const lines=el('div','md-years');
    const source=el('div','md-proof');source.append(proof);
    const lead=el('div','md-lead');lead.append(band,el('small','',active.reference?'待核':'组线'));
    if(item.delta!==null)lead.append(el('b','',difference(item.delta)));
    main.append(actions,summary,lines);
    const note=o.roundNote(item);
    if(note)main.append(el('p','rec-warning',note));
    main.append(source);
    card.append(lead,main);
    const isManual=manual.has(entry.planId!);
    if(!readonly||isManual){
      const choose=button('md-add',isManual?'已手填':'加入志愿表',()=>{
        touched=true;slots=toggleSlot(slots,entry.planId!,limit);
        error.textContent='';update();
      });
      if(isManual)choose.disabled=true;
      else buttons.set(entry.planId!,choose);
      card.append(choose);
    }
    rendered.set(item,card);
    return card;
  }
  // Historical rows can change both card height and the order of majors within one group.
  // Limit corrections to this scroll panel so the underlying page and child dialogs stay put.
  let restoring=false,followControl=false;
  let idle:HTMLElement|undefined;
  let waitingAt:number|undefined;
  let footerPosition:number|undefined;
  // An expanded source can still be in use after focus moves to its text or a link.
  // Keep the whole disclosure anchored, including a long note whose summary is off screen.
  let sourceInUse:HTMLDetailsElement|undefined;
  function trackSource(event:Event){
    const node=event.target;
    if(!(node instanceof Element)||node===body)return;
    const source=node.closest<HTMLDetailsElement>('.md-proof details');
    sourceInUse=source&&list.contains(source)?source:undefined;
  }
  box.addEventListener('pointerdown',trackSource,true);
  box.addEventListener('focusin',trackSource,true);
  releaseOnScrollIntent(body,()=>{followControl=false;hover=undefined;idle=undefined});
  function revealCurrent(refresh=false){
    const current=doc.activeElement;
    if(!followControl||!(current instanceof HTMLElement)||(!list.contains(current)&&!status.contains(current)))return;
    // Loading history must not scroll back to a link the reader has already passed.
    if(refresh&&sourceInUse?.open&&sourceInUse.contains(current))return;
    // Focus can return between mousedown and mouseup. Leave the summary under the
    // pointer until click. An opening disclosure is positioned by its toggle event.
    if(pressing?.target===current&&current.matches('summary'))return;
    const frame=body.getBoundingClientRect(),r=current.getBoundingClientRect();
    if(r.top<frame.top)body.scrollTop+=Math.floor(r.top-frame.top);
    else if(r.bottom>frame.bottom)body.scrollTop+=Math.ceil(r.bottom-frame.bottom);
    revealSource(current,body);
  }
  function activateControl(){
    if(restoring)return;
    followControl=true;
    footerPosition=undefined;
    revealCurrent();
  }
  body.addEventListener('focusin',activateControl);
  body.addEventListener('click',activateControl);
  list.addEventListener('toggle',event=>{
    if(!(event.target instanceof HTMLDetailsElement))return;
    if(event.target.open){
      if(event.target.contains(doc.activeElement))revealCurrent();
    }else if(event.target===sourceInUse){
      sourceInUse=undefined;
      resumeOrder();
    }
  },true);
  function retainFocus(target:HTMLElement){
    restoring=true;
    try{target.focus({preventScroll:true})}finally{restoring=false}
  }
  // A delayed rank may move the pressed button beyond either scroll limit. Update the
  // scores immediately but keep the card order until the native click has been delivered.
  let pressing:{id:number;target:HTMLElement}|undefined;
  let origin:HTMLElement|null|undefined,hover:HTMLElement|undefined,orderPending=false;
  // The last line of a paragraph can remain on screen when its selected words have left.
  // Use the actual text fragments. A backward drag can end above a still-visible selection.
  function visibleSelection(range:Range){
    const frame=body.getBoundingClientRect();
    const root=range.commonAncestorContainer,walker=doc.createTreeWalker(root,NodeFilter.SHOW_TEXT);
    const fragment=range.cloneRange();
    for(let node:Node|null=root;node;node=walker.nextNode()){
      if(node.nodeType!==Node.TEXT_NODE||!range.intersectsNode(node))continue;
      fragment.selectNodeContents(node);
      if(node===range.startContainer)fragment.setStart(node,range.startOffset);
      if(node===range.endContainer)fragment.setEnd(node,range.endOffset);
      for(const r of fragment.getClientRects()){
        if(r.width&&r.height&&r.bottom>frame.top&&r.top<frame.bottom&&r.right>frame.left&&r.left<frame.right)
          return node.parentElement;
      }
    }
  }
  function listSelection(){
    const selection=doc.getSelection();
    return selection&&!selection.isCollapsed&&list.contains(selection.anchorNode)&&list.contains(selection.focusNode)
      ?selection:null;
  }
  // Moving either end of a selection across sibling cards changes what gets copied,
  // even when the whole selection has been scrolled out of view.
  function spansCards(selection:Selection|null){
    if(selection)for(let i=0;i<selection.rangeCount;i++){
      if(selection.getRangeAt(i).commonAncestorContainer===list)return true;
    }
    return false;
  }
  function readingTarget(selection=listSelection()){
    if(pressing&&list.contains(pressing.target))return pressing.target;
    if(selection)for(let i=0;i<selection.rangeCount;i++){
      const visible=visibleSelection(selection.getRangeAt(i));
      if(visible)return visible;
    }
    if(hover&&list.contains(hover)&&hover.matches(':hover'))return hover;
    return readingSource();
  }
  function readingSource(){
    if(followControl)return sourceInUse?.open&&list.contains(sourceInUse)?sourceInUse:undefined;
    // A later year may push the header back into the panel without a user gesture.
    if(footerPosition===body.scrollTop)return;
    // Scrolling back to an open source leaves focus on the last action in another card.
    // Prefer the disclosure nearest the middle of the panel, without moving focus to it.
    const frame=body.getBoundingClientRect(),middle=(frame.top+frame.bottom)/2;
    let nearest:HTMLDetailsElement|undefined,distance=Infinity,heading=false;
    for(const source of list.querySelectorAll<HTMLDetailsElement>('.md-proof details[open]')){
      const r=source.getBoundingClientRect();
      if(r.bottom<=frame.top||r.top>=frame.bottom)continue;
      const gap=Math.max(0,r.top-middle,middle-r.bottom);
      const title=source.querySelector('summary');
      const shown=!!title&&visibleTop(title)!==undefined;
      if((shown&&!heading)||(shown===heading&&gap<distance)){
        nearest=source;distance=gap;heading=shown;
      }
    }
    return nearest;
  }
  // A selection can remain after the user scrolls away. Never pull an off-screen mark back.
  function visibleTop(mark:Element){
    const r=mark.getBoundingClientRect(),frame=body.getBoundingClientRect();
    return r.bottom>frame.top&&r.top<frame.bottom?r.top:undefined;
  }
  // Even a clipped button can take a real tap. Check the new viewport on
  // each response, including when the preceding response scrolled the list.
  function visibleActions(){
    const current=doc.activeElement;
    const frame=body.getBoundingClientRect(),middle=(frame.top+frame.bottom)/2;
    let closest:HTMLElement|undefined,distance=Infinity;
    const cards=new Set<Element>();
    // The next card's title and details can be tapped before its add button enters view.
    // Closed details can report rects for links that cannot receive a click.
    for(const el of list.querySelectorAll<HTMLElement>('button,summary,details[open] a')){
      const r=el.getBoundingClientRect();
      if(!r.width||!r.height||r.bottom<=frame.top||r.top>=frame.bottom)continue;
      const card=el.closest('.md-card');
      if(card)cards.add(card);
      const gap=Math.abs((r.top+r.bottom)/2-middle);
      if(gap<distance){closest=el;distance=gap}
    }
    if(current instanceof HTMLElement&&list.contains(current)&&visibleTop(current)!==undefined)closest=current;
    return {closest,several:cards.size>1};
  }
  // A short filtered list cannot scroll far enough to counter a newly inserted year.
  // Give this panel just enough travel while the person is reading or holding a control.
  const extraSpace=el('div');
  extraSpace.setAttribute('aria-hidden','true');
  // Keep the requested coordinate while the same mark is stationary. Browser scroll
  // offsets snap to device pixels, so reusing the rounded result accumulates drift.
  let held:{mark:Element;wanted:number;actual:number;scroll:number}|undefined;
  function holdPosition(mark:Element,wanted:number){
    const y=body.scrollTop+mark.getBoundingClientRect().top-wanted;
    if(y>body.scrollHeight-body.clientHeight){
      if(!extraSpace.isConnected)body.append(extraSpace);
      const start=extraSpace.getBoundingClientRect().top-body.getBoundingClientRect().top+body.scrollTop;
      extraSpace.style.height=Math.ceil(y+body.clientHeight-start)+'px';
    }
    body.scrollTop=y;
    held={mark,wanted,actual:mark.getBoundingClientRect().top,scroll:body.scrollTop};
  }
  function resumeOrder(){
    if(pressing||!box.open||(!orderPending&&!extraSpace.isConnected))return;
    if(waitingAt===body.scrollTop)return;
    // Keep just enough scroll room to reach the saved point on a short list.
    if(!orderPending&&idle&&held?.mark===idle&&held.scroll===body.scrollTop)return;
    const selection=listSelection(),mark=readingTarget(selection);
    if(mark&&visibleTop(mark)!==undefined)return;
    extraSpace.remove();
    if(orderPending&&!spansCards(selection)){populate();showStatus()}
  }
  function stopHover(){
    hover=undefined;
    resumeOrder();
  }
  box.addEventListener('pointermove',event=>{
    if(event.pointerType!=='mouse'||event.buttons)return;
    const item=event.target instanceof Element?event.target.closest<HTMLElement>('.md-year span,button,summary,a'):null;
    hover=item&&list.contains(item)?item:undefined;
    if(!hover)resumeOrder();
  });
  list.addEventListener('pointerleave',stopHover);
  box.addEventListener('focusin',()=>{
    if(!restoring){idle=undefined;waitingAt=undefined}
    stopHover();
  });
  body.addEventListener('scroll',()=>{
    // At the end of the list a reader may have passed the last disclosure entirely
    // except for its trailing lines. Repeated End keys or trailing touchmoves at
    // the same position do not mean the reader has gone back to the source.
    const y=body.scrollTop;
    if(y!==footerPosition){
      footerPosition=undefined;
      if(!followControl&&y>0&&y+body.clientHeight>=body.scrollHeight-1&&
          ![...list.querySelectorAll('.md-proof details[open] summary')].some(s=>visibleTop(s)!==undefined))
        footerPosition=y;
    }
    resumeOrder();
  });
  doc.addEventListener('selectionchange',resumeOrder);

  function cardControl(event:Event){
    const control=event.target instanceof Element?event.target.closest<HTMLElement>('button,summary,a'):null;
    return control&&list.contains(control)?control:null;
  }
  box.addEventListener('pointerdown',event=>{
    if(!event.isPrimary)return;
    hover=undefined;idle=undefined;waitingAt=undefined;
    origin=cardControl(event);
    const target=origin??(event.target instanceof Element?event.target.closest<HTMLElement>('.md-year span'):null);
    pressing=target&&list.contains(target)?{id:event.pointerId,target}:undefined;
  },true);
  function endPress(event:PointerEvent){
    if(pressing?.id!==event.pointerId)return;
    // Touch browsers hit-test the emulated click after pointerup. Do not sort in between.
    if(event.type==='pointerup'&&origin&&!origin.matches(':disabled')&&
        origin.contains(doc.elementFromPoint(event.clientX,event.clientY)))return;
    pressing=undefined;
    resumeOrder();
  }
  box.addEventListener('pointerup',endPress,true);
  box.addEventListener('pointercancel',endPress,true);
  function finishClick(){
    origin=undefined;pressing=undefined;resumeOrder();
  }
  box.addEventListener('click',event=>{
    // Keyboard activation has no corresponding pointerdown.
    if(!event.detail&&cardControl(event))waitingAt=undefined;
    // Never transfer a physical gesture to another major or its details, including a cancelled drag.
    if(event.detail&&origin!==undefined&&origin!==cardControl(event)){
      event.preventDefault();event.stopImmediatePropagation();finishClick();
    }
  },true);
  box.addEventListener('click',finishClick);
  // A middle press ends with auxclick, without a subsequent primary click.
  box.addEventListener('auxclick',finishClick);
  box.addEventListener('contextmenu',finishClick);
  function syncPlaceholder(slot:HTMLElement){
    const year=Number(slot.dataset.historyYear);
    const state=failed.has(year)?'查询失败，可在列表末尾重试':history.has(year)?'暂无可核资料':'查询中…';
    const label=year+' 年'+state;
    const text=slot.firstElementChild;
    if(!text)slot.append(el('span','',label));
    else if(text.textContent!==label)text.textContent=label;
  }
  function populate(resetPosition=false,updated=false){
    waitingAt=undefined;
    if(resetPosition){
      idle=undefined;
      extraSpace.remove();
      footerPosition=undefined;
      sourceInUse=undefined;
    }
    const y=body.scrollTop,wasPending=orderPending;
    const focus=doc.activeElement,selection=resetPosition?null:listSelection();
    // A previous choice or retry can retain focus after the viewport moves.
    // Following it again would pull the next target away from the user's tap.
    const leftControl=updated&&focus&&(status.contains(focus)||list.contains(focus))&&visibleTop(focus)===undefined;
    if(leftControl)followControl=false;
    // A preceding result can bring the tail of an old source back into the
    // viewport. Unless the user moved, keep the same action for both years.
    if(!updated||held?.scroll!==y||!idle||!list.contains(idle)||visibleTop(idle)===undefined)idle=undefined;
    if(pressing||selection||hover?.matches(':hover'))idle=undefined;
    const reading=resetPosition||idle?undefined:readingTarget(selection);
    const adding=followControl&&focus instanceof HTMLElement&&list.contains(focus)&&focus.matches('.md-add');
    const parked=footerPosition===y&&[...list.querySelectorAll('details[open]')].some(s=>visibleTop(s)!==undefined);
    // Scrolling can preserve only one target. If several cards have tappable
    // actions in view, leave their relative order intact until the user acts.
    const actions=!resetPosition&&!reading&&(updated||adding)&&!parked?visibleActions():undefined;
    idle??=actions?.closest;
    const mark=reading??idle;
    const top=mark?visibleTop(mark):undefined;
    // Even a one-pixel move between arrivals establishes a new reading position.
    const wanted=held&&held.mark===mark&&held.actual===top&&held.scroll===y?held.wanted:top;
    held=undefined;
    // Reorder around an off-screen selection so the browser keeps its original nodes.
    // A selection spanning multiple cards can delay sorting without moving the viewport.
    const target=mark??selection?.focusNode??focus;
    const q=search.value.trim().toLowerCase();
    const data=active.items.filter(item=>item.plan.majorName!.toLowerCase().includes(q)).map(item=>{
      const rows=years(item),facts=majorFacts(item.plan);
      const last=rows.find(r=>r.rank!==null)?.rank;
      const key=sort.value==='招生人数'?-item.plan.planCount!:sort.value==='学费'?
        (/^\d+(\.\d+)?$/.test(facts.fee)?Number(facts.fee):Infinity):
        sort.value==='最低位次'?last??Infinity:last?-last:Infinity;
      return {item,rows,key,code:facts.code||'~'};
    });
    const saved=new Set(initial);
    data.sort((a,b)=>Number(saved.has(b.item.plan.id!))-Number(saved.has(a.item.plan.id!))||a.key-b.key||a.code.localeCompare(b.code));
    const cards=data.map(({item,rows})=>{
      const card=rendered.get(item)||makeCard(item);
      const years=card.querySelector<HTMLElement>('.md-years')!;
      // A reference note may arrive together with either missing year.
      years.classList.toggle('md-reference',!!o.history&&rows[0]?.rank===null);
      const elements=rows.map(r=>{
        const line=scoreRow(doc,r,'major','md-year');
        const current=years.querySelector<HTMLElement>('[data-year="'+r.year+'"]');
        return current?.isEqualNode(line)?current:line;
      });
      // Keep the action below each year in place, including when the older response wins.
      if(o.history){
        for(let y=item.plan.year-1;y>=Math.max(2024,item.plan.year-2);y--){
          if(rows.some(row=>row.year===y))continue;
          let slot=years.querySelector<HTMLElement>('[data-history-year="'+y+'"]');
          if(!slot){
            slot=el('div','md-await');
            slot.dataset.historyYear=String(y);
            const note=o.comparisonSpace(item.plan,y);
            if(note)slot.dataset.comparison=note;
          }
          syncPlaceholder(slot);
          elements.splice(item.plan.year-y,0,slot);
        }
      }
      arrange(years,elements,target);
      return card;
    });
    // Home can leave the prior focus far below the viewport. Moving the
    // first card in that case would take the reader away from the top.
    const holdTop=leftControl&&y===0&&list.firstElementChild!==cards[0];
    const holdActions=updated&&(actions?.several||holdTop);
    const selecting=spansCards(selection);
    orderPending=(!!holdActions||!!reading&&top!==undefined||selecting)&&list.childElementCount===cards.length&&
      cards.every(card=>card.parentNode===list)&&cards.some((card,i)=>list.children[i]!==card);
    if(!orderPending)arrange(list,cards,target);
    if(!cards.length)list.append(el('p','md-empty','暂无数据'));
    if(focus instanceof HTMLElement&&focus!==doc.activeElement&&list.contains(focus))retainFocus(focus);
    body.scrollTop=resetPosition?0:y;
    update();
    if(mark&&wanted!==undefined&&list.contains(mark))holdPosition(mark,wanted);
    if(resetPosition&&wasPending)showStatus();
    else revealCurrent(!resetPosition);
    // A multi-card selection has its own release event, even off screen.
    if(holdActions&&orderPending&&!selecting)waitingAt=body.scrollTop;
  }
  const pending=new Set<number>();
  const message=el('span');
  message.setAttribute('aria-live','polite');
  status.tabIndex=-1;
  const retry=button('md-more','重试',()=>{
    for(const year of [...failed])o.history!.retry(year);
  });
  function showStatus(){
    for(const slot of list.querySelectorAll<HTMLElement>('.md-await'))syncPlaceholder(slot);
    if(!status.contains(message))status.append(message);
    if(failed.size){
      message.textContent=[...failed].sort((a,b)=>b-a).join('、')+' 年查询失败。';
      if(!status.contains(retry))status.append(retry);
      if(doc.activeElement===status)retainFocus(retry);
    }else{
      message.textContent=pending.size?'查询历年专业记录中…':
        majorHistoryScope+'历年校区、专业代码和选科可能变化。专业分与组线分开，未公布位次时参考同分末位，按位次折算等效分。无确切记录显示 —。';
      if(orderPending)message.textContent+=' 结束当前操作后更新排序。';
      if(doc.activeElement===retry)retainFocus(status);
      retry.remove();
    }
    revealCurrent(true);
  }
  function loadYears(){
    const source=o.history;
    if(!source)return;
    for(let y=plan().year-1;y>=Math.max(2024,plan().year-2);y--){
      source.watch(y,status,{
        loading(){pending.add(y);failed.delete(y);showStatus()},
        success(packet){
          if(!box.open)return;
          pending.delete(y);history.set(y,packet.records);populate(false,true);showStatus();
        },
        error(){if(box.open){pending.delete(y);failed.add(y);showStatus()}}
      });
    }
  }
  function activate(group:MajorGroup,focus:boolean){
    active=group;
    initialize();search.value='';buttons.clear();rendered.clear();
    const item=first(),p=plan();
    const seats=(items:Item[])=>items.reduce((n,i)=>n+i.plan.planCount!,0);
    const all=group.all||group.items;
    const {subject,requirement}=subjectSummary(displayedPlans(group).map(row=>row.plan));
    showPlanSubjects=!p.groupCode||!requirement;
    const summary=el('div','md-meta');
    const counts=p.groupCode?['招生人数 '+seats(all)]:['匹配计划合计 '+seats(group.items)];
    if(p.groupCode&&all.length>group.items.length)counts.push('当前匹配 '+seats(group.items)+' 人');
    for(const text of ['院校代码 '+(item.line?.schoolCode||'—'),...counts,'选科要求 '+subject])
    {
      const field=el('span','',text);
      if(text.startsWith('选科要求')&&requirement){
        field.title=requirement;field.setAttribute('aria-label',field.title);
      }
      summary.append(field);
    }
    schoolInfo.replaceChildren(el('h3','',title(item)),summary);
    const hint=[];
    if(readonly)hint.push(readonly);
    else if(others)hint.push('本组另有 '+others+' 个已选专业未在本列表显示，保存将保留这些专业。'+
      (hunanGroup(profile,p.groupCode||'')?'专业服从适用于整组计划。':''));
    if(!p.groupCode)hint.push(item.line?.groupCode?'辅助表参考 '+item.line.groupCode+' 组，请逐专业核对。':'未列组号，以下各专业单独核对招生条件。');
    if(sort.value==='录取概率'&&!active.reference)hint.push('暂无专业录取概率，按往年最低位次参考排序。');
    notice.textContent=hint.join(' ');
    body.setAttribute('aria-label',(p.groupCode||'未列组号')+' 专业');
    for(const [i,element] of [...tabs.children].entries()){
      const tab=element as HTMLButtonElement;
      const selected=groups[i]===active;
      tab.setAttribute('aria-selected',String(selected));tab.tabIndex=selected?0:-1;
      if(selected){
        if(focus)tab.focus({preventScroll:true});
        tabs.scrollLeft=tab.offsetLeft-(tabs.clientWidth-tab.offsetWidth)/2;
      }
    }
    populate(true);
  }
  for(const [index,group] of groups.entries()){
    const item=group.items[0]!,code=item.plan.groupCode||'未列';
    const tab=button('md-tab','',()=>{if(group!==active)activate(group,true)});
    tab.setAttribute('role','tab');tab.dataset.group=code;
    const badge=el('span','',group.reference?'专项':item.band);
    badge.dataset.tier=group.reference?'专项':item.band;
    const tabTitle=item.plan.groupCode?'['+code+']':item.line?.groupCode?
      '参考 '+item.line.groupCode:'未列 · '+(item.plan.admissionType||item.kind);
    tab.append(el('span','',tabTitle),badge);
    tab.onkeydown=e=>{
      const i=({ArrowRight:(index+1)%groups.length,ArrowLeft:(index+groups.length-1)%groups.length,Home:0,End:groups.length-1} as Record<string,number>)[e.key];
      if(i!==undefined){e.preventDefault();if(i!==index)activate(groups[i]!,true)}
    };
    tabs.append(tab);
  }
  search.oninput=()=>populate(true);
  sort.onchange=()=>{
    const prob='暂无专业录取概率，按往年最低位次参考排序。';
    notice.textContent=notice.textContent.replace(prob,'').trim();
    if(sort.value==='录取概率'&&!active.reference)notice.textContent+=prob;
    populate(true);
  };
  adjust.onchange=update;
  box.oncancel=e=>{e.preventDefault();requestClose()};
  box.onclick=e=>{
    if(e.target!==box)return;
    const r=box.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)requestClose();
  };
  box.addEventListener('gaojiu:selection-stale',()=>{
    stale=true;
    const prompt=box.querySelector<HTMLDialogElement>('.md-confirm[open]');
    if(prompt)prompt.close();
    for(const b of tabs.querySelectorAll('button'))b.disabled=true;
    update();
  });
  signal.addEventListener('abort',dispose,{once:true});
  box.showModal();activate(active,false);
  if(o.resume&&!readonly){
    slots=[...o.resume.slots];touched=o.resume.touched;
    adjust.value=o.resume.adjustment;search.value=o.resume.search;sort.value=o.resume.sort;
    notice.textContent='已恢复本页未保存的选择，请核对后保存。 '+notice.textContent;
    populate(true);
  }else if(o.preselect&&!readonly&&scope.length===1&&limit>0&&scope[0]?.planId&&!initial.length){
    slots=toggleSlot(slots,scope[0].planId,limit);touched=true;update();
  }
  loadYears();
}
