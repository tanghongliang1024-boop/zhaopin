type Version={remote:unknown;local:unknown};
type Pick='local'|'remote';
type ManualChoice={
  profile:boolean;
  read:()=>Version|null;
  resolve:(compared:Version,preferred:Pick)=>void;
};
type Lookup={grade:(year:string)=>string|undefined;school:(id:string)=>string|undefined;major:(id:string)=>string|undefined};
type Data=Record<string,unknown>;
const object=(v:unknown):v is Data=>!!v&&typeof v==='object'&&!Array.isArray(v);
const text=(v:unknown)=>typeof v==='string'||typeof v==='number'?String(v):'';
const list=(v:unknown)=>object(v)?Object.values(v).filter(object):[];
function info(v:Data,lookup:Lookup){
  const year=text(v.year);
  return [text(v.province),year&&(lookup.grade(year)||year+' 年高考'),text(v.examType)||'普通类',text(v.batch)||'本科批'].filter(Boolean).join(' · ');
}
function describe(value:unknown,profile:boolean,lookup:Lookup):string[]{
  if(!object(value))return ['该版没有保留记录'];
  if(profile){
    const scores=[['score','分数'],['rank','位次'],['culture','文化分'],['artScore','统考分'],['combined','综合分'],['artRank','综合分位次']] as const;
    return [
      info(value,lookup),
      [text(value.track),Array.isArray(value.subjects)?value.subjects.map(text).join(' / '):''].filter(Boolean).join(' · '),
      [value.scoreMode==='official'?'正式成绩':'估分演练',...scores.flatMap(([key,label])=>text(value[key])?[label+' '+text(value[key])]:[])].join(' · '),
      value.customize?'自定义填报':''
    ].filter(Boolean);
  }
  const plans=list(value.plans);
  if(!plans.length)return ['暂无志愿表'];
  return plans.flatMap(plan=>{
    const entries=list(plan.entries).sort((a,b)=>Number(a.order)-Number(b.order));
    const heading=(value.activeId===plan.id?'当前表 · ':'')+(text(plan.name)||'未命名')+'（'+entries.length+' 个专业）';
    return [heading,info(plan,lookup),...entries.map((e,i)=>{
      const sid=text(e.schoolId),mid=text(e.majorId);
      const label=(e.reserve?'备选':'志愿')+(text(e.sheetPosition)||'位置未指定');
      const name=text(e.planMajor)||lookup.major(mid)||mid||'专业待定';
      return [String(i+1)+'. '+label,lookup.school(sid)||sid,text(e.groupCode)&&text(e.groupCode)+' 组',name,
        text(e.adjustment),text(e.note)&&'笔记 '+text(e.note)].filter(Boolean).join(' · ');
    })];
  });
}

export function mountSyncConflicts(root:HTMLElement,choices:ManualChoice[],lookup:Lookup){
  const doc=root.ownerDocument;
  const view=doc.defaultView;
  const controls:HTMLElement[]=[];
  let box:HTMLDialogElement|undefined;
  function make<T extends keyof HTMLElementTagNameMap>(tag:T,label=''){
    const el=doc.createElement(tag);el.textContent=label;return el;
  }
  function button(label:string,run:()=>void){
    const b=make('button',label);b.type='button';b.onclick=run;return b;
  }
  const close=()=>{box?.close();box?.remove();box=undefined};
  function dispose(){
    close();
    controls.forEach(e=>e.remove());
    view?.removeEventListener('hashchange',dispose);
  }
  function compare(choice:ManualChoice,title:string){
    const snapshot=choice.read();
    if(!snapshot)return;
    close();
    const dialog=box=make('dialog');
    dialog.className='ad-compare';
    dialog.setAttribute('aria-label','核对'+title);
    dialog.oncancel=e=>{e.preventDefault();close()};
    const versions=make('div');versions.className='ad-versions';
    const actions=make('div');actions.className='ad-compare-actions';
    const explanation=make('p','当前显示已同步版。请选择要保留的完整版本。');
    const warning=make('p');warning.setAttribute('role','alert');
    const options=()=>{
      warning.textContent='';
      actions.replaceChildren(button('暂不处理',close),button('采用本机版',()=>pick('local')),button('保留已同步版',()=>pick('remote')));
    };
    const pick=(which:Pick)=>{
      const entire=choice.profile?'本账号的高考信息':'本账号的全部志愿表，包括未选中的表';
      const keep=which==='local'?'本机版':'已同步版';
      warning.textContent='确定保留'+keep+'？此选择适用于'+entire+'。确认后，另一版将被替换。';
      const back=button('返回核对',()=>{options();actions.querySelector('button')?.focus()});
      const confirm=button('确认选择',()=>{
        try{choice.resolve(snapshot,which);close()}
        catch(e){
          warning.textContent=e instanceof Error&&e.name==='QuotaExceededError'?'存储空间不足，未能保存选择。':'资料已更新或暂时无法保存，请重新核对。';
          actions.replaceChildren(button('关闭',close));
        }
      });
      actions.replaceChildren(back,confirm);back.focus();
    };
    for(const [key,label] of [['local','本机版'],['remote','已同步版']] as const){
      const section=make('section');
      section.append(make('h3',label));
      const value=snapshot[key];
      for(const line of describe(value,choice.profile,lookup))section.append(make('p',line));
      if(!choice.profile&&object(value)){
        const names=list(value.plans).flatMap(p=>list(p.entries)
          .filter(e=>text(e.planId)).map(e=>[text(p.name),lookup.school(text(e.schoolId))||text(e.schoolId),
            text(e.groupCode),text(e.planMajor),text(e.planId)].filter(Boolean).join(' · ')));
        if(names.length){
          const details=make('details');
          details.append(make('summary','查看招生计划标识'));
          for(const name of names)details.append(make('p',name));
          section.append(details);
        }
      }
      versions.append(section);
    }
    options();
    dialog.append(make('h2','核对'+title),explanation,versions,warning,actions);
    root.append(dialog);
    dialog.showModal();
  }
  const header=root.querySelector('#ad-profile-form header');
  const anchor=root.querySelector('.vs-nav,.ad-status,.ad-profile');
  for(const choice of choices){
    try{if(!choice.read())continue}catch{continue}
    if(choice.profile&&header){
      const fields=root.querySelectorAll<HTMLInputElement|HTMLSelectElement|HTMLButtonElement>(
        '#ad-profile-form :is(input,select,button[type=submit])');
      for(const field of fields)field.disabled=true;
    }
    const title=choice.profile?'高考信息':'志愿表';
    const bar=make('div');
    bar.className='ad-conflict';bar.dataset.adConflict=title;bar.setAttribute('role','status');
    bar.append(make('span',title+'有两个版本，核对后再保存。'),button('核对两版',()=>compare(choice,title)));
    if(header)header.after(bar);
    else if(anchor)anchor.before(bar);
    else root.prepend(bar);
    controls.push(bar);
  }
  if(controls.length)view?.addEventListener('hashchange',dispose,{once:true});
  return dispose;
}
