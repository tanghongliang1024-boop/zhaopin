// Browser scrolling can leave focus in place. A later focus or activation can start following again.
export function releaseOnScrollIntent(surface:Document|HTMLElement,release:()=>void,signal?:AbortSignal){
  const options={capture:true,passive:true,...(signal?{signal}:{})};
  for(const event of ['pointerdown','wheel','touchmove'])surface.addEventListener(event,release,options);
  surface.addEventListener('keydown',event=>{
    if(!(event instanceof KeyboardEvent))return;
    // Space on a native action (including key repeat) activates it on keyup.
    // Keep following it until an actual scroll gesture or a change of focus.
    if(event.key===' '&&event.target instanceof Element&&event.target.matches('button:enabled,summary'))return;
    if(['PageUp','PageDown','Home','End','ArrowUp','ArrowDown',' '].includes(event.key))release();
  },options);
}
