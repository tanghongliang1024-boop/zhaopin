import {recommend, duplicate, type Candidate, type Fact} from '../domain/simulation';
export * from '../domain/simulation';

type Entry={schoolId:string;majorId:string;groupCode:string;note:string};
type Directory={id:string;name:string;levelLabel?:string};
type Packet={records:Fact[];sources:{id:string;title:string;url:string}[];version:string};
type Options={
  filters:{mode?:string;band?:string;limit?:number;query?:string};
  profile:Candidate;
  load:()=>Promise<Packet>;
  schools:Directory[];majors:Directory[];
  entries:Entry[];
  canAdd:boolean;
  add:(entry:Entry)=>void;
};
function uniqueIndex(items:Directory[]){
  const map=new Map<string,string>();
  for(const item of items)map.set(item.name,map.has(item.name)?'':item.id);
  return map;
}
export function mountRecommendations(host:HTMLElement,o:Options){
  const controller=new AbortController();
  const {signal}=controller;
  const doc=host.ownerDocument;
  function node(tag:string,label='',cls=''){
    const el=doc.createElement(tag);
    el.textContent=label;
    el.className=cls;
    return el;
  }
  function button(text:string,click:()=>void){
    const el=doc.createElement('button');
    el.type='button';el.textContent=text;
    el.addEventListener('click',click);
    return el;
  }
  function show(packet:Packet){
    if(signal.aborted)return;
    const result=recommend(o.profile,packet.records);
    const {items,category,range,score,conflict}=result;
    const schools=uniqueIndex(o.schools);
    const majors=uniqueIndex(o.majors.filter(m=>m.levelLabel==='普通本科'));
    const sources=new Map(packet.sources.map(s=>[s.id,s]));
    function evidence(f:Fact){
      const source=sources.get(f.sourceId||'');
      const block=node('p',f.sourceLocator||'原表位置待核');
      if(source && /^https?:\/\//.test(source.url)){
        const link=doc.createElement('a');
        link.href=source.url;link.target='_blank';link.rel='noopener noreferrer';
        link.textContent=source.title+' · ';
        block.prepend(link);
      }
      return block;
    }
    const heading=node('h2','模拟推荐 · '+o.profile.province+' '+o.profile.year+' '+category);
    const info=node('div','','rec-score');
    info.append(node('strong',score!==null?score+' 分':'分数待核'),
      node('span',range?'同分位次 '+range.join('–'):'暂无精确同分位次'));
    if(conflict)info.append(node('span','填写位次无法与同年分数表核对，暂停分档'));
    host.replaceChildren(heading,info);
    if(result.row)host.append(evidence(result.row));
    if(!items.length){
      host.append(node('p','暂无该年度可核对的普通本科专业计划。未收录不代表不招生，未使用其他年份替代。'));
      return;
    }
    const details=node('details');
    details.append(node('summary','如何分档 · 同年专业组投档分差演练'),
      node('p','模拟分数减同年同科类本科专业组投档线。低于 −20 分为高风险，−20 至不足 0 分为冲，0 至不足 10 分为稳，10 分及以上为保。仅为练习阈值，不代表专业录取线、资格或录取概率。'),
      node('p','仅展示已收录且能核对选科的普通类本科计划。缺少唯一对应组线或可用分数时标为待核。数据版本 '+packet.version));
    host.append(details);
    type Item=typeof items[number];
    function asEntry(item:Item):Entry{
      const {plan}=item;
      return {schoolId:schools.get(plan.schoolName!)||'',majorId:majors.get(plan.majorName!)||'',
        groupCode:plan.groupCode||'',note:[plan.year,plan.category,plan.batch,plan.admissionType,plan.subjectRequirements,plan.sourceLocator].join(' · ').slice(0,600)};
    }
    if(o.canAdd){
      let high=0,unknown=0;
      for(const entry of o.entries){
        const found=items.filter(item=>duplicate([entry],asEntry(item)));
        const match=found.length===1 ? found[0] : undefined;
        if(!match||match.band==='待核')unknown++;
        else if(match.band==='高风险')high++;
      }
      host.append(node('p','当前表 · 高风险 '+high+' 项 · 无法唯一分档 '+unknown+' 项','rec-audit'));
    }else host.append(node('p','请创建或切换到同省同年的方案后再加入。'));
    let {mode='院校',band='全部',limit=6}=o.filters;
    const modes=node('div','','rec-tabs'),tabs=node('div','','rec-tabs');
    const input=doc.createElement('input');
    input.value=o.filters.query||'';input.type='search';input.dataset.recSearch='';
    const count=node('p','','rec-total'),list=node('div');
    count.setAttribute('aria-live','polite');
    host.append(modes,input,tabs,count,list);
    function draw(){
      Object.assign(o.filters,{mode,band,limit,query:input.value});
      const key=mode==='院校'?'schoolName':'majorName';
      const q=input.value.trim().toLowerCase();
      const pool=items.filter(item=>item.plan[key]!.toLowerCase().includes(q));
      modes.replaceChildren(...['院校','专业'].map(value=>{
        const b=button('按'+value,()=>{mode=value;input.value='';limit=6;draw()});
        b.setAttribute('aria-pressed',String(mode===value));return b;
      }));
      input.placeholder='输入'+mode+'名称筛选';input.setAttribute('aria-label',input.placeholder);
      tabs.replaceChildren(...['全部','冲','稳','保','高风险','待核'].map(value=>{
        const n=value==='全部'?pool.length:pool.filter(i=>i.band===value).length;
        const b=button(value+' '+n,()=>{band=value;limit=6;draw()});
        b.dataset.band=value;b.setAttribute('aria-pressed',String(value===band));return b;
      }));
      const filtered=pool.filter(i=>band==='全部'||i.band===band);
      count.textContent=filtered.length?'共 '+new Set(filtered.map(i=>i.plan.schoolName)).size+' 所院校 · '+filtered.length+' 条专业计划':'未匹配，请更换关键词或分档';
      list.replaceChildren();
      for(const item of filtered.slice(0,limit)){
        const {plan,line,delta}=item;
        const entry=asEntry(item);
        const card=node('article');
        const badge=node('b',item.band);
        badge.dataset.tier=item.band;
        const title=node('h3',mode==='院校'?plan.schoolName:plan.majorName);
        title.prepend(badge);
        card.append(title,node('strong',mode==='院校'?plan.majorName:plan.schoolName),
          node('p',[plan.batch,plan.groupCode?plan.groupCode+' 组':'组号待核',plan.subjectRequirements,'计划 '+plan.planCount+' 人'].join(' · ')),
          node('p',line?'组投档线 '+line.minScore+' 分'+(delta===null?'':' · 分差 '+(delta>0?'+':'')+Number(delta.toFixed(1))+' 分'):'未匹配唯一专业组投档线'));
        const proof=node('details');
        proof.append(node('summary','查看计划与来源'),node('p',plan.text||'普通类'),evidence(plan));
        if(line)proof.append(evidence(line));
        card.append(proof);
        if(o.canAdd){
          const linked=entry.schoolId&&entry.majorId;
          const exists=linked&&duplicate(o.entries,entry);
          const add=button(!linked?'目录未唯一对应，请手动核对':exists?'已加入':'加入志愿表',()=>{
            if(!signal.aborted)o.add(entry);
          });
          add.disabled=!linked||!!exists;
          card.append(add);
        }
        list.append(card);
      }
      if(filtered.length>limit)list.append(button('显示更多',()=>{limit+=12;draw()}));
    }
    input.addEventListener('input',()=>{limit=6;draw()},{signal});
    draw();
  }
  function load(){
    host.replaceChildren(node('p','正在核对分数与招生计划…'));
    o.load().then(show).catch(()=>{
      if(!signal.aborted)host.replaceChildren(node('p','暂时无法读取招生资料，手动填报仍可使用。'),button('重试',load));
    });
  }
  load();
  return ()=>controller.abort();
}
