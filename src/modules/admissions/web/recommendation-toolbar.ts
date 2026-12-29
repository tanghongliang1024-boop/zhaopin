import {cleanSelection,type ChoiceKey,type Criteria,type Facets,type Mode} from '../domain/plan-filters.ts';
import {entryKey,queryOf,scopeOf,sortChoices,type Filters} from './recommendation-state.ts';

const panels={
  院校:['regions','cities','features','owners','levels','schoolCategories','supervisors'],
  专业:['disciplines','categories','majors'],
  就业:['jobs','industries','roles'],
  类型:['include','exclude','subjects','minFee','maxFee'],
  意向:['intentCities','intentMajors','avoidCoop']
} as const satisfies Record<string,readonly (keyof Criteria)[]>;
type Panel=keyof typeof panels;
const sections:Record<Panel,readonly string[]>={
  院校:['院校位置','院校类型'],专业:['学科门类','专业类','具体专业'],就业:['行业方向','职业库','职业关键词'],
  类型:[],意向:['意向城市','意向专业','其他偏好']
};
const labels:Record<string,string>={意向:'填报意向'};
const dimensions:Record<keyof Criteria,string>={
  regions:'省份',cities:'城市',features:'院校特色',owners:'办学性质',levels:'层次',schoolCategories:'院校类型',supervisors:'主管部门',
  disciplines:'学科门类',categories:'专业类',majors:'具体专业',jobs:'职业关键词',roles:'职业',industries:'行业',
  include:'招生类型',exclude:'排除',subjects:'必选科目',intentCities:'意向城市',intentMajors:'意向专业',
  minFee:'学费',maxFee:'学费',avoidCoop:'意向'
};
type Chip={key:keyof Criteria;label:string;value:string};
const unique=(list:readonly string[])=>Array.from(new Set(list.filter(Boolean))).sort((a,b)=>a.localeCompare(b,'zh-CN'));
const excludeLabel=(s:string)=>'不看'+(s==='中外合作办学'?'中外合作':s);
function feeLabel(c:Criteria){
  if(c.minFee&&c.maxFee)return c.minFee+'–'+c.maxFee+' 元/年';
  if(c.minFee)return '≥ '+c.minFee+' 元/年';
  if(c.maxFee)return '≤ '+c.maxFee+' 元/年';
  return '';
}
function cities(values:readonly string[]){
  const names=new Set<string>(),repeated=new Set<string>();
  for(const city of values){
    const name=city.split('|')[1]!;
    if(names.has(name))repeated.add(name);
    names.add(name);
  }
  return (key:string)=>{
    const [province,name]=key.split('|');
    return repeated.has(name!)||province===name?province+' · '+name:name!;
  };
}
function menu(rows:readonly Facets[]){
  const list=(key:'region'|'city'|'owner'|'supervisor'|'level'|'schoolCategory'|'discipline'|'category'|'major')=>unique(rows.map(i=>i[key]));
  const cities=list('city'),majors=list('major'),tags=unique(rows.flatMap(i=>i.tags));
  const roles=rows.flatMap(i=>i.careers??[]);
  return {
    regions:list('region'),cities,intentCities:cities,features:unique(rows.flatMap(i=>i.features)),
    owners:list('owner'),supervisors:list('supervisor'),levels:list('level'),schoolCategories:list('schoolCategory'),
    disciplines:list('discipline'),categories:list('category'),majors,intentMajors:majors,
    jobs:unique(rows.flatMap(i=>i.jobs)),industries:unique(roles.map(i=>i.industry)),roles:unique(roles.map(i=>i.role)),
    include:tags.filter(s=>!['色盲','色弱','语种要求'].includes(s)),exclude:tags.filter(s=>s!=='普通类'),
    subjects:unique(rows.flatMap(i=>i.subjects))
  };
}

export function recommendationToolbar(root:HTMLElement,filters:Filters,rows:readonly Facets[],changed:(reset?:boolean)=>void,
  count:HTMLElement,signal:AbortSignal){
  const doc=root.ownerDocument,options=menu(rows),cityName=cities(options.cities);
  const el=<K extends keyof HTMLElementTagNameMap>(tag:K,cls='',text='')=>{
    const n=doc.createElement(tag);n.className=cls;n.textContent=text;return n;
  };
  function button(text:string,cls:string,run:()=>void){
    const b=el('button',cls,text);b.type='button';b.onclick=run;return b;
  }
  function select(label:string,values:string[],onChange:(value:string)=>void){
    const field=el('select');field.setAttribute('aria-label',label);
    for(const text of values){const option=el('option','',text);option.value=text;field.add(option)}
    field.onchange=()=>onChange(field.value);
    return field;
  }
  const mode=select('推荐模式',['院校','专业'],value=>{
    if(value===filters.mode)return;
    // Switching result layouts must not broaden an existing search.
    filters.scope=queryOf(filters).trim()?scopeOf(filters):value as Mode;
    filters.mode=value as Mode;changed();
  });
  for(const opt of Array.from(mode.options))opt.text=opt.value+'优先';
  const label=el('label','rf-mode','模式');label.append(mode);
  const sort=select('排序',['',...sortChoices],value=>{filters.sort=value;changed()});
  sort.className='rf-sort';sort.options[0]!.text='排序';
  const scope=select('搜索范围',['院校','专业'],value=>{
    filters.scope=value as Mode;changed();input.focus();
  });
  const input=el('input');input.type='search';input.dataset.recSearch='';input.maxLength=500;
  function search(){
    const key=entryKey(scopeOf(filters));
    if(input.value!==filters[key]){filters[key]=input.value;changed()}
  }
  function submitSearch(){
    search();
    count.focus({preventScroll:true});
    // Leave room below the result for its first row, including in a WebView with a fixed bottom bar.
    count.scrollIntoView({block:'start',behavior:'instant'});
  }
  input.oninput=e=>{if(!(e as InputEvent).isComposing)search()};
  input.addEventListener('compositionend',search,{signal});
  input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();submitSearch()}};
  const form=el('div','rf-search');
  count.tabIndex=-1;
  form.append(scope,input,button('搜索','rf-primary',submitSearch));
  const main=el('div','rf-main'),active=el('div','rf-active');
  const reset=button('重置','rf-clear',()=>{
    filters.criteria={};filters.compare=false;filters.scope=filters.mode||'院校';
    filters.schoolQuery='';filters.majorQuery='';filters.sort='';changed(true);
  });
  const entries=new Map<Panel,HTMLButtonElement>();
  function caption(key:ChoiceKey,value:string){
    if(key==='cities'||key==='intentCities')return cityName(value);
    if(key==='exclude')return excludeLabel(value);
    return value;
  }
  function chips(name:Panel,c:Criteria){
    const list:Chip[]=[];
    for(const key of panels[name]){
      if(key==='minFee'||key==='maxFee')continue;
      if(key==='avoidCoop'){
        if(c.avoidCoop)list.push({key,label:'意向不含中外合作',value:'yes'});
        continue;
      }
      for(const value of c[key]||[]){
        const prefix=key==='intentCities'?'意向城市 ':key==='intentMajors'?'意向专业 ':'';
        list.push({key,label:prefix+caption(key,value),value});
      }
    }
    if(name==='类型'&&feeLabel(c))list.push({key:'minFee',label:feeLabel(c),value:''});
    return list;
  }
  function update(){
    const m=filters.mode||'院校',s=scopeOf(filters);
    mode.value=m;scope.value=s;
    if(input.value!==queryOf(filters))input.value=queryOf(filters);
    input.placeholder='名称或代码';input.setAttribute('aria-label','输入'+s+'名称筛选');
    sort.value=filters.sort||'';
    for(const opt of Array.from(sort.options)){
      const v=opt.value;
      if(!v)continue;
      if(v.startsWith('招生人数'))opt.text=(m==='专业'?'专业':'整组')+v;
      else opt.text=v==='位次最接近'?(m==='专业'?'专业':'组线')+v:m==='专业'?v.replace('组线','专业分'):v;
    }
    sort.title=sort.selectedOptions[0]?.text||'排序';
    sort.classList.toggle('rf-on',!!sort.value);
    active.replaceChildren();
    const c=filters.criteria||{};
    const selected=new Map<Panel,Chip[]>(),counts=new Map<string,number>();
    for(const key of entries.keys()){
      const list=chips(key,c);selected.set(key,list);
      for(const item of list)counts.set(item.label,(counts.get(item.label)||0)+1);
    }
    for(const [key,b] of entries){
      const selections=selected.get(key)!,n=selections.length;
      b.classList.toggle('rf-on',!!n);
      const text=n>1?'已选 '+n:selections[0]?.label||'不限';
      b.title=selections.map(v=>v.label).join('、')||'不限';
      b.replaceChildren(el('b','',key),el('span','',key==='意向'?(n?String(n):''):text));
      for(const item of selections){
        const label=counts.get(item.label)!>1?dimensions[item.key]+' '+item.label:item.label;
        const chip=button(label,'rf-remove',()=>{
          const next=cleanSelection(filters.criteria),k=item.key;
          if(k==='minFee'||k==='maxFee'){delete next.minFee;delete next.maxFee}
          else if(k==='avoidCoop')delete next.avoidCoop;
          else next[k]=next[k]?.filter(v=>v!==item.value)??[];
          filters.criteria=cleanSelection(next);
          changed();
          b.focus({preventScroll:true});
        });
        chip.title='移除 '+label;chip.setAttribute('aria-label',chip.title);active.append(chip);
      }
    }
  }
  main.append(label);
  for(const key of Object.keys(panels) as Panel[]){
    if(key==='意向')main.append(sort);
    const b=button(key,'rf-toggle',()=>open(key,b));
    b.setAttribute('aria-label',key);b.setAttribute('aria-haspopup','dialog');b.setAttribute('aria-expanded','false');
    entries.set(key,b);main.append(b);
  }
  main.append(form,reset);root.append(main,active);

  function open(name:Panel,trigger:HTMLButtonElement){
    const draft=cleanSelection(filters.criteria),names=sections[name];
    const dialog=el('dialog','rf-panel'),title=labels[name]||name+'筛选';
    dialog.setAttribute('aria-label',title);trigger.setAttribute('aria-expanded','true');
    const header=el('header'),tabs=el('div','rf-sections'),body=el('div','rf-options'),foot=el('footer');
    const total=el('span','rf-n'),error=el('span','rf-error'),finder=el('input','rf-find');
    error.setAttribute('role','alert');total.setAttribute('aria-live','polite');
    const searchable=name!=='类型';
    let section=0;
    function recount(){
      total.textContent='已选 '+chips(name,draft).length;
      error.textContent='';
    }
    function close(){
      trigger.setAttribute('aria-expanded','false');dialog.close();dialog.remove();
      if(trigger.isConnected)trigger.focus({preventScroll:true});
    }
    function confirm(){
      if(name==='类型'){
        const {minFee,maxFee}=draft;
        if([minFee,maxFee].some(v=>v&&!/^\d{1,7}$/.test(v))){
          error.textContent='请填写 0 到 9999999 的整数金额';return;
        }
        if(minFee&&maxFee&&Number(minFee)>Number(maxFee)){
          error.textContent='最低学费不能高于最高学费';return;
        }
      }
      filters.criteria=cleanSelection(draft);close();changed();
    }
    function clear(){
      for(const k of panels[name])delete draft[k];
      finder.value='';render();
    }
    const cross=button('×','rf-x',close);cross.setAttribute('aria-label','关闭');
    header.append(el('strong','',title),cross);
    foot.append(total,button('清空已选','rf-link',clear),button('取消','rf-cancel',close),button('确定','rf-primary',confirm));
    finder.type='search';finder.placeholder='搜索'+name;finder.setAttribute('aria-label',finder.placeholder);
    finder.oninput=()=>render();
    function go(index:number){
      if(section===index)return;
      section=index;finder.value='';render();
    }
    tabs.setAttribute('role','tablist');
    names.forEach((label,index)=>{
      const tab=button(label,'',()=>go(index));tab.setAttribute('role','tab');
      tab.onkeydown=e=>{
        const next=e.key==='ArrowLeft'?(index+names.length-1)%names.length:e.key==='ArrowRight'?(index+1)%names.length:-1;
        if(next>=0){e.preventDefault();go(next);(tabs.children[next] as HTMLElement).focus()}
      };
      tabs.append(tab);
    });
    function checkbox(text:string,selected:boolean,toggle:(checked:boolean)=>void){
      const label=el('label','rf-option'),check=el('input');
      check.type='checkbox';check.checked=selected;check.setAttribute('aria-label',text);
      check.onchange=()=>{toggle(check.checked);recount()};
      label.append(check,el('span','',text));
      return label;
    }
    function choice(key:ChoiceKey,value:string){
      return checkbox(caption(key,value),!!draft[key]?.includes(value),on=>{
        const set=new Set(draft[key]);if(on)set.add(value);else set.delete(value);draft[key]=[...set];
      });
    }
    function match(text:string){
      return text.normalize('NFKC').toLowerCase().includes(finder.value.normalize('NFKC').trim().toLowerCase());
    }
    function block(title:string){
      const box=el('div','rf-block');box.append(el('h4','',title));body.append(box);
      return box;
    }
    function group(title:string,key:ChoiceKey){
      const values=options[key].filter(v=>match(caption(key,v)));
      if(!values.length)return;
      const box=block(title);
      for(const v of values)box.append(choice(key,v));
    }
    function places(intent:boolean){
      for(const region of options.regions){
        const values=options.cities.filter(v=>v.startsWith(region+'|')&&(match(region)||match(cityName(v))));
        if(!values.length&&(intent||!match(region)))continue;
        const row=el('div','rf-place');
        row.append(intent?el('b','',region):choice('regions',region));
        const grid=el('div','rf-grid');row.append(grid);
        for(const v of values)grid.append(choice(intent?'intentCities':'cities',v));
        body.append(row);
      }
    }
    function prices(){
      const group=block('学费（元/年）');
      const from=el('input'),to=el('input'),custom=el('div','rf-custom');
      const presets=[['不限','',''],['≤ 5000','','5000'],['≤ 1万','','10000'],['≤ 2万','','20000'],['≤ 3万','','30000'],['> 3万','30001','']] as const;
      function mark(){
        presets.forEach(([,a,b],i)=>group.children[i+1]?.setAttribute('aria-pressed',String(from.value===a&&to.value===b)));
        recount();
      }
      for(const [label,a,b] of presets){
        const preset=button(label,'rf-price',()=>{
          draft.minFee=from.value=a;draft.maxFee=to.value=b;mark();
        });
        group.append(preset);
      }
      for(const [field,key,label] of [[from,'minFee','最低学费'],[to,'maxFee','最高学费']] as const){
        field.inputMode='numeric';field.maxLength=12;field.placeholder=label;field.value=draft[key]||'';
        field.setAttribute('aria-label',label);field.oninput=()=>{draft[key]=field.value.trim();mark()};
      }
      custom.append(from,el('span','','至'),to,el('span','','元/年'));
      group.append(custom);mark();
    }
    function render(){
      for(const [i,tab] of Array.from(tabs.children).entries()){
        tab.setAttribute('aria-selected',String(i===section));
        (tab as HTMLElement).tabIndex=i===section?0:-1;
      }
      const label=names[section]||name;
      finder.placeholder='搜索'+label;finder.setAttribute('aria-label',finder.placeholder);
      finder.hidden=!searchable||label==='其他偏好';body.replaceChildren();body.scrollTop=0;
      let tip='';
      if(name==='院校'){
        if(!section){places(false);tip='选择省份可查看全省院校。选多个省市时，符合任意一处即可。'}
        else{
          group('院校特色','features');group('办学性质','owners');group('办学层次','levels');
          group('院校类型','schoolCategories');group('主管部门','supervisors');
          tip='按院校目录和已核实名单筛选。未标注的属性不参与对应筛选。';
        }
      }else if(name==='专业'){
        group('普通本科 · '+label,section===0?'disciplines':section===1?'categories':'majors');
        tip='门类与专业类依据本科目录。具体专业保留招生计划中的方向和校区。';
      }else if(name==='就业'){
        group(label,section===0?'industries':section===1?'roles':'jobs');
        tip='行业与职业来自高就职业库的关联专业，关键词来自专业目录。仅供方向探索。';
      }else if(name==='类型'){
        group('招生类型','include');group('特殊类型排除','exclude');group('再选科目必选要求','subjects');prices();
        tip='排除项只匹配已写明的限制，请另核招生章程。筛选学费时不计入收费待核的专业。';
      }else if(!section)places(true);
      else if(section===1)group(label,'intentMajors');
      else block('招生偏好').append(checkbox('不含中外合作',!!draft.avoidCoop,on=>{draft.avoidCoop=on}));
      if(!body.children.length)body.append(el('p','rf-empty',finder.value?'未找到匹配项':'当前计划暂无可核对的选项'));
      if(tip)body.append(el('p','rf-tip',tip));
      recount();
    }
    dialog.append(header);if(names.length)dialog.append(tabs);
    if(searchable)dialog.append(finder);
    dialog.append(body,error,foot);
    if(names.length)body.setAttribute('role','tabpanel');
    dialog.oncancel=e=>{e.preventDefault();close()};
    dialog.onclick=e=>{
      if(e.target!==dialog)return;
      const r=dialog.getBoundingClientRect();
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();
    };
    dialog.onkeydown=e=>{
      if(e.key==='Enter'&&!e.isComposing&&e.target instanceof HTMLInputElement&&e.target!==finder){
        e.preventDefault();confirm();
      }
    };
    render();root.append(dialog);dialog.showModal();
    if(signal.aborted){close();return}
    const view=doc.defaultView!;
    if(view.innerWidth>=800&&view.innerHeight>=640){
      const bounds=trigger.getBoundingClientRect();
      const left=Math.max(16,Math.min(bounds.left,view.innerWidth-dialog.offsetWidth-16));
      const top=Math.max(16,Math.min(bounds.bottom+6,view.innerHeight-dialog.offsetHeight-16));
      dialog.style.setProperty('--rf-left',left+'px');dialog.style.setProperty('--rf-top',top+'px');
    }
    (tabs.querySelector('button')||cross).focus({preventScroll:true});
  }
  return update;
}
