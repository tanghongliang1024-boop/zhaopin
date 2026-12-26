import {shortlist, recommend, schoolGroups, duplicate, type Candidate, type Fact} from '../domain/simulation';
export * from '../domain/simulation';

type Entry={schoolId:string;majorId:string;groupCode:string;note:string};
type Directory={id:string;name:string;levelLabel?:string;province?:string;city?:string;supervisor?:string;ownership?:string;discipline?:string;category?:string;keywords?:string[]};
type Packet={records:Fact[];sources:{id:string;title:string;url:string}[];version:string};
type Options={
  customize?:boolean;
  filters:{mode?:string;band?:string;limit?:number;query?:string;region?:string;discipline?:string;owner?:string;sort?:string;job?:string;opened?:string};
  profile:Candidate;
  manage?:()=>void;
  load:(year?:string)=>Promise<Packet>;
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
  function show(packet:Packet,year:string){
    if(signal.aborted)return;
    const reference=year!==o.profile.year;
    const profile=reference?{...o.profile,year,rank:''}:o.profile;
    const result=recommend(profile,packet.records);
    const canAdd=o.canAdd&&!reference;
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
    const heading=node('h2',(reference?'历史演练':'推荐院校与专业')+' · '+profile.province+' '+year+' '+category);
    const directory=new Map(o.schools.map(s=>[s.id,s]));
    const catalog=new Map(o.majors.map(m=>[m.id,m]));
    const info=node('div','','rec-score');
    info.append(node('strong',score!==null?score+' 分':'分数待核'),
      node('span',range?'同分位次 '+range.join('–'):'暂无精确同分位次'));
    if(conflict)info.append(node('span','填写位次无法与同年分数表核对，暂停分档'));
    host.replaceChildren(heading,info);
    if(reference){
      host.append(node('p','按高考信息分数对照 2026 年历史资料，不沿用跨年位次。仅供浏览，不写入 '+o.profile.year+' 年志愿表。','rec-audit'),
        button('返回高考信息年份',()=>load(o.profile.year)));
    }else if(o.manage)info.append(button(canAdd?'我的志愿表':'管理方案',o.manage));
    if(!items.length){
      host.append(node('p','暂无该年度可核对的普通本科专业计划。未收录不代表不招生，未使用其他年份替代。'));
      if(!reference&&Number(year)>2026&&profile.score)host.append(button('查看 2026 年历史演练',()=>load('2026')));
      return;
    }
    const details=node('details');
    details.append(node('summary','如何分档 · 同年专业组投档分差演练'),
      node('p','模拟分数减同年同科类本科专业组投档线。低于 −20 分为高风险，−20 至不足 0 分为冲，0 至不足 10 分为稳，10 分及以上为保。仅为练习阈值，不代表专业录取线、资格或录取概率。'),
      node('p','仅展示已收录且能核对选科的普通类本科计划。组线同分末位取自同年一分一段表。职业关键词按专业目录标签筛选，不代表就业率。缺少唯一对应组线或可用分数时标为待核。数据版本 '+packet.version));
    if(result.row)details.append(evidence(result.row));
    host.append(details);
    if(o.customize && !reference){
      const picks=node('section','','exam-picks');
      picks.append(node('h3','定制方案'),node('p','每档按组线分差绝对值选取一所不同院校，未匹配档位留空。请在下方核对后加入草稿。'));
      for(const item of shortlist(items)){
        picks.append(node('article',item.band+' · '+item.plan.schoolName+' · '+(item.plan.groupCode||'待核')+' 组 · '+item.plan.majorName));
      }
      if(!picks.querySelector('article'))picks.append(node('p','暂无可分档的方案，请核对成绩和数据年份。'));
      host.append(picks);
    }
    type Item=typeof items[number];
    function asEntry(item:Item):Entry{
      const {plan}=item;
      return {schoolId:schools.get(plan.schoolName!)||'',majorId:majors.get(plan.majorName!)||'',
        groupCode:plan.groupCode||'',note:[plan.year,plan.category,plan.batch,plan.admissionType,plan.subjectRequirements,plan.sourceLocator].join(' · ').slice(0,600)};
    }
    if(canAdd){
      let high=0,unknown=0;
      for(const entry of o.entries){
        const found=items.filter(item=>duplicate([entry],asEntry(item)));
        const match=found.length===1 ? found[0] : undefined;
        if(!match||match.band==='待核')unknown++;
        else if(match.band==='高风险')high++;
      }
      host.append(node('p','当前表 · 高风险 '+high+' 项 · 无法唯一分档 '+unknown+' 项','rec-audit'));
    }else if(!reference)host.append(node('p','可先浏览推荐，创建或切换到同省同年的方案后再加入。'));
    const filters=reference?{} as Options['filters']:o.filters;
    let {mode='院校',band='全部',limit=6}=filters;
    const tabs=node('div','','rec-tabs rec-bands'),tools=node('div','','rec-tools');
    const modes=node('div','','rec-tabs rec-modes');
    const input=doc.createElement('input');
    input.value=filters.query||'';input.type='search';input.dataset.recSearch='';
    const count=node('p','','rec-total'),list=node('div','','rec-results');
    count.setAttribute('aria-live','polite');
    function school(i:Item){return directory.get(schools.get(i.plan.schoolName!)||'')}
    function major(i:Item){return catalog.get(majors.get(i.plan.majorName!)||'')}
    function select(key:'region'|'discipline'|'owner'|'sort'|'job',label:string,values:(string|undefined)[]){
      const field=doc.createElement('select');
      field.setAttribute('aria-label',label);
      field.add(new Option(key==='sort'?'排序 · 分差最近':label+' · 不限',''));
      for(const v of new Set(values))if(v)field.add(new Option(v,v));
      field.value=filters[key]||'';
      field.onchange=()=>{filters[key]=field.value;restart()};
      tools.append(field);
      return field;
    }
    tools.append(modes);
    const region=select('region','院校地区',items.map(i=>school(i)?.province));
    const discipline=select('discipline','学科门类',items.map(i=>major(i)?.discipline));
    const owner=select('owner','办学性质',items.map(i=>school(i)?.ownership));
    const job=select('job','职业关键词',items.flatMap(i=>major(i)?.keywords||[]));
    const sort=select('sort','排序',['组线从高到低','组线从低到高','院校名称']);
    tools.append(input,button('重置',()=>{
      input.value='';band='全部';
      for(const field of [region,discipline,owner,job,sort]){field.value=''}
      Object.assign(filters,{region:'',discipline:'',owner:'',job:'',sort:''});restart();
    }));
    host.append(tabs,tools,count,list);
    function restart(){limit=6;filters.opened='';draw()}
    function subjectCount(rows:Item[]){return new Set(rows.map(i=>i.plan.majorName)).size}
    function detail(item:Item){
      const {plan,line}=item;
      const part=node('div','','rec-major');
      part.append(node('strong',plan.majorName),node('p',[plan.subjectRequirements,'计划 '+plan.planCount+' 人'].join(' · ')));
      const proof=node('details');
      proof.append(node('summary','查看计划与来源'),node('p',plan.text||'普通类'),evidence(plan));
      if(line)proof.append(evidence(line));
      part.append(proof);
      if(canAdd){
        const entry=asEntry(item);
        const linked=entry.schoolId&&entry.majorId;
        const exists=linked&&duplicate(o.entries,entry);
        const add=button(!linked?'目录未唯一对应，请手动核对':exists?'已加入':'加入志愿表',()=>{
          if(!signal.aborted)o.add(entry);
        });
        add.disabled=!linked||!!exists;
        part.append(add);
      }
      return part;
    }
    function schoolCards(items:Item[]){
      // Unnumbered plans share a display card only. They remain separate
      // admissions records and never receive a school-wide line or quota.
      const cards:Item[][]=[];
      const unnumbered=new Map<string,Item[]>();
      for(const group of schoolGroups(items)){
        const plan=group[0]!.plan;
        if(plan.groupCode){cards.push(group);continue}
        const key=JSON.stringify([plan.schoolName,plan.schoolCode,plan.batch,plan.admissionType]);
        const existing=unnumbered.get(key);
        if(existing)existing.push(...group);
        else{unnumbered.set(key,group);cards.push(group)}
      }
      return cards;
    }
    function card(rows:Item[]){
      const first=rows[0]!;
      const {plan,line,delta,lineRank}=first;
      const info=school(first);
      const el=node('article','','rec-card');
      const badge=node('b',first.band);
      badge.dataset.tier=first.band;
      const title=node('h3',plan.schoolName+(plan.groupCode?' 〔'+plan.groupCode+' 组〕':' · 未列组号，逐项核验'));
      title.prepend(badge);
      const meta=[info?.province,info?.city,info?.ownership==='未标注'?'':info?.ownership,info?.supervisor,plan.batch,plan.admissionType].filter(Boolean);
      el.append(title,node('p',meta.join(' / '),'rec-meta'));
      const metrics=node('div','','rec-metrics');
      function metric(label:string,value:string){
        const block=node('span',label);block.append(node('strong',value));metrics.append(block);
      }
      metric('院校代号',line?.schoolCode||'待核');
      const requirements=[...new Set(rows.map(i=>i.plan.subjectRequirements))];
      metric('选科要求',requirements.length===1?requirements[0]!:'详见各专业');
      metric(year+' 组投档线',line?line.minScore+' 分':'待核');
      metric('组线同分末位',lineRank?String(lineRank):'待核');
      metric('我的分差',delta===null?'待核':(delta>0?'+':'')+Number(delta.toFixed(1))+' 分');
      if(rows.length===1)metric('专业计划',plan.planCount+' 人');
      el.append(metrics);
      if(mode==='院校')el.append(node('p',[...new Set(rows.map(i=>i.plan.majorName))].slice(0,3).join('、')+(subjectCount(rows)>3?' 等':''),'rec-examples'));
      if(mode==='专业'){
        el.append(detail(first));
      }else{
        const key=JSON.stringify([plan.schoolName,plan.groupCode,plan.schoolCode,plan.batch,plan.sourceId,plan.sourceLocator]);
        const panel=node('div','','rec-panel');
        const toggle=button('匹配专业（'+subjectCount(rows)+'）',()=>{
          const open=Boolean(panel.hidden);
          filters.opened=open?key:'';
          setOpen(open);
        });
        toggle.className='rec-expand';
        function setOpen(open:boolean){
          toggle.setAttribute('aria-expanded',String(open));panel.hidden=!open;
          if(open&&!panel.childElementCount)panel.append(...rows.map(detail));
        }
        setOpen(filters.opened===key);
        el.append(toggle,panel);
      }
      return el;
    }
    function draw(){
      Object.assign(filters,{mode,band,limit,query:input.value});
      const key=mode==='院校'?'schoolName':'majorName';
      const q=input.value.trim().toLowerCase();
      const pool=items.filter(item=>item.plan[key]!.toLowerCase().includes(q)
        &&(!region.value||school(item)?.province===region.value)
        &&(!discipline.value||major(item)?.discipline===discipline.value)
        &&(!owner.value||school(item)?.ownership===owner.value)
        &&(!job.value||major(item)?.keywords?.includes(job.value)));
      modes.replaceChildren(...['院校','专业'].map(value=>{
        const b=button('按'+value,()=>{mode=value;input.value='';restart()});
        b.setAttribute('aria-pressed',String(mode===value));return b;
      }));
      input.placeholder='输入'+mode+'名称筛选';input.setAttribute('aria-label',input.placeholder);
      const labels:Record<string,string>={'冲':'冲击','稳':'稳妥','保':'保底','全部':'全部'+mode};
      tabs.replaceChildren(...['冲','稳','保','全部','高风险','待核'].map(value=>{
        const hits=value==='全部'?pool:pool.filter(i=>i.band===value);
        const n=new Set(hits.map(i=>i.plan[key])).size;
        const b=button((labels[value]||value)+' '+n,()=>{band=value;restart()});
        b.dataset.band=value;b.setAttribute('aria-pressed',String(value===band));return b;
      }));
      const filtered=pool.filter(i=>band==='全部'||i.band===band);
      count.textContent=filtered.length?'共 '+new Set(filtered.map(i=>i.plan.schoolName)).size+' 所院校 · '+subjectCount(filtered)+' 个专业 · '+filtered.length+' 条计划，分档按'+mode+'名称去重':'未匹配，请更换关键词或分档';
      const cards=mode==='院校'?schoolCards(filtered):filtered.map(i=>[i]);
      if(sort.value==='院校名称')cards.sort((a,b)=>a[0]!.plan.schoolName!.localeCompare(b[0]!.plan.schoolName!,'zh-CN'));
      else if(sort.value){
        const dir=sort.value==='组线从高到低'?-1:1;
        cards.sort((a,b)=>(a[0]!.line?.minScore??dir*Infinity)*dir-(b[0]!.line?.minScore??dir*Infinity)*dir);
      }
      list.replaceChildren(...cards.slice(0,limit).map(card));
      if(cards.length>limit)list.append(button('显示更多',()=>{limit+=12;draw()}));
    }
    input.addEventListener('input',restart,{signal});
    draw();
  }
  function load(year=o.profile.year){
    host.replaceChildren(node('p','正在核对分数与招生计划…'));
    o.load(year).then(packet=>show(packet,year)).catch(()=>{
      if(!signal.aborted)host.replaceChildren(node('p','暂时无法读取招生资料，手动填报仍可使用。'),button('重试',()=>load(year)));
    });
  }
  load();
  return ()=>controller.abort();
}
