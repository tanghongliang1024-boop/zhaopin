import {releaseOnScrollIntent} from './scroll-intent.ts';

// History can add several rows above a finger before the browser dispatches click.
// Preserve the physical control through that click. Never synthesize activation.
export function trackResultPress(list:HTMLElement,signal:AbortSignal,resume:(opening?:HTMLDetailsElement)=>void){
  const doc=list.ownerDocument;
  let pressed:{id:number;target:HTMLElement;top:number;delivered:boolean}|undefined;
  let origin:HTMLElement|null|undefined;
  function control(event:Event){
    const target=event.target instanceof Element?event.target.closest<HTMLElement>('button,summary,a'):null;
    return target&&list.contains(target)?target:null;
  }
  function align(){
    if(!pressed||!list.isConnected||!list.contains(pressed.target))return;
    const delta=pressed.target.getBoundingClientRect().top-pressed.top;
    if(Math.abs(delta)>.5)doc.scrollingElement?.scrollBy({top:delta,behavior:'instant'});
  }
  const observer=new MutationObserver(align);
  function release(opening?:HTMLDetailsElement){
    if(!pressed)return;
    pressed=undefined;
    observer.disconnect();
    if(list.isConnected&&!signal.aborted)resume(opening);
  }
  function finish(event?:Event){
    // Native summary activation happens after document.click. A press can
    // therefore be complete even though the details element is still closed.
    const target=pressed?.target;
    const details=event?.type==='click'&&!event.defaultPrevented&&target?.matches('summary')&&
      target===control(event)?target.parentElement:null;
    origin=undefined;
    release(details instanceof HTMLDetailsElement&&!details.open?details:undefined);
  }
  releaseOnScrollIntent(doc,()=>release(),signal);
  doc.addEventListener('pointerdown',event=>{
    if(!event.isPrimary)return;
    origin=event.target instanceof Node&&list.contains(event.target)?control(event):undefined;
    if(!origin||event.button!==0||origin.matches(':disabled'))return;
    pressed={id:event.pointerId,target:origin,top:origin.getBoundingClientRect().top,delivered:false};
    observer.observe(list.parentElement??list,{childList:true,subtree:true});
  },{capture:true,signal});
  doc.addEventListener('pointercancel',event=>{
    if(pressed?.id===event.pointerId)finish();
  },{capture:true,signal});
  doc.addEventListener('pointerup',event=>{
    if(pressed?.id!==event.pointerId)return;
    // The browser may hit-test again after pointerup, especially for touch.
    if(!pressed.target.contains(doc.elementFromPoint(event.clientX,event.clientY)))release();
  },{capture:true,signal});
  doc.addEventListener('click',event=>{
    // Hit-testing is complete. Do not undo the button's own navigation if
    // its handler reuses the same pagination element at the end of a new page.
    observer.disconnect();
    // Resolving cached years can run between two click listeners. Follow
    // the new heading then, but keep any deferred ordering until bubbling.
    if(pressed)pressed.delivered=true;
    if(event.detail&&origin!==undefined&&origin!==control(event)){
      event.preventDefault();
      event.stopImmediatePropagation();
      finish();
    }
  },{capture:true,signal});
  for(const type of ['click','auxclick','contextmenu'])doc.addEventListener(type,finish,{signal});
  doc.defaultView?.addEventListener('blur',finish,{signal});
  signal.addEventListener('abort',finish,{once:true});
  return ()=>!!pressed&&!pressed.delivered;
}
