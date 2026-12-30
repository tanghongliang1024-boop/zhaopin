// Static detail panels and saved rows do not have the result list's focus tracking.
export function followPlanSource(proof:HTMLElement,panel?:HTMLElement){
  const summary=proof.querySelector('summary');
  if(summary)proof.addEventListener('toggle',()=>revealSource(summary,panel));
  return proof;
}

// Measure the bars over this column. Dialog scroll panels already exclude their controls.
function pageFrame(summary:HTMLElement){
  const doc=summary.ownerDocument,height=doc.documentElement.clientHeight;
  const box=summary.getBoundingClientRect(),x=box.left+box.width/2;
  function barAt(y:number){
    for(let el=doc.elementFromPoint(x,y);el&&!el.contains(summary);el=el.parentElement){
      const position=doc.defaultView?.getComputedStyle(el).position;
      if(position==='fixed'||position==='sticky')return el.getBoundingClientRect();
    }
  }
  return {top:barAt(0)?.bottom??0,bottom:barAt(height-1)?.top??height};
}

// A focused disclosure may still be visible when its first link is under a fixed bar.
// Keep the active summary and the first line together, without scrolling the page behind a dialog.
export function revealSource(summary:HTMLElement,panel?:HTMLElement){
  const doc=summary.ownerDocument;
  if(summary!==doc.activeElement||!summary.matches('details[open] > summary'))return;
  const link=summary.parentElement?.querySelector('a[href]');
  const line=link?.getClientRects()[0];
  const original=summary.parentElement?.querySelector<HTMLElement>('.rec-subject-original');
  const raw=original?.getBoundingClientRect();
  const hidden=raw&&original&&!original.contains(doc.elementFromPoint(raw.left+raw.width/2,raw.bottom-2));
  if(!hidden&&(!line||!link||link.contains(doc.elementFromPoint(line.left+line.width/2,line.top+line.height/2))))return;
  const frame=panel?.getBoundingClientRect()??pageFrame(summary);
  const start=summary.getBoundingClientRect().top,space=frame.bottom-frame.top;
  // With long school notes the first link can be many lines below the two requirements.
  const end=line&&line.bottom-start+2<space?line.bottom:raw?.bottom;
  if(!end||end-start>=space)return;
  const delta=(start+end-frame.top-frame.bottom)/2;
  (panel??doc.scrollingElement)?.scrollBy({top:delta,behavior:'instant'});
}
