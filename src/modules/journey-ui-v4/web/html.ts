export const esc=(value:unknown):string=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]!));
export function link(url:string|undefined,label:string){
  if(!url)return '';
  try{const parsed=new URL(url);if(!['https:','http:'].includes(parsed.protocol)||parsed.username||parsed.password)return '';}catch{return '';}
  return '<a target="_blank" rel="noopener noreferrer" href="'+esc(url)+'">'+esc(label)+'</a>';
}
export function options(choices:readonly (readonly [string,string])[],selected=''){
  return choices.map(([v,label])=>'<option value="'+esc(v)+'"'+(v===selected?' selected':'')+'>'+esc(label)+'</option>').join('');
}
export function select(name:string,label:string,choices:readonly (readonly [string,string])[],selected='',required=false){
  return '<label class="field">'+esc(label)+'<select aria-label="'+esc(label)+'" name="'+esc(name)+'"'+(required?' required':'')+'>'+options(choices,selected)+'</select></label>';
}
export function field(name:string,label:string,value:unknown='',type='text',required=false){
  return '<label class="field">'+esc(label)+'<input aria-label="'+esc(label)+'" name="'+esc(name)+'" type="'+esc(type)+'" value="'+esc(value)+'"'+(required?' required':'')+'></label>';
}
export function check(name:string,label:string,value='yes',checked=false){
  return '<label class="check"><input type="checkbox" name="'+esc(name)+'" value="'+esc(value)+'"'+(checked?' checked':'')+'>'+esc(label)+'</label>';
}
export function btn(label:string,action:string,value='',primary=false){
  return '<button type="button" data-act="'+esc(action)+'" data-value="'+esc(value)+'"'+(primary?' class="primary"':'')+'>'+esc(label)+'</button>';
}
export function save(label:string){return '<div class="actions"><button class="primary" type="submit">'+esc(label)+'</button></div>';}
export const facts=(pairs:readonly (readonly [string,unknown])[])=>'<dl class="facts">'+pairs.map(([l,v])=>'<dt>'+esc(l)+'</dt><dd>'+esc(v??'待核实')+'</dd>').join('')+'</dl>';
export const panel=(title:string,body:string)=>'<section class="sheet" aria-label="'+esc(title)+'"><h2>'+esc(title)+'</h2>'+body+'</section>';
export const item=(title:string,body:string)=>'<article class="item"><h3>'+esc(title)+'</h3>'+body+'</article>';
export const grid=(body:string)=>'<div class="grid">'+body+'</div>';
export const note=(s:string)=>'<p class="note">'+esc(s)+'</p>';
export const str=(data:FormData,k:string)=>String(data.get(k)??'').trim();
export const strings=(data:FormData,k:string)=>data.getAll(k).map(String);
