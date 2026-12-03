// Keep user-typed values during a same-owner redraw. Never persist drafts outside this mount.
export function formMemory(){
  const remembered=new Map<string,Map<string,string>>();
  const safe=new Set(['ad-search','admission-confirm','study-profile','study-task','study-evidence','offer','external-apply','correct','event-edit','calibration']);
  function key(form:HTMLFormElement){
    const route=form.dataset.form??'';
    if(!safe.has(route))return '';
    const identity=form.querySelector<HTMLInputElement>('input[type=hidden][name=id]')?.value??'';
    return route+'|'+identity;
  }
  function capture(e:Event){
    const field=e.target as HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement;
    if(!field.form||!field.name||['hidden','checkbox','radio','password'].includes(field.type))return;
    const id=key(field.form);if(!id)return;
    const values=remembered.get(id)??new Map<string,string>();values.set(field.name,field.value);remembered.set(id,values);
  }
  function restore(root:HTMLElement){
    for(const form of root.querySelectorAll<HTMLFormElement>('form[data-form]')){
      const values=remembered.get(key(form));if(!values)continue;
      for(const [name,val] of values){
        const el=form.elements.namedItem(name) as HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement|null;
        if(!el||!('value' in el))continue;
        if(el.tagName==='SELECT'&&![...(el as HTMLSelectElement).options].some(o=>o.value===val))continue;
        el.value=val;
      }
    }
  }
  function clear(kind?:string){if(!kind){remembered.clear();return;}for(const id of remembered.keys())if(id.startsWith(kind+'|'))remembered.delete(id);}
  return {capture,restore,clear};
}
