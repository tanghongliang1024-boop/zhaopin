/** Small DOM helpers shared by V2 pages. User content is always text, never HTML. */
export function createGrowthDOM(doc:Document){
  function el<K extends keyof HTMLElementTagNameMap>(tag:K,text?:string,cls?:string):HTMLElementTagNameMap[K]{
    const node=doc.createElement(tag);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;return node;
  }
  function paragraph(text:string,cls='gr-muted'){return el('p',text,cls);}
  function button(text:string,action:()=>void,primary=false){
    const node=el('button',text,'gr-button'+(primary?' gr-primary':''));node.type='button';node.addEventListener('click',action);return node;
  }
  function link(text:string,href:string,external=false){
    const node=el('a',text);node.href=href;if(external){node.target='_blank';node.rel='noopener noreferrer';}return node;
  }
  function card(title:string){const node=el('section',undefined,'gr-card');node.append(el('h2',title));return node;}
  function field(label:string,value:string,change:(value:string)=>void,options:{max?:number;multiline?:boolean;type?:string;readonly?:boolean}={}){
    const wrap=el('label',undefined,'gr-field');wrap.append(el('span',label));
    const input=options.multiline?el('textarea'):el('input');
    if(input instanceof doc.defaultView!.HTMLInputElement)input.type=options.type||'text';else input.rows=4;
    input.value=value;input.setAttribute('aria-label',label);input.readOnly=options.readonly||false;
    if(options.max!==undefined){input.maxLength=options.max*2;input.title='最多 '+options.max+' 个字符，保存时按实际字符数校验。';}
    input.addEventListener('input',()=>change(input.value));wrap.append(input);return wrap;
  }
  function select<T extends string>(label:string,value:T,values:Readonly<Partial<Record<T,string>>>,change:(value:T)=>void){
    const wrap=el('label',undefined,'gr-field'),input=el('select');wrap.append(el('span',label));input.setAttribute('aria-label',label);
    for(const [key,text] of Object.entries(values)){const option=el('option',String(text));option.value=key;input.append(option);}
    input.value=value;input.addEventListener('change',()=>change(input.value as T));wrap.append(input);return wrap;
  }
  function check(label:string,checked:boolean,change:(checked:boolean)=>void){
    const wrap=el('label',undefined,'gr-check'),input=el('input');input.type='checkbox';input.checked=checked;input.setAttribute('aria-label',label);
    input.addEventListener('change',()=>change(input.checked));wrap.append(input,doc.createTextNode(label));return wrap;
  }
  function actions(...nodes:HTMLElement[]){const wrap=el('div',undefined,'gr-actions');wrap.append(...nodes);return wrap;}
  return {el,paragraph,button,link,card,field,select,check,actions};
}

export function safeGrowthUrl(value:string):string{
  try{const url=new URL(value);return ['http:','https:'].includes(url.protocol)&&!url.username&&!url.password?url.href:'';}catch{return '';}
}
