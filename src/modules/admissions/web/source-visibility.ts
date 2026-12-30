// A focused disclosure may still be visible when its first link is under a fixed bar.
// Keep the active summary and the first line together, without scrolling the page behind a dialog.
export function revealSource(summary:HTMLElement,panel?:HTMLElement){
  const doc=summary.ownerDocument;
  if(summary!==doc.activeElement||!summary.matches('details[open] > summary'))return;
  const link=summary.parentElement?.querySelector('a[href]');
  const line=link?.getClientRects()[0];
  if(!line||!link||link.contains(doc.elementFromPoint(line.left+line.width/2,line.top+line.height/2)))return;
  const frame=panel?.getBoundingClientRect()??{top:0,bottom:doc.documentElement.clientHeight};
  const start=summary.getBoundingClientRect().top;
  // A long description may not fit at once. Never trade away the focused control.
  if(line.bottom-start>=frame.bottom-frame.top)return;
  const delta=(start+line.bottom-frame.top-frame.bottom)/2;
  (panel??doc.scrollingElement)?.scrollBy({top:delta,behavior:'instant'});
}
