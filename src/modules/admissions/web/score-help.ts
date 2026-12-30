import type {ScoreYear} from '../domain/score-metrics.ts';
import {scoreRow} from './score-row.ts';

type Level='group'|'major'|'school';
type Reference={province:string;category:string;year:string;score:number|null;myRank:number|null};
type Explanation={title:string;body:string};

function explain(value:ScoreYear,level:Level,reference:Reference,equivalent:boolean):Explanation{
  const {year,score,rank,gap,delta}=value;
  const scope={group:'专业组投档',major:'专业录取',school:'校方招生类别'}[level];
  const title=year+' 年'+scope+(equivalent?'等效分':'最低分');
  if(!equivalent){
    if(score===null)return {title,body:'暂无这项最低分的可核记录。不同层次的分数不能互相替代。'};
    let body='最低分为 '+score+' 分。';
    if(value.rankConflict)body+='位次与适用的分段表不符，暂不比较。';
    else if(rank===null)body+='暂无可核对的最低位次。';
    else{
      body+='最低位次 '+rank+' 名';
      if(gap!==null&&reference.myRank!==null){
        body+=gap===0?'，与你同位次':'，比你（'+reference.myRank+' 名）'+(gap<0?'靠前 ':'靠后 ')+Math.abs(gap)+' 名';
      }
      body+='。未单列位次时，按同分末位参考。';
    }
    return {title,body};
  }
  const scale=reference.year+' 年'+reference.province+reference.category+'一分一段表';
  if(rank===null||value.rankConflict){
    return {title,body:(value.rankConflict?'位次口径待核':'暂无可核对的最低位次')+'，无法换算为 '+reference.year+' 年的分数。'};
  }
  if(value.equivalent===null)return {title,body:'在 '+scale+'中无法唯一匹配 '+rank+' 名，暂不换算。'};
  let body='按 '+scale+'，最低位次 '+rank+' 名对应 '+value.equivalent+' 分。';
  if(reference.score!==null&&delta!==null){
    body+=delta===0?'与你的 '+reference.score+' 分同分。':
      '比你的 '+reference.score+' 分'+(delta>0?'高 ':'低 ')+Math.abs(delta)+' 分。';
  }
  return {title,body};
}

// Try the nearest free space, reserving the other years and the card's
// actions. On very short screens the explanation itself can scroll.
function placeNote(button:HTMLElement,tip:HTMLElement){
  const doc=button.ownerDocument;
  if(!button.isConnected||!tip.isConnected||!button.getClientRects().length)return false;
  const r=button.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;
  const dialog=button.closest('dialog'),bounds=dialog?.getBoundingClientRect();
  const start=bounds?.left??0,edge=bounds?.top??0;
  const width=dialog?.clientWidth??doc.documentElement.clientWidth;
  const height=dialog?.clientHeight??doc.documentElement.clientHeight;
  // When a row crosses the scroll boundary a real tap can still hit the
  // exposed strip. Check the visible portion, not the offscreen centre.
  function exposed(el:HTMLElement,b:DOMRect){
    const top=Math.max(b.top,edge),bottom=Math.min(b.bottom,edge+height);
    const left=Math.max(b.left,start),right=Math.min(b.right,start+width);
    if(bottom<=top||right<=left)return false;
    const x=(left+right)/2;
    function reachable(y:number){
      const hit=doc.elementsFromPoint(x,y).find(n=>!tip.contains(n));
      return !!hit&&el.contains(hit);
    }
    if(reachable((top+bottom)/2))return true;
    // A fixed navigation bar can cover the centre but leave a strip
    // of the label readable and tappable at either end.
    return !dialog&&bottom-top>2&&(reachable(top+1)||reachable(bottom-1));
  }
  if(!exposed(button,r))return false;
  const available=Math.max(r.top-edge,edge+height-r.bottom)-6;
  if(available<=0)return false;
  const line=button.closest('.rec-year')!.getBoundingClientRect();
  const anchors=[...(dialog??doc).querySelectorAll<HTMLElement>('button:not(:disabled),summary,a[href],input,select')].flatMap(el=>{
    // A closed disclosure can still return boxes for its non-interactive links.
    if(el.localName!=='summary'&&el.closest('details:not([open])'))return [];
    if(el===button)return [r];
    const b=el.getBoundingClientRect();
    return exposed(el,b)?[b]:[];
  }).sort((a,b)=>a.top-b.top);
  type Position={left:number;top:number;size:number;cost:number};
  function choose(compact:boolean,side=false,padding=false){
    tip.classList.toggle('rec-score-compact',compact);
    tip.style.maxHeight='';
    const room=side?Math.max(r.left-start,start+width-r.right)-9:width-12;
    if(room<160)return;
    tip.style.maxWidth=room+'px';
    const w=tip.offsetWidth,h=tip.scrollHeight+2;
    const right=start+width-6-w;
    const centered=Math.max(start+6,Math.min(right,cx-w/2));
    const xs=side?[start+6,right]:[centered,start+6,right];
    let choice:Position|undefined;
    for(const left of new Set(xs)){
      if(side&&left<r.right&&left+w>r.left)continue;
      let floor=edge+6;
      function gap(end:number){
        const size=Math.min(end-floor,h);
        if(size<36)return;
        const top=Math.max(floor,Math.min(end-size,cy-size/2));
        // Avoid splitting the line currently being read.
        const overlap=top<line.bottom&&top+size>line.top;
        const cost=(h-size)*height*4+Math.abs(top+size/2-cy)+Math.abs(left-centered)+
          (overlap?height:0);
        if(!choice||choice.cost>cost)choice={left,top,size,cost};
      }
      for(const b of anchors){
        const inset=padding&&b!==r?Math.max(0,b.height/2-8):0;
        if(b.left>=left+w||b.right<=left)continue;
        gap(b.top+inset);
        floor=Math.max(floor,b.bottom-inset);
      }
      gap(edge+height-6);
    }
    return choice&&{...choice,full:choice.size>=h,room,compact};
  }
  let placement=choose(false);
  if(!placement||(!placement.full&&available>=tip.scrollHeight+2)){
    // A compact, scrollable side column may be the only free space in
    // a landscape dialog. Keep it even if a paragraph doesn't fit in full.
    for(const attempt of [()=>choose(true),()=>choose(true,true),()=>choose(true,false,true)]){
      const next=attempt();
      if(next&&(!placement||next.full||next.cost<placement.cost))placement=next;
      if(placement?.full)break;
    }
  }
  if(!placement)return false;
  tip.classList.toggle('rec-score-compact',placement.compact);
  tip.style.maxWidth=placement.room+'px';
  tip.style.maxHeight=placement.size+'px';
  tip.style.left=placement.left-start+(dialog?.scrollLeft??0)+'px';
  tip.style.top=placement.top-edge+(dialog?.scrollTop??0)+'px';
  return true;
}

const shortcut='左右键查看分数说明，上下键切换年份，Esc 返回';
export function majorHelpKeys(summary:HTMLElement,years:HTMLElement){
  summary.classList.add('rec-year-keys');
  summary.setAttribute('aria-description',shortcut);
  summary.setAttribute('aria-keyshortcuts','ArrowLeft ArrowRight');
  summary.addEventListener('keydown',e=>{
    if(e.altKey||e.metaKey||e.ctrlKey||e.shiftKey||e.isComposing||e.defaultPrevented)return;
    if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return;
    const buttons=years.querySelectorAll<HTMLButtonElement>('.rec-score-help');
    const first=buttons[e.key==='ArrowLeft'?0:1];
    if(first){e.preventDefault();first.focus()}
  });
}
function moveField(event:KeyboardEvent,button:HTMLElement){
  if(event.metaKey||event.altKey||event.ctrlKey||event.shiftKey||event.isComposing||event.defaultPrevented)return;
  const years=button.closest('.rec-years');
  if(!years)return;
  const buttons=[...years.querySelectorAll<HTMLElement>('.rec-score-help')];
  const index=buttons.indexOf(button),key=event.key;
  const next=key==='ArrowLeft'?index-index%2:key==='ArrowRight'?index-index%2+1:
    key==='ArrowUp'?index-2:key==='ArrowDown'?index+2:-1;
  if(next>=0&&buttons[next]){event.preventDefault();buttons[next].focus()}
}

// One live tooltip per mounted view. Old rows can be discarded while history is loading.
export function scoreHelp(host:HTMLElement,signal:AbortSignal){
  const doc=host.ownerDocument;
  const view=doc.defaultView!;
  let active:{button:HTMLElement;tip:HTMLElement;pinned:boolean;events:AbortController;place:()=>void}|undefined;
  function close(){
    if(!active)return;
    const {button,tip,events}=active;
    active=undefined;
    events.abort();
    button.setAttribute('aria-expanded','false');
    button.removeAttribute('aria-describedby');
    tip.remove();
  }
  signal.addEventListener('abort',close,{once:true});
  function open(button:HTMLElement,read:()=>Explanation,pin=false,keyboard=false){
    if(signal.aborted||!button.isConnected)return;
    if(active?.button===button){
      if(keyboard)active.place();
      else if(pin){
        if(active.pinned)close();
        else active.pinned=true;
      }
      return;
    }
    close();
    const tip=doc.createElement('div');
    tip.setAttribute('role','tooltip');
    tip.className='rec-score-tip';
    let id=1;
    while(doc.getElementById('score-help-'+id))id++;
    tip.id='score-help-'+id;
    const {title,body}=read(),heading=doc.createElement('strong');
    heading.textContent=title;
    tip.append(heading,body.replace(/(\d) (?=[名分年])/g,'$1\u00a0'));
    // An absolute child stays in the native dialog's scroll chain, even
    // for a diagonal trackpad gesture or a finger starting on the note.
    const dialog=button.closest('dialog');
    if(dialog)tip.style.position='absolute';
    else if(typeof tip.showPopover==='function')tip.popover='manual';
    (dialog??doc.body).append(tip);
    if(!dialog)tip.showPopover?.();
    const events=new AbortController();
    const options={signal:events.signal,capture:true};
    active={button,tip,pinned:pin,events,place};
    button.setAttribute('aria-expanded','true');
    button.setAttribute('aria-describedby',tip.id);
    const keys=button.getAttribute('aria-keyshortcuts');
    const restoreKeys=()=>{
      if(keys===null)button.removeAttribute('aria-keyshortcuts');
      else button.setAttribute('aria-keyshortcuts',keys);
    };
    events.signal.addEventListener('abort',restoreKeys,{once:true});
    function place(){
      tip.removeAttribute('data-paging');
      if(!placeNote(button,tip)){close();return}
      if(button.matches(':focus-visible')&&tip.scrollHeight>tip.clientHeight+1){
        tip.setAttribute('data-paging','');
        button.setAttribute('aria-keyshortcuts',((keys??'')+' PageUp PageDown Home End').trim());
      }else restoreKeys();
    }
    if(keyboard&&!button.contains(doc.elementFromPoint(
      button.getBoundingClientRect().left+button.offsetWidth/2,button.getBoundingClientRect().top+button.offsetHeight/2))){
      button.scrollIntoView({block:'center',behavior:'instant'});
    }
    place();
    if(!active)return;
    const observer=new MutationObserver(place);
    observer.observe(host,{childList:true,subtree:true});
    events.signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
    const inside=(target:EventTarget|null)=>target instanceof Node&&(button.contains(target)||tip.contains(target));
    // Make the text its own tap target. Otherwise Chrome may adjust a
    // finger on the last line onto the next year's button. Keep native
    // selection, copy and scrolling inside the note.
    tip.addEventListener('click',event=>event.stopPropagation(),{signal:events.signal});
    let reading=false;
    doc.addEventListener('pointerdown',event=>{
      reading=event.target instanceof Node&&tip.contains(event.target);
      if(!inside(event.target))close();
    },options);
    doc.addEventListener('focusin',event=>{
      // Clicking text in a modal transfers native focus to the dialog.
      if(reading&&event.target===dialog)return;
      if(!inside(event.target))close();
    },options);
    doc.addEventListener('keydown',event=>{
      reading=false;
      if(event.key==='Escape'){
        event.preventDefault();event.stopPropagation();
        const back=button.tabIndex<0&&button.matches(':focus-visible')?
          button.closest('.rec-major')?.querySelector<HTMLElement>('.rec-year-keys'):null;
        close();
        back?.focus();
        return;
      }
      if(event.target!==button||event.defaultPrevented||event.isComposing||
        event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
      // Keep focus on the field. Only take over paging while its note
      // actually overflows, including at its first and last lines.
      const limit=tip.scrollHeight-tip.clientHeight;
      if(limit<=1)return;
      const page=Math.max(12,tip.clientHeight-22);
      const top=event.key==='PageDown'?tip.scrollTop+page:event.key==='PageUp'?tip.scrollTop-page:
        event.key==='Home'?0:event.key==='End'?limit:null;
      if(top!==null){
        event.preventDefault();
        event.stopPropagation();
        tip.scrollTop=top;
      }
    },options);
    doc.addEventListener('scroll',event=>{
      if(event.target!==tip)place();
    },options);
    view.addEventListener('resize',place,options);
    view.addEventListener('blur',close,{signal:events.signal});
    // The note may sit beyond adjacent rows. Leave a route for the mouse
    // without covering the controls between the label and the note.
    // A stray mouse movement should only dismiss a hover preview. A
    // keyboard reader may be moving the pointer towards the focused note.
    const held=()=>active?.pinned||button.matches(':focus-visible');
    doc.addEventListener('pointermove',event=>{
      if(event.pointerType!=='mouse'||held()||event.buttons||inside(event.target))return;
      const a=button.getBoundingClientRect(),b=tip.getBoundingClientRect();
      const {clientX:x,clientY:y}=event;
      if(x<Math.min(a.left,b.left)||x>Math.max(a.right,b.right)||
         y<Math.min(a.top,b.top)||y>Math.max(a.bottom,b.bottom))close();
    },options);
    doc.addEventListener('pointerout',event=>{
      if(event.pointerType==='mouse'&&!event.relatedTarget&&!held())close();
    },options);
  }
  function bind(cell:HTMLElement,read:()=>Explanation,inline:boolean){
    const trigger=doc.createElement('button');
    trigger.className='rec-score-help';
    trigger.type='button';
    trigger.textContent=cell.firstChild!.textContent;
    trigger.setAttribute('aria-label',read().title+'说明');
    trigger.setAttribute('aria-expanded','false');
    if(inline){
      // The plan summary is the keyboard entry into the year grid.
      // Keep retry, sources, history and add in their original Tab order.
      trigger.tabIndex=-1;
      trigger.setAttribute('aria-description',shortcut);
      trigger.setAttribute('aria-keyshortcuts','ArrowLeft ArrowRight ArrowUp ArrowDown');
    }
    cell.firstChild!.replaceWith(trigger);
    trigger.addEventListener('pointerenter',event=>{
      if(event.pointerType==='mouse'&&!event.buttons&&!active?.pinned)open(trigger,read);
    });
    trigger.addEventListener('focus',()=>{
      if(trigger.matches(':focus-visible'))open(trigger,read,false,true);
    });
    trigger.addEventListener('keydown',event=>moveField(event,trigger));
    trigger.addEventListener('click',()=>open(trigger,read,true));
  }
  return (reference:Reference)=>(value:ScoreYear,level:Level,inline=false)=>{
    const row=scoreRow(doc,value,level,'rec-year');
    const cells=row.querySelectorAll<HTMLElement>(':scope > span');
    bind(cells[1]!,()=>explain(value,level,reference,false),inline);
    bind(cells[4]!,()=>explain(value,level,reference,true),inline);
    function direction(index:number,sign:number|null){
      if(!sign)return;
      cells[index]!.querySelector('b')!.dataset.direction=sign>0?'up':'down';
    }
    direction(3,value.gap===null?null:-value.gap);
    direction(5,value.delta);
    return row;
  };
}
