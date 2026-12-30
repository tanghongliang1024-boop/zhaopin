// Chrome on touch devices can release :active mid-Space while the summary
// still has focus. Leave native activation (including a cancelled click) alone.
export function planSourceKeys(doc:Document,signal:AbortSignal){
  const summaries=new WeakSet<HTMLElement>();
  const view=doc.defaultView;
  let touched:HTMLElement|undefined;
  let held:{key:HTMLElement;details:HTMLDetailsElement;opened:boolean;down:KeyboardEvent}|undefined;
  let pending:(()=>void)|undefined;
  const stop=()=>{held=undefined;pending=undefined};
  // A second key (including Tab) can arrive before paint. Commit the
  // completed gesture before this new command moves focus or activates.
  const flush=(e:Event)=>{if(e.isTrusted)pending?.()};
  const reset=()=>{stop();touched=undefined};
  const plain=(e:KeyboardEvent)=>e.isTrusted&&!e.defaultPrevented&&!e.isComposing&&
    !e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&e.key===' ';
  const capture={capture:true,signal};
  doc.addEventListener('pointerdown',e=>{
    flush(e);
    reset();
    const node=e.target;
    if(e.isTrusted&&e.isPrimary&&e.pointerType==='touch'&&node instanceof HTMLElement&&summaries.has(node)){
      touched=node;
    }
  },capture);
  doc.addEventListener('keydown',flush,capture);
  doc.addEventListener('keydown',e=>{
    if(e.repeat&&plain(e))return;
    stop();
    const key=touched,details=key?.parentElement;
    if(!key||e.target!==key||doc.activeElement!==key||!plain(e)||!(details instanceof HTMLDetailsElement))return;
    held={key,details,opened:details.open,down:e};
  },{signal});
  doc.addEventListener('keyup',e=>{
    const press=held;
    if(!press||!view||e.target!==press.key||!plain(e)||press.key.matches(':active')){
      stop();
      return;
    }
    // Wait for the browser's default action and any later preventDefault().
    const finish=()=>{
      if(pending!==finish||e.eventPhase!==Event.NONE)return;
      stop();
      const {key,details,opened,down}=press;
      if(signal.aborted||e.defaultPrevented||down.defaultPrevented||!key.isConnected||
        key!==doc.activeElement||!doc.hasFocus()||doc.hidden||key.parentElement!==details||
        opened!==details.open)return;
      key.click();
    };
    held=undefined;
    pending=finish;
    view.requestAnimationFrame(finish);
  },{signal});
  for(const type of ['click','focusout'])doc.addEventListener(type,stop,capture);
  for(const type of ['pointercancel','visibilitychange'])doc.addEventListener(type,reset,capture);
  for(const type of ['blur','hashchange','pagehide'])view?.addEventListener(type,reset,{signal});
  return (summary:HTMLElement)=>{
    summaries.add(summary);
    return summary;
  };
}
