import {releaseOnScrollIntent} from './scroll-intent.ts';

// History can add several rows above a finger before the browser dispatches click.
// Preserve the physical control through that click. Never synthesize activation.
export function trackResultPress(list:HTMLElement,signal:AbortSignal,resume:()=>void){
  const doc=list.ownerDocument;
  let pressed:{id:number;target:HTMLElement;top:number}|undefined;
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
  function release(){
    if(!pressed)return;
    pressed=undefined;
    observer.disconnect();
    if(list.isConnected&&!signal.aborted)resume();
  }
  function finish(){
    origin=undefined;
    release();
  }
  releaseOnScrollIntent(doc,release,signal);
  doc.addEventListener('pointerdown',event=>{
    if(!event.isPrimary)return;
    origin=event.target instanceof Node&&list.contains(event.target)?control(event):undefined;
    if(!origin||event.button!==0||origin.matches(':disabled'))return;
    pressed={id:event.pointerId,target:origin,top:origin.getBoundingClientRect().top};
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
    if(event.detail&&origin!==undefined&&origin!==control(event)){
      event.preventDefault();
      event.stopImmediatePropagation();
      finish();
    }
  },{capture:true,signal});
  for(const type of ['click','auxclick','contextmenu'])doc.addEventListener(type,finish,{signal});
  doc.defaultView?.addEventListener('blur',finish,{signal});
  signal.addEventListener('abort',finish,{once:true});
  return ()=>!!pressed;
}
