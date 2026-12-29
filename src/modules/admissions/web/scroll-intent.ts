// Browser scrolling can leave focus in place. A later focus or activation can start following again.
export function releaseOnScrollIntent(surface:Document|HTMLElement,release:()=>void,signal?:AbortSignal){
  const options={capture:true,passive:true,...(signal?{signal}:{})};
  for(const event of ['pointerdown','wheel','touchmove'])surface.addEventListener(event,release,options);
  surface.addEventListener('keydown',event=>{
    if(event instanceof KeyboardEvent&&['PageUp','PageDown','Home','End','ArrowUp','ArrowDown',' '].includes(event.key))release();
  },options);
}
