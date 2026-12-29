import {releaseOnScrollIntent} from './scroll-intent.ts';
import type {HistoryQueries} from './history-queries.ts';

// Keep the original control while retrying. A native disabled button would lose keyboard focus.
export function historyControl<T>(
  source:HistoryQueries<T>,year:number,slot:HTMLElement,
  render:(data:T,active:boolean)=>HTMLElement|null,
  transfer:(from:HTMLButtonElement,to:HTMLElement)=>void
){
  const doc=slot.ownerDocument;
  let retry:HTMLButtonElement|undefined;
  source.watch(year,slot,{
    loading(){
      const label=year+' 年查询中…';
      if(!retry){slot.textContent=label;return}
      retry.setAttribute('aria-disabled','true');
      retry.textContent=label;
    },
    error(){
      if(!retry){
        retry=doc.createElement('button');
        retry.type='button';retry.className='history-retry';
        retry.onclick=()=>source.retry(year);
        slot.replaceChildren(retry);
      }
      retry.removeAttribute('aria-disabled');
      retry.textContent=year+' 年重试';
    },
    success(data){
      const active=!!retry&&doc.activeElement===retry;
      const target=render(data,active);
      if(active&&target&&retry){
        target.tabIndex=-1;
        transfer(retry,target);
      }
    }
  });
}

// Observe only the active retry or its replacement. A sibling result might arrive later and
// push that row below the visible part of the table or the history dialog.
export function historyFocus(surface:HTMLElement,page?:{target:Document;signal:AbortSignal}){
  const doc=surface.ownerDocument;
  let followed:HTMLElement|undefined;
  const observer=new MutationObserver(reveal);
  function stop(){observer.disconnect();followed=undefined}
  function reveal(){
    if(!followed||followed!==doc.activeElement||!surface.contains(followed)){stop();return}
    const r=followed.getBoundingClientRect();
    if([r.top+3,r.bottom-3].some(y=>!followed!.contains(doc.elementFromPoint(r.left+r.width/2,y)))){
      followed.scrollIntoView({block:'center',inline:'center',behavior:'instant'});
    }
  }
  function follow(target:HTMLElement){
    followed=target;
    observer.observe(surface,{childList:true,subtree:true});
    reveal();
  }
  function activate(){
    const current=doc.activeElement;
    if(current instanceof HTMLElement&&current.matches('.history-retry'))follow(current);
    else stop();
  }
  // The sheet scrolls with the entire page, including its navigation. Popup scrolling is local.
  releaseOnScrollIntent(page?.target??surface,stop,page?.signal);
  page?.signal.addEventListener('abort',stop,{once:true});
  surface.addEventListener('focusin',activate);
  surface.addEventListener('click',activate);
  return (from:HTMLButtonElement,to:HTMLElement)=>{
    const active=followed===from;
    to.focus({preventScroll:true});
    if(active)follow(to);
  };
}
