import {releaseOnScrollIntent} from './scroll-intent.ts';
import {followPlanSource} from './source-visibility.ts';
import {historyControl,historyFocus} from './history-control.ts';
import {majorHistoryScope,fillScoreCell,scoreRow,trendYear} from './score-row.ts';
import {groupAdjustment,groupBand,sheetRules,sheetGroups,changeSheet,unitKey,type Unit,type SheetProfile,type SheetCommand,type Place} from '../domain/voluntary.ts';
import type {SelectionEntry as Entry} from '../domain/major-selection.ts';
import type {SheetCatalog} from './recommendations.ts';
import type {Plan,SheetAction} from '../application/manage-sheets.ts';
export {manageSheets} from '../application/manage-sheets.ts';

// A reference note can wrap over several lines beyond the reserved score grid.
// Preserve the current control's screen position, never a saved scroll offset.
function keepSheetSource(surface:HTMLElement,signal:AbortSignal){
  const doc=surface.ownerDocument;
  let mark:HTMLElement|undefined,contact:{x:number;y:number}|undefined;
  const stop=()=>{mark=undefined;contact=undefined};
  releaseOnScrollIntent(doc,stop,signal);
  function track(e:Event){
    const item=e.target instanceof Element?e.target.closest<HTMLElement>('summary,a'):null;
    if(!item?.closest('.vs-major details')){stop();return}
    // A pointer can reach a tiny edge even when the centre is under the sticky bar.
    // Mousedown may focus the same element before its pointerup.
    if(e.type==='pointerdown'&&e instanceof PointerEvent)contact={x:e.clientX,y:e.clientY};
    else if(item!==mark||e.type==='click')contact=undefined;
    mark=item;
  }
  for(const type of ['focusin','click','pointerdown'])surface.addEventListener(type,track,{signal});
  surface.addEventListener('focusout',e=>{if(e.target===mark)stop()},{signal});
  for(const type of ['pointercancel','visibilitychange'])doc.addEventListener(type,stop,{signal});
  doc.defaultView?.addEventListener('blur',stop,{signal});
  signal.addEventListener('abort',stop,{once:true});
  return (slot:HTMLElement,line:HTMLElement)=>{
    const node=mark;
    if(!node||!surface.contains(node)||!(slot.compareDocumentPosition(node)&Node.DOCUMENT_POSITION_FOLLOWING)){
      slot.replaceChildren(line);return;
    }
    // A wrapped link may start behind the sticky navigation.
    const box=node.getBoundingClientRect();
    const hit=(x:number,y:number)=>node.contains(doc.elementFromPoint(x,y));
    const visible=contact?hit(contact.x,contact.y):Array.from(node.getClientRects()).some(r=>
      hit(r.left+r.width/2,r.top+r.height/2));
    slot.replaceChildren(line);
    if(!visible)return;
    const top=node.getBoundingClientRect().top-box.top;
    if(top)doc.scrollingElement?.scrollBy({top,behavior:'instant'});
  };
}

const paths={
  pen:'M4 15 16 3l5 5L9 20l-6 1 1-6Zm9-9 5 5M13 21h8',
  move:'M12 2v20M2 12h20M8 6l4-4 4 4M8 18l4 4 4-4M6 8l-4 4 4 4M18 8l4 4-4 4',
  swap:'M3 7h18l-5-5m5 15H3l5 5',
  trash:'M3 6h18M9 3h6M5 6l1 15h12l1-15M10 10v7m4-7v7',
  add:'M3 3h18v18H3zM7 12h10M12 7v10',
  copy:'M8 8h13v13H8zM4 16H3V3h13v1',
  download:'M12 3v12m-5-5 5 5 5-5M3 15v6h18v-6',
  plan:'M5 3h14v18H5zM9 8h6m-6 4h6m-6 4h4',
  school:'M2 9 12 3l10 6H2Zm3 3v6m5-6v6m4-6v6m5-6v6M3 21h18',
  shield:'M12 2 3 6v5c0 5 4 9 9 11 5-2 9-6 9-11V6L12 2ZM8 12l3 3 5-6',
  down:'m5 9 7 7 7-7',close:'M5 5l14 14M5 19 19 5',plus:'M4 12h16M12 4v16'
};
type Icon=keyof typeof paths;
const modes=['精简模式','详细模式','表格模式'] as const;
type Mode=typeof modes[number];
type State={mode:Mode;expanded:Set<string>;focusKey?:string;message?:string};
type Profile=SheetProfile&{subjects?:string[];score?:string;rank?:string};
type Description=NonNullable<ReturnType<SheetCatalog['lookup']>>;
type SheetOptions={
  state:State;context:Profile;plan:Plan|null;plans:Plan[];list:Entry[];catalog:SheetCatalog|null;
  compatible:boolean;ready:boolean;
  schoolById:(id:string)=>{name:string;province?:string;city?:string;ownership?:string;supervisor?:string;admissionsUrl?:string}|undefined;
  majorById:(id:string)=>{name:string}|undefined;
  commit:(rows:Entry[],active?:Entry)=>string;manage:(action:SheetAction)=>string;
  place:(slot:Place)=>string;exportPlan:(notify:(text:string)=>void)=>string;
};

function controls(doc:Document){
  function el<K extends keyof HTMLElementTagNameMap>(tag:K,cls='',text=''){
    const e=doc.createElement(tag);e.className=cls;e.textContent=text;return e;
  }
  function icon(key:Icon){
    const svg=doc.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
    const p=doc.createElementNS(svg.namespaceURI,'path');p.setAttribute('d',paths[key]);svg.append(p);return svg;
  }
  function button(label:string,action:()=>void,key?:Icon,cls=''){
    const b=el('button',cls,label);b.type='button';b.onclick=action;
    if(key)b.prepend(icon(key));return b;
  }
  function iconButton(label:string,key:Icon,action:()=>void){
    const b=button('',action,key,'vs-icon');b.setAttribute('aria-label',label);b.title=label;return b;
  }
  function modal(title:string){
    const box=el('dialog','vs-dialog');box.setAttribute('aria-label',title);
    const head=el('header');head.append(el('h3','',title),iconButton('关闭','close',()=>box.close()));
    const body=el('div','vs-dialog-body'),error=el('p','vs-error'),footer=el('footer');
    error.setAttribute('role','alert');box.append(head,body,error,footer);
    box.onclose=()=>box.remove();
    return {body,show(host:HTMLElement,action?:()=>string){
      const cancel=button(action?'取消':'知道了',()=>box.close());footer.append(cancel);
      if(action){
        const ok=button('确定',()=>{
          const message=action();
          if(message)error.textContent=message;
          else if(box.open)box.close();
        },undefined,'vs-ok');
        footer.append(ok);
        box.onkeydown=e=>{if(e.key==='Enter'&&e.target instanceof HTMLInputElement&&!e.isComposing){e.preventDefault();ok.click()}};
      }
      host.append(box);box.showModal();body.querySelector<HTMLElement>('input,select')?.focus();
    }};
  }
  return {el,button,iconButton,icon,modal};
}

type TabsOptions={
  mode:string|null;context:Profile;list:Entry[];place?:Place;cancel:()=>void;
  diagnose:()=>void|null;review:()=>void;
};

export {restoreFilters,filterScope} from './recommendation-state.ts';

export function tabs(host:HTMLElement,o:TabsOptions){
  const {el,button,modal}=controls(host.ownerDocument);
  const count=sheetGroups(o.list,!!sheetRules(o.context)).filter(g=>!g.reserve).length;
  const route=(mode:string)=>{host.ownerDocument.defaultView!.location.hash='admissions/plans'+(mode?'?view='+mode:'')};
  const go=(label:string,key:Icon,mode:string,action:()=>void)=>{
    const b=button(label,action,key);
    b.setAttribute('aria-pressed',String((o.mode||'')===mode));return b;
  };
  const home=go('模拟填报','pen','',()=>route('')),custom=go('定制方案','school','custom',()=>route('custom'));
  const list=go('志愿表','plan','sheet',o.review);
  if(count)list.append(el('span','','('+count+')'));
  list.setAttribute('aria-label',count?'志愿表('+count+')':'志愿表');
  const show=button('防掉档诊断',()=>{
    if(o.diagnose()!==null)return;
    const box=modal('防掉档诊断');
    box.body.append(el('p','',o.list.length?'暂时无法对照当前选科和计划，请检查高考信息与志愿表是否匹配。':'志愿表为空，请先加入专业。'));
    box.show(host);
  },'shield');
  host.replaceChildren(home,custom,list,show);
  if(o.place&&o.mode!=='sheet'){
    const box=el('div','vs-place','正为'+(o.place.reserve?'备选':'志愿')+o.place.position+'选择院校专业组');
    box.append(button('取消指定位置',o.cancel));host.after(box);
  }
}

export function mount(host:HTMLElement,o:SheetOptions){
  const doc=host.ownerDocument,{el,button,iconButton,icon,modal}=controls(doc);
  const {catalog,context,state,list,plan}=o;
  const fixed=sheetRules(context),groups=sheetGroups(list,!!fixed);
  const primary=groups.filter(g=>!g.reserve),spares=groups.filter(g=>g.reserve);
  const profile=[context.province,context.year+'年',context.examType,context.batch,context.subjects?.join('/'),
    context.score&&context.score+'分',context.rank&&'位次 '+context.rank].filter(Boolean).join(' ');
  const details=new Map(list.map(e=>[e,catalog?.lookup(e)]));
  const sequence=(g:Place)=>(g.reserve?'备选':'志愿')+g.position;
  const mainTitle=(e:Entry)=>o.schoolById(e.schoolId)?.name||'院校待核';
  const majorTitle=(e:Entry)=>e.planMajor||o.majorById(e.majorId)?.name||'专业待确定';
  const tier=(g:Unit)=>groupBand(g.items.map(e=>details.get(e)?.item.band||'待核'));
  const description=(g:Unit)=>g.items.map(e=>details.get(e)).find((x):x is Description=>!!x);
  const name=(g:Unit)=>{
    const data=description(g),entry=g.items[0]!;
    const label=data?.name||mainTitle(entry);
    if(entry.groupCode)return label+' ['+entry.groupCode+'组]';
    const code=!data?.item.plan.groupCode&&data?.item.line?.groupCode;
    if(!code)return label;
    return label+' [参考 '+code+' 组] · 辅助表'+(code==='Y02'?' · 不组织专业考试':'');
  };
  const years=[0,1,2].map(i=>Number(context.year)-i);
  const message=el('div','vs-feedback');message.setAttribute('role','status');
  const body=el('div','vs-content');
  let alive=true;
  function notify(text:string){
    message.textContent=text;
    if(text)message.scrollIntoView({block:'center'});
  }
  function write(command:SheetCommand){
    const change=changeSheet(list,!!fixed,command);
    return change.error||o.commit(change.next,change.next.find(e=>unitKey(e)===command.key));
  }
  function remove(g:Unit,entry?:Entry){
    const box=modal(entry?'删除专业':'删除志愿');
    box.body.append(el('p','','确定删除'+sequence(g)+'的'+(entry?majorTitle(entry):name(g)+'和已选的 '+g.items.length+' 个专业')+'吗？'));
    box.show(host,()=>write(entry?{kind:'remove',key:g.key,id:entry.id!}:{kind:'delete',key:g.key}));
  }
  function move(g:Unit,kind:'move'|'swap'|'major',entry?:Entry){
    const box=modal(entry?'移动专业':kind==='move'?'移动志愿':'互换志愿');
    box.body.append(el('p','',sequence(g)+'　'+(entry?majorTitle(entry):name(g))));
    const section=el('select');section.setAttribute('aria-label','志愿区');
    if(!entry&&fixed){
      for(const label of ['志愿表','备选区'])section.append(el('option','',label));
      section.selectedIndex=Number(g.reserve);box.body.append(section);
    }
    const position=el('input');position.type='number';position.min='1';position.inputMode='numeric';position.setAttribute('aria-label','目标位置');
    const hint=el('p','vs-hint');
    function update(){
      const reserve=section.selectedIndex===1;
      const total=entry?g.items.length:!fixed?200:reserve?fixed.reserve:fixed.primary;
      position.max=String(total);position.placeholder='请输入 1–'+total;
      hint.textContent=entry?'只改变这个志愿内的专业顺序。':kind==='swap'?'与已填位置交换整个专业组。':reserve!==g.reserve?'跨区遇已填位置时将互换整组。':'移到已填位置时，其余志愿依次顺移。';
    }
    update();section.onchange=update;
    const label=el('label','','目标位置');label.append(position);box.body.append(label,hint);
    box.show(host,()=>{
      const to=position.valueAsNumber;
      if(kind==='major')return write({kind,key:g.key,id:entry!.id!,to});
      return write({kind,key:g.key,to,reserve:section.selectedIndex===1});
    });
  }
  function manage(kind:SheetAction['kind']){
    if(kind==='switch'){
      const box=modal('切换志愿表');
      const select=el('select');select.setAttribute('aria-label','志愿表');
      for(const p of o.plans){
        const opt=el('option','',p.name+' · '+p.province+' '+p.year);opt.value=p.id;opt.selected=p.id===plan?.id;select.append(opt);
      }
      box.body.append(select);box.show(host,()=>o.manage({kind,id:select.value}));
    }else if(kind==='rename'){
      const box=modal('修改表名称'),input=el('input');input.type='text';input.value=plan?.name||'';
      input.setAttribute('aria-label','志愿表名称');input.placeholder='请输入志愿表名称';
      box.body.append(input,el('p','vs-hint','最多 12 个字'));box.show(host,()=>o.manage({kind,name:input.value}));
      input.select();
    }else{
      const box=modal(kind==='new'?'新建志愿表':'复制志愿表');
      box.body.append(el('p','',kind==='new'?'确定根据当前高考信息新建空白志愿表并切换吗？':'确定复制「'+plan?.name+'」的全部志愿并切换到副本吗？'));
      box.show(host,()=>o.manage({kind}));
    }
  }
  const tools=el('div','vs-tools'),switcher=el('div','vs-switcher'),actions=el('div','vs-actions');
  switcher.setAttribute('role','radiogroup');switcher.setAttribute('aria-label','志愿表显示模式');
  for(const mode of modes){
    const label=el('label'),radio=el('input');radio.type='radio';radio.name='voluntary-mode';
    radio.checked=state.mode===mode;radio.value=mode;
    radio.onchange=()=>{if(radio.checked){state.mode=mode;message.textContent='';draw()}};
    label.append(radio,el('span','',mode));switcher.append(label);
  }
  const choose=button('切换',()=>manage('switch'),'swap');
  choose.disabled=!o.plans.length;
  const create=button('新建',()=>manage('new'),'add'),copy=button('复制',()=>manage('copy'),'copy');
  const download=button('导出',()=>notify(o.exportPlan(notify)),'download','vs-outline');
  copy.disabled=!plan;download.disabled=!list.length;
  actions.append(choose,create,copy,download);tools.append(switcher,actions);
  const summary=el('section','vs-summary'),info=el('div','vs-info');
  const heading=el('div','vs-heading'),title=el('h1','',plan?.name||'我的志愿表');
  heading.append(title);
  if(plan){
    const rename=iconButton('修改表名称','pen',()=>manage('rename'));
    rename.disabled=!o.compatible;
    heading.append(rename);
  }
  const titleArea=el('div','vs-title'),profileLine=el('p','',profile);
  titleArea.append(heading,profileLine);info.append(titleArea);
  const total=el('div','vs-capacity');
  total.append(el('b','',String(primary.length)),el('span','',fixed?' / '+fixed.primary:' 组'),el('small','',fixed?'已填 / 可填':'已填志愿'));
  const risk=el('div','vs-risk'),bar=el('div','vs-bar'),labels=el('div','vs-labels');
  for(const band of ['冲','稳','保','高风险','待核']){
    const n=primary.filter(g=>tier(g)===band).length;
    if(!n&&band.length>1)continue;
    const portion=primary.length?n/primary.length*100:0;
    const part=el('i');part.dataset.tier=band;part.style.width=portion+'%';bar.append(part);
    const label=el('span','',band+' '+n+' 组');label.dataset.tier=band;
    if(primary.length)label.append(el('small','',Number(portion.toFixed(1))+'%'));
    labels.append(label);
  }
  risk.append(bar,labels);info.append(total,risk);summary.append(info);
  const tip=el('div','vs-tip');tip.append(el('strong','','填报提醒'),el('span','',
    !o.compatible?'这份志愿表与当前高考信息的省份、年份、批次或类别不同，当前只读，请切换后再编辑。':
    !o.ready?'当前条件可整理意向。模拟推荐限湘鄂赣新高考普通类本科批。':
    !primary.length?'在模拟填报中选择专业，保存后即可在这里核对。':
    !catalog?'暂时无法匹配招生资料，原志愿已保留。请核对高考信息或重试。':
    '主表按专业组分档，仅供演练。请核对专业限制和调剂意愿，到考试院正式填报。'));
  summary.append(tip);
  if([...details.values()].some(d=>d?.item.kind==='中外合作办学')){
    const note=el('div','vs-warning');note.append(el('b','','重要提示　'),doc.createTextNode('含中外合作办学专业，请核对学费、授课语言和培养地点。'));summary.append(note);
  }
  if(list.some(e=>!details.get(e)))summary.append(el('p','vs-hint','有手填或暂未唯一匹配的专业。保留原记录，未核对的字段以“—”显示。'));
  function open(g:Unit,trigger:HTMLButtonElement){
    const entry=g.items.find(e=>details.has(e)&&!!details.get(e));
    if(!entry||!catalog?.open(entry,trigger))notify('该组暂时没有可匹配的专业计划，请核对高考信息和计划年份。');
  }
  function manageGroup(g:Unit){
    const panel=el('div','vs-row-tools');
    const edit=iconButton('修改专业','pen',()=>open(g,edit));
    edit.disabled=!description(g);
    panel.append(edit,iconButton('移动'+sequence(g),'move',()=>move(g,'move')),iconButton('互换'+sequence(g),'swap',()=>move(g,'swap')),
      iconButton('删除'+sequence(g),'trash',()=>remove(g)));
    if(!o.compatible)for(const b of panel.querySelectorAll('button'))b.disabled=true;
    return panel;
  }
  function available(place:Place){
    const add=button('添加',()=>{const error=o.place(place);if(error)notify(error)},'plus','vs-outline');
    add.disabled=!o.compatible||!o.ready;
    return add;
  }
  function metric(label:string,value:string){
    const span=el('span','',label+' ');span.append(el('b','',value));return span;
  }
  function number(n:number|null|undefined,unit:string){
    return n==null?'—':n+unit;
  }
  const lifetime=new AbortController();
  const replaceYear=keepSheetSource(body,lifetime.signal);
  const transfer=historyFocus(body,{target:doc,signal:lifetime.signal});
  function fillHistory(target:HTMLElement,d:Description,year:number,cell?:HTMLTableCellElement){
    if(!catalog||year<2024)return;
    historyControl(catalog.history,year,target,data=>{
      if(!alive)return null;
      const r=catalog.reading(d.item.plan,year,data.records);
      if(cell){fillScoreCell(doc,target,r);return cell}
      const line=scoreRow(doc,r,'major','vs-year');
      replaceYear(target,line);
      return line;
    },transfer);
  }
  function fee(d:Description){
    if(!d.extra.fee)return '—';
    const staged=d.warning.match(/前\s*(\d+)\s*年[^。]*[，,](第.*?收费)/);
    return staged?d.extra.fee+'（前'+staged[1]+'年，'+staged[2]+'）':d.extra.fee;
  }
  // Reserve the six metric columns, including a long rank difference.
  // CSS draws the width samples only in an inaccessible, hidden grid.
  // There is no score text to copy, index or read before the query succeeds.
  function historyMask(notes:string[]){
    const space=el('div','vs-year-mask');
    space.setAttribute('aria-hidden','true');
    for(const [label,value] of [
      ['00文文文','0000文'],['文文文','000文'],['文文文文','000000文'],
      ['文文文文','文文000000文'],['文文文','000文'],['文文文文','文000.0文']
    ] as const){
      const cell=el('span');
      cell.dataset.label=label;cell.dataset.value=value;space.append(cell);
    }
    for(const note of notes){
      const mask=el('small');mask.dataset.mask=note;space.append(mask);
    }
    return space;
  }
  function majorRow(g:Unit,index:number){
    const row=el('div','vs-major'),entry=g.items[index];
    row.append(el('span','vs-major-index','专业'+(index+1)));
    if(!entry){
      const add=button('添加专业',()=>open(g,add),'plus','vs-outline');
      add.disabled=!description(g);row.append(add);return row;
    }
    const info=el('div','vs-major-info'),d=details.get(entry);
    info.append(el('h4','',majorTitle(entry)));
    if(d){
      if(d.warning)info.append(el('p','vs-restrictions',d.warning));
      const metrics=el('div','vs-facts');
      const {extra,item}=d;
      metrics.append(metric(String(item.plan.year).slice(-2)+'年招生',number(item.plan.planCount,'人')),
        metric('专业代码',extra.code||'—'),metric('学费/学制',fee(d)+' / '+(extra.duration||'—')));
      info.append(metrics);
      if(extra.auxiliary)info.append(el('small','vs-hint','专业代码据辅助表，正式填报请核对省考试院计划。'+(extra.durationRef?'学制仅供参考。':'')));
      if(state.mode==='详细模式'){
        const history=el('div','vs-history');history.append(el('small','vs-hint','专业录取 · '+majorHistoryScope+'历年校区、专业代码、选科与组号可能变化，未公布位次时参考同分末位'));
        const p=d.item.plan;
        history.append(scoreRow(doc,d.current,'major','vs-year'));
        for(const year of years.slice(1)){
          const slot=el('div','vs-past');
          const line=el('div','vs-past-result',year+' 年暂无可核资料');
          slot.append(historyMask(catalog?.historyNotes(p,year)??[]));
          slot.append(line);history.append(slot);fillHistory(line,d,year);
        }
        info.append(history);
      }
      info.append(followPlanSource(d.proof()));
    }else info.append(el('p','vs-hint',entry.planId?'原计划待核对':'手填意向 · 未核对招生计划'));
    if(entry.note&&entry.note!==d?.sourceNote)info.append(el('p','vs-note',entry.note));
    const tools=el('div','vs-row-tools');
    const order=iconButton('移动专业'+(index+1),'move',()=>move(g,'major',entry));
    order.disabled=!o.compatible||g.items.length===1;
    const del=iconButton('删除专业'+(index+1),'trash',()=>remove(g,entry));
    del.disabled=!o.compatible;tools.append(order,del);row.append(info,tools);
    return row;
  }
  function row(place:Place,g?:Unit){
    const wrap=el('article','vs-row');wrap.dataset.index=String(place.position);
    const id=el('span','vs-index',sequence(place));
    if(!g){
      wrap.classList.add('vs-empty');wrap.append(id,available(place));return wrap;
    }
    const top=el('div','vs-row-head'),lead=el('div','vs-lead');
    const d=description(g),first=g.items[0]!,school=o.schoolById(first.schoolId);
    const band=tier(g),badge=el('span','vs-band',band);badge.dataset.tier=band;lead.append(id,badge);
    const info=el('div','vs-school'),title=el('h3'),nameText=el('span','',name(g));
    title.append(nameText);
    if(school&&first.schoolId){
      const a=el('a','vs-more','›');a.setAttribute('aria-label','查看院校详情');
      a.href='#admissions/school?id='+encodeURIComponent(first.schoolId);title.append(a);
    }
    info.append(title);
    const meta=el('p','vs-meta',[school?.province,school?.city,school?.ownership==='未标注'?'':school?.ownership,school?.supervisor,d?.item.plan.batch].filter(Boolean).join(' / '));
    if(school?.admissionsUrl&&/^https?:\/\//.test(school.admissionsUrl)){
      const link=el('a','vs-link','招生官网 ↗');link.href=school.admissionsUrl;link.target='_blank';link.rel='noopener noreferrer';meta.append(link);
    }
    info.append(meta);
    if(d){
      const item=d.item,p=item.plan;
      const count=p.groupCode?d.full.reduce((n,i)=>n+i.plan.planCount!,0):p.planCount;
      const metrics=el('div','vs-facts');
      metrics.append(metric(p.groupCode?String(p.year).slice(-2)+'年招生':'专业计划',number(count,'人')),metric('院校代码',item.line?.schoolCode||'—'),
        metric('选科要求',d.subject));
      if(d.requirement){
        const req=metrics.lastElementChild as HTMLElement;
        req.title=d.requirement;req.setAttribute('aria-label',req.title);
      }
      info.append(metrics);
      if(state.mode==='详细模式'){
        const history=el('div','vs-history');
        const basis=p.groupCode?'已匹配计划合计，位次为组线同分末位':
          item.line?.groupCode?'辅助组号仅供对照，位次为组线同分末位，不计整组名额':'暂无唯一匹配的专业组投档线';
        history.append(el('small','vs-hint','专业组投档 · '+basis));
        if(item.trend)for(const r of item.trend.rows)history.append(scoreRow(doc,trendYear(r),'group','vs-year'));
        else{
          history.append(scoreRow(doc,{...item.metrics,seats:p.groupCode?count??null:null},'group','vs-year'));
          history.append(el('small','vs-hint','暂无已核实的跨年专业组对照'));
        }
        info.append(history);
      }
    }
    const adjustment=groupAdjustment(g.items);
    if(state.mode==='详细模式'||adjustment)info.append(el('p','vs-adjust','专业服从：'+(adjustment||'未选择')));
    const tail=el('div','vs-tail'),panel=el('div','vs-members');
    const expand=button('已填专业'+g.items.length,()=>{
      if(state.expanded.has(g.key))state.expanded.delete(g.key);else state.expanded.add(g.key);
      unfold();
    },undefined,'vs-expand');
    expand.append(icon('down'));
    function unfold(){
      const on=state.expanded.has(g!.key);
      expand.setAttribute('aria-expanded',String(on));panel.hidden=!on;
      if(on&&!panel.childElementCount){
        const slots=fixed&&first.groupCode?Math.max(fixed.perGroup,g!.items.length):g!.items.length;
        for(let i=0;i<slots;i++)panel.append(majorRow(g!,i));
      }
    }
    unfold();tail.append(manageGroup(g),expand);top.append(lead,info,tail);wrap.append(top,panel);return wrap;
  }
  function table(units:Unit[]){
    const region=el('div','vs-scroll'),grid=el('table'),head=el('thead'),headers=el('tr');
    region.tabIndex=0;region.setAttribute('role','region');region.setAttribute('aria-label','左右滑动查看各年专业数据');
    for(const label of ['序号','招生代码','院校名称','院校录取概率','专业代码','专业名称','专业录取概率','招生人数','学制','学费',...years.map(y=>'最低分/最低排名\n'+y)]){
      const th=el('th','',label);th.scope='col';headers.append(th);
    }
    head.append(headers);grid.append(head);region.append(grid);
    for(const g of units){
      const rows=el('tbody'),n=fixed&&g.items[0]!.groupCode?Math.max(6,g.items.length):g.items.length;
      for(let i=0;i<n;i++){
        const tr=el('tr');
        if(i===0){
          for(const value of [String(g.position).padStart(2,'0'),description(g)?.item.line?.schoolCode||'—',name(g),'—']){
            const td=el('td','',value);td.rowSpan=n;tr.append(td);
          }
        }
        const entry=g.items[i],d=entry?details.get(entry):undefined;
        for(const value of [d?.extra.code||'—',entry?majorTitle(entry):'—','—',String(d?.item.plan.planCount??'—'),
          d?.extra.duration?(d.extra.duration+(d.extra.durationRef?'（参考）':'')):'—',d?fee(d):'—'])tr.append(el('td','',value));
        for(const y of years){
          const cell=el('td');
          // History can resolve after a swipe. Only replace the value,
          // keeping the year and major visible when their headings are off screen.
          if(entry)cell.append(el('span','vs-year-major',y+' · '+majorTitle(entry)));
          const value=el('div','','—');
          cell.append(value);
          if(d&&y<d.item.plan.year)fillHistory(value,d,y,cell);
          else if(d&&y===d.item.plan.year&&d.current.score!==null)fillScoreCell(doc,value,d.current);
          tr.append(cell);
        }
        rows.append(tr);
      }
      grid.append(rows);
    }
    const frame=el('div','vs-grid');
    frame.append(el('p','vs-swipe','左右滑动表格，查看学费和各年专业数据。'),region);
    return frame;
  }
  function section(reserve:boolean){
    const units=reserve?spares:primary;
    const area=el('section',reserve?'vs-reserve':'vs-main');
    area.setAttribute('aria-label',reserve?'备选志愿':'我的志愿');
    if(reserve)area.append(el('h2','','备选志愿'),el('p','vs-hint','备选区不计入已填志愿，移回主表后再核对。'));
    if(state.mode==='表格模式'){
      if(units.length)area.append(table(units));else area.append(el('p','vs-hint','暂无已填志愿'));
    }else{
      const used=new Map(units.map(g=>[g.position,g]));
      const limit=fixed?(reserve?fixed.reserve:fixed.primary):0;
      if(limit)for(let i=1;i<=limit;i++)area.append(row({position:i,reserve},used.get(i)));
      for(const g of units)if(g.position>limit)area.append(row(g,g));
      if(!limit&&!units.length)area.append(el('p','vs-hint','暂无已填志愿'));
    }
    return area;
  }
  function draw(){
    if(message.parentElement!==host)body.before(message);
    body.replaceChildren();
    if(state.mode==='表格模式')body.append(el('p','vs-hint','专业代码含辅助表资料。各年按专业显示最低分、位次和换算结果。专业类或培养方案调整请看对应年份的说明。暂无院校或专业录取概率，“—”表示待核。'));
    body.append(section(false));if(fixed||spares.length)body.append(section(true));
  }
  host.replaceChildren(tools,summary,message,body);
  draw();
  const target=groups.find(g=>g.key===state.focusKey);
  message.textContent=state.message||'';
  delete state.message;delete state.focusKey;
  const targetRow=target?body.querySelector<HTMLElement>((target.reserve?'.vs-reserve':'.vs-main')+' .vs-row[data-index="'+target.position+'"]'):null;
  const control=targetRow?.querySelector<HTMLButtonElement>('.vs-expand');
  if(control){
    const tail=control.closest('.vs-tail');
    (tail||targetRow!).prepend(message);
    control.focus({preventScroll:true});control.scrollIntoView({block:'center'});
  }
  else{
    // Scrolling the count itself would also move Tab's starting point past the controls.
    const tabs=host.previousElementSibling,view=doc.defaultView;
    if(view&&tabs){
      const first=body.querySelector('.vs-main .vs-row[data-index="1"] .vs-expand');
      const position=()=>{
        tabs.scrollIntoView({block:'start',behavior:'instant'});
        const edge=tabs.getBoundingClientRect().bottom;
        // Sticky tabs may already be at the top while the old list is scrolled far down.
        let delta=host.getBoundingClientRect().top-edge;
        if(first){
          const gap=parseFloat(view.getComputedStyle(first).scrollMarginBottom)||0;
          delta=Math.max(delta,first.getBoundingClientRect().bottom+gap-view.innerHeight);
        }
        // Use the actual CSS distance, even when scrolling back up. Rounding
        // first can leave the sheet more than a pixel from its anchor after
        // the browser snaps to the display's physical pixels.
        view.scrollBy({top:delta,behavior:'instant'});
        if(first){
          // The title, capacity and risk figures may share a row. Advancing past
          // one clipped item must not leave its neighbour partly under the tabs.
          const cut=tabs.getBoundingClientRect().bottom;
          const rows=[switcher,actions,heading,profileLine,total,bar,labels,
            ...summary.querySelectorAll('.vs-tip,.vs-warning,.vs-hint')];
          const boxes=rows.map(el=>el.getBoundingClientRect()).sort((a,b)=>a.top-b.top);
          let offset=0;
          for(const {top,bottom} of boxes){
            if(top>=cut+offset-0.5)break;
            // Adjacent lines can share a fractional edge. Rounding up
            // here can mark the entire next line as clipped. Let the
            // browser round once when it applies the final scroll.
            if(bottom>cut+offset+0.5)offset=bottom-cut;
          }
          if(offset)view.scrollBy({top:offset,behavior:'instant'});
        }
        // Keep the established reverse keyboard path from row actions in short landscape views.
        if(first&&view.innerHeight<500)first.closest('.vs-tail')?.querySelector('.vs-row-tools button')
          ?.scrollIntoView({block:'nearest',behavior:'instant'});
      };
      position();
      if(first){
        // A rotation can hide the first count. Once the user interacts,
        // keep their reading position instead of returning to the first row.
        // Don't let native scroll anchoring move the sheet while we are
        // still aligning the first count on rotation. Restore it on input.
        host.classList.add('vs-aligning');
        const alignment=new AbortController();
        const stop=()=>{
          host.classList.remove('vs-aligning');
          alignment.abort();
        };
        // Sticky tabs can stay at y=0 even after the reader has scrolled.
        // Their normal-flow position is just above the sheet. When the site
        // header wraps, the browser may keep that position fixed by changing
        // scrollY before the first resize event.
        const tabOrigin=()=>host.getBoundingClientRect().top-tabs.getBoundingClientRect().height;
        let width=view.innerWidth,height=view.innerHeight,aligned=view.scrollY,origin=tabOrigin();
        const sameViewport=()=>width===view.innerWidth&&height===view.innerHeight;
        const moved=()=>{
          // Scrollbars and assistive navigation may move the page without
          // sending a pointer or keyboard event to the document.
          if(sameViewport()&&view.scrollY!==aligned)stop();
        };
        const resize=()=>{
          if(sameViewport()||!first.isConnected)return;
          // The viewport may resize before a pending scroll event. Once
          // the reader has moved, leave their position to the browser.
          if(view.scrollY!==aligned){
            const now=tabOrigin();
            const layoutShift=now+view.scrollY-(origin+aligned);
            // The browser may keep the tabs at their normal position or
            // at the sticky edge. In the second case it compensates only
            // for the part of the shift that would unpin the tabs.
            const heldAtTop=origin<0&&origin+layoutShift>0&&Math.abs(now)<=1;
            if(Math.abs(layoutShift)<0.5||(!heldAtTop&&Math.abs(now-origin)>1)){
              stop();return;
            }
          }
          width=view.innerWidth; height=view.innerHeight;
          position();
          aligned=view.scrollY;origin=tabOrigin();
        };
        const signal=alignment.signal;
        lifetime.signal.addEventListener('abort',stop,{once:true,signal});
        view.addEventListener('scroll',moved,{passive:true,signal});
        view.addEventListener('resize',resize,{signal});
        for(const event of ['pointerdown','touchstart','wheel','keydown']){
          doc.addEventListener(event,stop,{capture:true,once:true,passive:true,signal});
        }
      }
    }
  }
  function dispose(){
    alive=false;lifetime.abort();
    doc.defaultView?.removeEventListener('hashchange',dispose);
    for(const box of host.querySelectorAll('dialog')){if(box.open)box.close();box.remove()}
  }
  doc.defaultView?.addEventListener('hashchange',dispose,{once:true});
  return dispose;
}
