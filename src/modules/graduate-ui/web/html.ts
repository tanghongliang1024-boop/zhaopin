export function esc(value: unknown):string {
  return String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
}
export function option(value:string,label:string,selected=false):string {
  return `<option value="${esc(value)}" ${selected?'selected':''}>${esc(label)}</option>`;
}
export function external(url:string,label:string,accessibleName=label):string {
  try {const parsed = new URL(url); if (['https:','http:'].includes(parsed.protocol))
    return `<a href="${esc(parsed.href)}" aria-label="${esc(accessibleName)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`;
  } catch { /* a missing source is rendered without an actionable URL */ }
  return '原文暂不可用';
}
export const stages = ['待投递','已投递','笔试','面试','已获录用','已结束'];
export const kindNames = {graduate:'应届正式岗',internship:'实习',traineeship:'见习',experienced:'社招',unknown:'招聘类型待核实'};
export const statusNames = {open:'开放',closed:'已截止',withdrawn:'已撤岗',upcoming:'未开始',unknown:'报名状态待核实'};
export function selectValue(form:HTMLFormElement,name:string):string {
  const value = new FormData(form).get(name);
  return typeof value==='string'?value.trim():'';
}
export function textFor(value:unknown){return value==null||value===''?'未列明':String(value);}
