import {historyQueries,type HistoryQueries} from './history-queries.ts';
import {historyControl,historyFocus} from './history-control.ts';
import {releaseOnScrollIntent} from './scroll-intent.ts';
import {planSourceKeys} from './source-space.ts';
import {revealSource} from './source-visibility.ts';
import {trackResultPress} from './result-press.ts';
import type {scoreRank} from '../application/score-rank.ts';
import {historySizes,layoutEntry,supplementalHistory,type NoteLayout} from '../adapters/major-layout.ts';
import {resolveSchool} from '../adapters/school-filters.ts';
import {relatedCareersByName} from '../../career-atlas-v4/related-careers.ts';
import {allows,mandatory,tuition,programmeLookup,planTags,matchesSearch,rankPriority,orderMissingLast,professionalBand,type Facets} from '../domain/plan-filters.ts';
import {bands,scopeOf,queryOf,type Filters} from './recommendation-state.ts';
import {recommendationToolbar} from './recommendation-toolbar.ts';
import {firstWithoutScore,sameScoreHistory,specialPlans,majorHistory,filingReferences,shortlist, recommend, schoolGroups, duplicate, type Candidate, type Fact} from '../domain/simulation';
import {schoolLines} from '../adapters/school-lines.ts';
import {majorHelpKeys,scoreHelp} from './score-help.ts';
import {majorHistoryScope,rankWarning,trendYear} from './score-row.ts';
import {referenceGroups,artsSource,extraFiling,lateSource} from '../adapters/hn-history-groups.ts';
import {collegeObservations} from '../adapters/college-observations.ts';
import {indexMajorYears,scoreYear,type ScoreYear} from '../domain/score-metrics.ts';
import type {Trend} from '../domain/hn-trend.ts';
export * from '../domain/simulation';

import {directionDiscipline,majorFacts} from '../domain/major-facts.ts';
import {openMajorDialog,title as groupTitle,type PendingSelection,type MajorGroup} from './major-dialog.ts';
import {subjectSummary,subjectDescription} from './subject-display.ts';
import {groupBand,unitKey,sheetGroups,sheetRules,assignSlot,keepPositions,type Place} from '../domain/voluntary.ts';
export {unitKey,sheetGroups,sheetRules,stepChoice,sheetScope,sheetMatches} from '../domain/voluntary.ts';
import {majorAccess,changedPlan,conflictedUnits,planLimit,majorYear,type SelectionEntry as Entry} from '../domain/major-selection.ts';
export {editManual,planLimit} from '../domain/major-selection.ts';
declare const __MAJOR_LAYOUT__:NoteLayout;
type Directory={code?:string;admissionsUrl?:string;id:string;name:string;level?:string;levelLabel?:string;province?:string;city?:string;supervisor?:string;ownership?:string;discipline?:string;category?:string;keywords?:string[]};
type Packet={records:Fact[];sources:{id:string;title:string;url:string}[];version:string};
type Matched=ReturnType<typeof recommend>['items'][number];
export type SheetCatalog={
  open:(entry:Entry,trigger:HTMLButtonElement)=>boolean;
  lookup:(entry:Entry)=>{item:Matched;current:ScoreYear;full:Matched[];name:string;subject:string;requirement:string;extra:ReturnType<typeof majorFacts>;
    warning:string;sourceNote:string;proof:()=>HTMLElement}|undefined;
  history:HistoryQueries<Packet>;
  historyNotes:(plan:Fact,year:number)=>string[];
  reading:(plan:Fact,year:number,rows:Fact[])=>ReturnType<typeof majorYear>;
};
type Interrupted={scope:string[];selection:PendingSelection;fromList:boolean;version:string};
type Options={
  scoreReference?:Promise<Awaited<ReturnType<typeof scoreRank>>|'unavailable'>;
  resume?:Interrupted;
  suspend?:(draft:Interrupted)=>void;
  sheet?:(catalog:SheetCatalog|null)=>void;
  place?:Place;
  bindDiagnosis?:(show:()=>void)=>void;
  customize?:boolean;
  restore?:boolean;
  ranks?:(year:string)=>Promise<Packet>;
  history?:(year:string)=>Promise<Packet>;
  filters:Filters;
  persist?:()=>void;
  profile:Candidate;
  manage?:()=>void;
  review?:()=>void;
  afterEdit?:()=>void;
  bindEditor?:(open:(entry:Entry,trigger:HTMLButtonElement)=>boolean)=>void;
  load:(year?:string)=>Promise<Packet>;
  schools:Directory[];majors:Directory[];
  entries:Entry[];
  canAdd:boolean;
  createOnSave?:boolean;
  commit?:(next:Entry[],target:Entry)=>string;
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
  const sourceSummary=planSourceKeys(doc,signal);
  const explainRows=scoreHelp(host,signal);
  // A reader can leave a focused result by scrolling, without causing a blur.
  // Preserve that choice through both an asynchronous sort and later history rows.
  let followed:HTMLElement|null=null,reattaching=false;
  let historyObserver:MutationObserver|undefined;
  let resultInput:AbortController|undefined;
  const releasePosition=()=>{followed=null};
  releaseOnScrollIntent(doc,releasePosition,signal);
  doc.addEventListener('focusin',()=>{if(!reattaching)releasePosition()},{capture:true,signal});
  function stopWatching(){
    resultInput?.abort();
    resultInput=undefined;
    historyObserver?.disconnect();
    historyObserver=undefined;
    releasePosition();
  }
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
    const createOnSave=!!o.createOnSave&&!reference;
    const college=collegeObservations(result.items.map(item=>item.plan));
    const history=historyQueries<Packet>(y=>
      o.history!(String(y)).then(data=>{
        if(data.version!==packet.version)throw Error('历史与当前资料版本不一致');
        const plans=result.items.map(item=>item.plan);
        const supplement=supplementalHistory(profile.province,plans,Number(y),college);
        return {...data,records:[...data.records,...supplement.records],sources:[...data.sources,...supplement.sources]};
      }),signal);
    const {category,range,score,conflict}=result;
    const myRank=conflict?null:profile.rank?Number(profile.rank):range?.[1]??null;
    const resultRow=explainRows({province:profile.province,category,year,score,myRank});
    const published=college.records(Number(year));
    const byPlan=new Map(published.map(r=>[r.referencePlanId,r]));
    const points=packet.records.filter(r=>r.type==='rank'||r.type==='admission'&&r.level==='major').concat(published);
    const links=referenceGroups(result.items.map(i=>i.plan),packet.records);
    const items=result.items.map(item=>{
      const line=links.get(item.plan)?.line;
      if(!line||item.line)return item;
      const metrics=scoreYear(item.plan,item.plan.year,line,points,points,myRank,score);
      return {...item,line,metrics,lineRank:metrics.rank,rankDelta:metrics.gap};
    });
    // Scope the lookup to this particular candidate and matching data packet.
    // Pagination, sorting and group navigation must not rescan prior years.
    const indices=new WeakMap<Fact[],ReturnType<typeof indexMajorYears>>();
    const readings=new WeakMap<Fact,Map<number,ScoreYear>>();
    function reading(p:Fact,y:number,rows:Fact[]=points){
      const years=readings.get(p)??new Map<number,ScoreYear>();
      const value=years.get(y);
      if(value)return value;
      let read=indices.get(rows);
      if(!read){read=indexMajorYears(rows,points,myRank,score);indices.set(rows,read)}
      const result=read(p,y);
      years.set(y,result);readings.set(p,years);return result;
    }
    const rowSize=typeof __MAJOR_LAYOUT__==='undefined'?undefined:
      historySizes(__MAJOR_LAYOUT__,packet.version,packet.records);
    function comparisonSpace(p:Fact,y:number){
      if(typeof __MAJOR_LAYOUT__!=='undefined')return layoutEntry(__MAJOR_LAYOUT__,packet.version,p,y);
    }
    const currentMajor=(p:Fact)=>reading(p,p.year);
    function roundNote(item:Matched){
      const minimum=currentMajor(item.plan).score;
      if(!item.line?.minScore||minimum===null||minimum>=item.line.minScore)return '';
      const late=extraFiling(item.line);
      return '校方公布的专业最低分低于本组首投线 '+item.line.minScore+' 分。'+
        (late?'本组第一次征集线为 '+late.score+' 分。':'')+'专业录取表未注明轮次，请分开参考。';
    }
    const schools=uniqueIndex(o.schools);
    const majors=uniqueIndex(o.majors.filter(m=>m.levelLabel==='普通本科'));
    const sources=new Map([...packet.sources,...college.sources,artsSource].map(s=>[s.id,s]));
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
    const heading=node('h2');
    const label=(reference?'历史演练':'推荐院校与专业')+' · '+profile.province+' '+year+' ';
    heading.append(node('span',label,reference?'':'rec-title-context'),category);
    const directory=new Map(o.schools.map(s=>[s.id,s]));
    const catalog=new Map(o.majors.map(m=>[m.id,m]));
    const info=node('div','','rec-score');
    const scoreText=node('strong',score!==null?score+' 分':'分数待核');
    const interval=node('span',range?'同分位次 '+range.join('–'):year+' 年暂无精确同分位次');
    // Share the header lookup. A reference from another year is display-only.
    if(!reference&&!range&&score!==null&&o.scoreReference){
      interval.textContent='正在查询参考位次…';
      o.scoreReference.then(result=>{
        if(signal.aborted||!host.contains(interval))return;
        if(result==='unavailable'){interval.textContent='参考位次暂不可用';return}
        if(!result||result.category!==category){interval.textContent='暂无精确参考位次';return}
        interval.textContent=result.range?result.year+' 年参考同分位次 '+result.range.join('–'):
          result.year+' 年暂无精确同分位次';
      });
    }
    info.append(scoreText,interval);
    if(conflict)info.append(node('span','填写位次无法与同年分数表核对，暂停分档'));
    host.replaceChildren(heading,info);
    if(reference){
      host.append(node('p','仅供浏览，不写入 '+o.profile.year+' 年志愿表。','rec-audit rec-history-warning'));
      info.classList.add('rec-history-tools');
      info.append(button('返回高考信息年份',()=>load(o.profile.year)));
    }else if(o.manage)info.append(button(canAdd?'我的志愿表':'管理方案',o.manage));
    function groupYears(current:ScoreYear,trend:Trend|null,seats:number|null){
      const rows=node('div','','rec-years');
      rows.setAttribute('aria-label','专业组投档');
      const values=trend?trend.rows.map(trendYear):[{...current,seats}];
      for(const value of values)rows.append(resultRow(value,'group'));
      if(current.score===null)rows.append(node('small','暂无唯一匹配的专业组投档线','rec-no-score'));
      else if(current.rank===null)rows.append(node('small','暂无可核对的精确位次','rec-no-score'));
      return rows;
    }
    function yearLine(y:number,render:(rows:Fact[])=>HTMLElement|null,plan?:Fact){
      const slot=node('div','','rec-fetch');
      // Reserve the layout only. The published data must still arrive, pass
      // version checks and match this plan before displaying any reading.
      const size=plan&&rowSize?.(plan,y);
      const space=plan?node('div','',size==='compact'?'rec-year-empty':'rec-year-space'):slot;
      if(plan){
        space.append(slot);
        const note=comparisonSpace(plan,y);
        if(note&&size!=='compact')space.dataset.comparison=note;
        if(size==='warning')space.dataset.warning=rankWarning('0000');
      }
      historyControl(history,y,slot,(data,active)=>{
        const line=render(data.records)??(plan||active?node('small',y+' 年暂无对应专业记录','rec-no-score rec-year-empty'):null);
        if(line)space.replaceWith(line);else space.remove();
        return line;
      },(from,to)=>{
        // Replacing a focused retry is a continuation of the same action, not new navigation.
        reattaching=true;
        try{to.focus({preventScroll:true})}finally{reattaching=false}
        if(followed===from){followed=to;reveal(to)}
      });
      return space;
    }
    function schoolHistory(rows:Item[]){
      const plans=rows.map(i=>i.plan);
      const labels=new Map<string,ReturnType<typeof schoolLines>>();
      for(const line of schoolLines(plans)){
        const list=labels.get(line.label)??[];
        list.push(line);labels.set(line.label,list);
      }
      const block=node('div','','rec-school-history');
      const plan=plans[0]!;
      for(const [label,list] of labels){
        const part=node('section','','rec-school-line rec-years');
        const heading=node('div','','rec-school-title');
        const subject=list[0]?.majorNames.join('、');
        heading.append(node('strong',label+(subject?' · '+subject:'')));
        part.append(heading);
        for(const line of list){
          const link=doc.createElement('a');
          link.href=line.url;link.target='_blank';link.rel='noopener noreferrer';
          link.textContent=line.year+' 原表 ↗';link.title=line.sourceLocator||label;
          link.setAttribute('aria-label',link.title+' · 访问校方原表');
          heading.append(link);
          const render=(records:Fact[])=>resultRow(scoreYear(plan,line.year,line,records,points,myRank,score),'school');
          if(line.year===plan.year){part.append(render(points));continue}
          if(!o.history)continue;
          part.append(yearLine(line.year,render));
        }
        block.append(part);
      }
      if(labels.size)block.append(node('small','以上按校方招生类别统计，不代替省专业组投档线或各专业录取分。','rec-no-score'));
      const currentKnown=[...labels.values()].some(lines=>lines.some(r=>r.year===plan.year));
      if(!currentKnown){
        const examples=plans.filter(p=>currentMajor(p).score!==null).slice(0,2);
        for(const p of examples){
          const sample=node('section','','rec-major-sample rec-years');
          sample.append(node('strong','专业录取 · '+p.majorName),resultRow(currentMajor(p),'major'));
          block.append(sample);
        }
      }
      return block;
    }
    function majorYears(p:Fact,inline=false){
      const rows=node('div','','rec-years');
      rows.setAttribute('aria-label','专业录取');
      rows.append(resultRow(currentMajor(p),'major',inline));
      if(!o.history)return rows;
      for(let y=p.year-1;y>=Math.max(2024,p.year-2);y--){
        rows.append(yearLine(y,records=>{
          const r=reading(p,y,records);
          return r.seats!==null||r.score!==null?resultRow(r,'major',inline):null;
        },p));
      }
      return rows;
    }
    function compareYears(trend:Trend){
      const block=doc.createElement('details');
      block.className='rec-trend';
      const {change,reference}=trend;
      block.open=reference===null;
      const variation=change===0?'与上年持平':'较上年'+(change<0?'减少 ':'增加 ')+Math.abs(change)+' 人';
      block.append(node('summary','近三年对比 · '+variation+(reference===null?'':' · 演练线 '+reference+' 分')));
      for(const r of trend.rows){
        const row=node('div','','rec-trend-row');
        const gap=r.rankDelta,diff=r.scoreDelta;
        const position=gap===null?'位次待核':gap===0?'与我同位次':(gap<0?'靠前 ':'靠后 ')+Math.abs(gap)+' 名';
        const relative=diff===null?'分差待核':diff===0?'与我同分':(diff>0?'高 ':'低 ')+Number(Math.abs(diff).toFixed(1))+' 分';
        row.append(node('strong',r.year+' 年 · '+r.group+' 组'),
          node('span','计划 '+r.seats+' 人'),node('span','组线 '+r.score+' 分'),
          node('span','末位 '+r.rank+' 名'),node('span',position),
          node('span','等效 '+r.equivalent+' 分'),node('span',relative));
        block.append(row);
      }
      block.append(node('p',trend.caution),
        node('p','按湖南本科批物理类首投组线，在各年一分一段表取同分末位，再换算为 2026 年同位次分数。2024 年用'+(trend.line.schoolName==='长沙理工大学'?'全国性和地方性':'全国性')+'加分口径。位次差和分差均相对我的高考信息。'),
        node('p','计划人数据学校招生网，省组号按公开分组明细交叉核对。'));
      if(reference!==null)block.append(node('p',change<0?'今年缩招，演练取三年等效分最高值。':'演练取三年等效分中位数与当年组线中的较高值。'));
      return block;
    }
    function popup(title:string){
      const origin=doc.activeElement;
      const box=doc.createElement('dialog');
      box.className='rec-popup';
      box.setAttribute('aria-label',title);
      // The native close event is queued. Reposition the opener as soon as the list becomes interactive.
      const finish=()=>{
        if(!box.isConnected)return;
        box.remove();
        if(origin instanceof HTMLElement&&origin.matches('.rec-major button')&&!origin.closest('.md-picker')&&
            (doc.activeElement===doc.body||doc.activeElement===origin))restoreResultFocus(origin);
      };
      const dismiss=()=>{box.close();finish()};
      const close=button('关闭',dismiss);
      const head=node('header');head.append(node('h3',title),close);
      box.append(head);host.append(box);
      box.addEventListener('cancel',event=>{event.preventDefault();dismiss()});
      box.addEventListener('close',finish,{once:true});
      box.showModal();
      return box;
    }
    if(profile.province==='湖南' && year==='2026' && score!==null && o.ranks){
      const fetchRanks=o.ranks;
      info.append(button('历年同分位次',()=>{
        const box=popup('历年同分位次');
        box.append(node('p',category+' · '+score+' 分 · 同分考生的位次区间，不能直接当作跨年等效分。'));
        for(const target of [2025,2024]){
          const section=node('section','正在查询 '+target+' 年…');
          box.append(section);
          fetchRanks(String(target)).then(data=>{
            if(signal.aborted||!box.isConnected)return;
            const rows=sameScoreHistory(data.records,target,category,score);
            section.replaceChildren(node('h4',target+' 年'));
            if(!rows.length)section.append(node('p','暂无精确同分位次'));
            for(const r of rows){
              section.append(node('p',r.text+' · '+(r.cumulative!-r.count!+1)+'–'+r.cumulative+' 名'),evidence(r));
            }
          }).catch(()=>{if(!signal.aborted&&box.isConnected)section.textContent=target+' 年位次查询失败'});
        }
      }));
    }
    const references=filingReferences(packet.records,profile.province,year,category,'');
    const scopeNote=references.length?node('p','本次已收录 '+new Set(references.map(r=>r.schoolName)).size+' 所院校的投档记录。推荐仅含有分专业计划且匹配选科的项目，缺失不代表不招生。','rec-scope'):null;
    if(references.length)info.append(button('投档线查询',()=>{
      const box=popup('投档线查询');
      const search=doc.createElement('input');
      search.placeholder='院校名称或代号';
      search.setAttribute('aria-label',search.placeholder);
      const total=node('p'),results=node('ul');
      box.append(node('p',profile.province+' '+year+' '+category+' · 专项须另核资格，仅展示已核对的计划。未列计划不代表不招生。'),search,total,results);
      function update(){
        const rows=filingReferences(references,profile.province,year,category,search.value);
        total.textContent='共 '+rows.length+' 条组线';
        results.replaceChildren();
        let shown=0;
        function more(){
          const slice=rows.slice(shown,shown+30);
          for(const row of slice){
            const li=node('li',[row.schoolName,row.schoolCode,row.groupName||row.groupCode,row.batch,row.round,row.minScore+' 分'].join(' · '));
            if(row.province==='湖北'&&row.text?.trim())li.append(node('p',row.text,'rec-basis'));
            const plans=specialPlans(packet.records,row);
            const matches=items.filter(i=>i.line===row);
            const trend=result.specialTrend?.line===row?result.specialTrend:matches[0]?.trend??null;
            // An auxiliary lookup links a score only. Its selected majors do not
            // constitute a complete group quota.
            const offered=plans.length?plans:matches.filter(i=>i.plan.groupCode&&!links.has(i.plan)).map(i=>i.plan);
            const seats=offered.length?offered.reduce((n,p)=>n+p.planCount!,0):null;
            const current=matches[0]?.metrics??scoreYear(row,row.year,row,points,points,myRank,score);
            li.append(groupYears(current,trend,seats),evidence(row));
            if(plans.length){
              const qualification=node('p','','rec-qualification rec-basis');
              showRequirement(qualification,subjectSummary(plans));
              li.append(qualification);
              const panel=node('div','','rec-major');
              panel.hidden=true;
              const toggle=button('查看计划（'+plans.length+'）',()=>{
                panel.hidden=!panel.hidden;
                toggle.setAttribute('aria-expanded',String(!panel.hidden));
                if(panel.hidden||panel.childElementCount)return;
                const ranks=sameScoreHistory(packet.records,row.year,category,row.minScore!);
                panel.append(node('strong','须另核专项资格 · 已收录 '+plans.reduce((n,p)=>n+p.planCount!,0)+' 人'
                  +(ranks.length===1?' · 组线同分末位 '+ranks[0]!.cumulative+' 名':'')));
                if(result.specialTrend?.line===row)panel.append(compareYears(result.specialTrend));
                for(const plan of plans){
                  const item=node('div','','rec-special-major');
                  item.append(node('strong',[plan.majorName,plan.planCount+' 人',subjectDescription(plan)].join(' · ')),majorYears(plan),evidence(plan));
                  panel.append(item);
                }
              });
              toggle.setAttribute('aria-expanded','false');
              li.append(toggle,panel);
            }
            results.append(li);
          }
          shown+=slice.length;
          if(shown<rows.length){
            const next=button('加载更多',()=>{next.remove();more()});
            results.append(next);
          }
        }
        more();
      }
      search.oninput=update;update();search.focus();
    }));
    if(!items.length){
      if(o.sheet){host.replaceChildren();o.sheet(null);return}
      if(scopeNote)host.append(scopeNote);
      host.append(node('p','暂无该年度可核对的普通本科专业计划。未收录不代表不招生，未使用其他年份替代。'));
      if(!reference&&Number(year)>2026&&profile.score)host.append(button('查看 2026 年历史演练',()=>load('2026')));
      return;
    }
    const comparable=items.filter(i=>i.trend).length;
    const details=node('details','','rec-policy');
    const counting=node('p');
    const summary=node('summary');
    summary.append(node('b','分档与数据说明'),node('span','仅供演练 · 数据未收全'));
    details.append(summary,node('p','不会提交至考试院。请核对当年招生计划与选科要求。'));
    if(scopeNote)details.append(scopeNote);
    details.append(counting);
    details.append(node('p',comparable?'如何分档 · 含三年对比':'如何分档 · 同年专业组投档分差演练'),
      node('p','按模拟分数减演练线分档。院校优先通常使用同年同科类本科专业组投档线。专业优先按该项本年专业最低分单独演练，缺失或冲突标为待核。低于 −20 分为高风险，−20 至不足 0 分为冲，0 至不足 10 分为稳，10 分及以上为保。仅为练习阈值，不代表招生资格或录取概率。'),
      node('p','仅展示已收录且能核对选科的普通类及中外合作本科计划。合作项目须核对费用和外语要求，定制方案不自动纳入。组线同分末位取自同年一分一段表。职业关键词按专业目录标签筛选，不代表就业率。缺少唯一对应组线或可用分数时标为待核。数据版本 '+packet.version));
    if(comparable)details.append(node('p','有三年可比资料的 '+comparable+' 组按当年组线和三年等效分中位数中较高者演练。较上年缩招时取三年最高值。其余按当年组线演练。语种、体检等限制须另查招生章程。'));
    if(result.row)details.append(evidence(result.row));
    if(reference)details.append(node('p','按高考信息分数对照 '+year+' 年历史资料，不沿用跨年位次。'));
    const rangeInfo=node('span','','rec-range');
    rangeInfo.append(scoreText,doc.createTextNode(' · '),interval);
    heading.append(rangeInfo);
    host.append(details);
    details.append(node('p','院校看专业组投档线，专业看录取分。'+majorHistoryScope+'历年校区、专业代码和选科可能变化。未单列位次时参考同分末位，按位次换算为 '+year+' 年等效分。— 表示暂无可核数据。','rec-basis'));
    if(o.customize && !reference){
      const picks=node('section','','exam-picks');
      picks.append(node('h3','定制方案'),node('p','每档按演练线分差绝对值选取一所不同院校，未匹配档位留空。请在下方核对后加入草稿。'));
      for(const item of shortlist(items)){
        picks.append(node('article',item.band+' · '+item.plan.schoolName+' · '+(item.plan.groupCode||'待核')+' 组 · '+item.plan.majorName));
      }
      if(!picks.querySelector('article'))picks.append(node('p','暂无可分档的方案，请核对成绩和数据年份。'));
      host.append(picks);
    }
    type Item=typeof items[number];
    const fixed=!!sheetRules(profile),units=sheetGroups(o.entries,fixed);
    const selectedByKey=new Map(units.map(u=>[u.key,u]));
    const placed=o.place&&!reference;
    function asEntry(item:Item):Entry{
      const {plan}=item;
      const entry:Entry={schoolId:schools.get(plan.schoolName!)||'',majorId:majors.get(plan.majorName!)||'',
        ...(plan.id&&plan.majorName?{planId:plan.id,planMajor:plan.majorName}:{}),
        groupCode:plan.groupCode||'',note:[plan.year,plan.category,plan.batch,plan.admissionType,plan.subjectRequirements,plan.sourceLocator].join(' · ').slice(0,600)};
      if(placed&&o.place&&!selectedByKey.has(unitKey(entry)))Object.assign(entry,{reserve:o.place.reserve,sheetPosition:o.place.position});
      return entry;
    }
    const byId=new Map<string,Item[]>();
    if(canAdd)for(const item of items){
      const id=item.plan.id;
      if(id){if(!byId.has(id))byId.set(id,[]);byId.get(id)!.push(item)}
    }
    const conflicts=canAdd&&o.entries.some(e=>e.planId)?conflictedUnits(o.entries,items.map(asEntry)):new Set<string>();
    if(canAdd){
      let high=0,unknown=0;
      const checks:{label:string;band:string}[]=[];
      for(const group of units){
        if(group.reserve)continue;
        const band=groupBand(group.items.map(entry=>match(entry)?.band||'待核'));
        for(const entry of group.items){
          const label=[directory.get(entry.schoolId)?.name||'院校待核',entry.groupCode?entry.groupCode+' 组':'未列组号',entry.planMajor||catalog.get(entry.majorId)?.name||'专业待核'].join(' · ');
          checks.push({label,band});
          if(band==='待核')unknown++;
          else if(band==='高风险')high++;
        }
      }
      const diagnose=()=>{
        const box=popup('防掉档诊断');
        box.append(node('p','仅检查主表分差分档及计划匹配，不判断资格、调剂、退档或录取概率。备选区不参与诊断。'));
        if(!checks.length)box.append(node('p','志愿表为空，请先加入专业。'));
        else if(!checks.some(c=>c.band==='保'))box.append(node('strong','暂无保底 · 可在保底档核对专业和院校。'));
        const ul=node('ol');
        for(const check of checks)ul.append(node('li',check.label+' · '+check.band+(check.band==='待核'?'，请逐项核对选科及计划':'')));
        box.append(ul);
      };
      info.append(button('防掉档诊断',diagnose));
      o.bindDiagnosis?.(diagnose);
      host.append(node('p','当前表 · 高风险 '+high+' 项 · 无法唯一分档 '+unknown+' 项','rec-audit'));
    }else if(!reference)(createOnSave?details:host).append(node('p',createOnSave?'选择可填专业，首次保存志愿时自动创建模拟志愿表。':'切换到同省同年的方案后再加入。'));
    const filters:Filters=reference?{}:o.filters;
    let {mode='院校',band='全部',limit=6}=filters;
    const tabs=node('div','','rec-tabs rec-bands'),tools=node('div','','rf-tools');
    const count=node('p','','rec-total'),list=node('div','','rec-results'),status=node('div','','rf-rank-status');
    count.setAttribute('aria-live','polite');status.setAttribute('role','status');status.tabIndex=-1;
    const facts=new Map<Item,Facets>(),codes=new Map<Item,string>();
    const knownSchools=new Map<string,Directory & ReturnType<typeof resolveSchool>>();
    function school(i:Item){
      const key=schools.get(i.plan.schoolName!)||'';
      const info=directory.get(key);if(!info)return;
      const cached=knownSchools.get(key);if(cached)return cached;
      const result={...info,...resolveSchool(info)};knownSchools.set(key,result);return result;
    }
    function major(i:Item){return catalog.get(majors.get(i.plan.majorName!)||'')}
    function collect(){
      const programme=programmeLookup(o.majors),careers=relatedCareersByName();
      for(const i of items){
        const p=i.plan,s=school(i),extra=majorFacts(p),subject=programme(p);
        facts.set(i,{
          region:s?.province||'',city:s?.city&&s.province?s.province+'|'+s.city:'',features:s?.features||[],
          owner:s?.ownership||'',supervisor:s?.supervisor||'',level:s?.level||'',schoolCategory:s?.category||'',
          discipline:subject?.discipline||directionDiscipline(p,o.majors)||'',category:subject?.category||'',
          major:p.majorName!,jobs:subject?.keywords||[],careers:careers.get(subject?.name||'')||[],
          fee:tuition(extra.fee),subjects:mandatory(p.subjectRequirements||''),tags:planTags(p,i.kind,extra.notice)
        });
        codes.set(i,extra.code);
      }
    }
    const compare=button('三年对比 '+comparable+' 组',()=>{
      filters.compare=!filters.compare;restart(true);
    });
    compare.className='rf-compare';
    let notice:HTMLElement|undefined;
    function restart(reset=false){
      notice=undefined;
      mode=filters.mode||'院校';limit=6;
      if(reset)band='全部';
      delete filters.anchor;
      draw();
    }
    function subjectCount(rows:Item[]){return new Set(rows.map(i=>i.plan.majorName)).size}
    function admissionWarning(plan:Fact){
      const text=/外语(?:语种|成绩|单科)|语种|英语考生|色盲|色弱|体检|慎报|限招|不招|不予录取|不得报考|特殊要求|另有要求|较好的英语基础|不得转入|招考方向 试验班|谨慎报考|慎重报考|不允许转专业|学费为|办学地点/.test(plan.text||'')?plan.text:undefined;
      // 已逐项核验的完整提示优先展示，计划原文仍保留在来源详情。
      return plan.notice||text;
    }
    function planProof(item:Item){
      const {plan,line}=item;
      const proof=node('details');
      proof.append(sourceSummary(node('summary','查看计划与来源')),node('p',subjectDescription(plan)),
        node('p','选科原文 '+(plan.subjectRequirements?.trim()||'待核'),'rec-subject-original'),node('p',plan.text||plan.admissionType||'招生类型待核'),evidence(plan));
      if(plan.noticeUrl&&/^https:\/\//.test(plan.noticeUrl)){
        const requirementLink=doc.createElement('a');
        requirementLink.href=plan.noticeUrl;requirementLink.target='_blank';requirementLink.rel='noopener noreferrer';
        requirementLink.textContent='查看校方招生要求 ↗';proof.append(requirementLink);
      }
      if(plan.groupSource)proof.append(node('p',plan.groupSource));
      if(line){
        proof.append(evidence(line));
        const later=extraFiling(line);
        if(later){
          const a=doc.createElement('a');
          a.href=lateSource;a.target='_blank';a.rel='noopener noreferrer';
          a.textContent='省考试院第一次征集投档表 F'+later.row+' · '+later.score+' 分';proof.append(a);
        }
      }
      const ref=links.get(plan);
      if(ref){
        const a=doc.createElement('a');a.href=ref.url;a.target='_blank';a.rel='noopener noreferrer';
        a.textContent=ref.locator;proof.append(a);
      }
      const admission=byPlan.get(plan.id);
      if(admission&&currentMajor(plan).score!==null){
        proof.append(evidence(admission),node('p',admission.minRank?'最低位次取校方公布值。':'校方未列最低位次，有精确分段时显示同分末位。'));
      }
      const extra=majorFacts(plan);
      for(const s of extra.sources){
        const row=node('p'),a=doc.createElement('a');
        a.href=s.url;a.target='_blank';a.rel='noopener noreferrer';a.textContent=s.title+' ↗';
        row.append(a);proof.append(row);
      }
      if(extra.durationRef)proof.append(node('p','学制据校方同年同名项目交叉参考，并非本省计划原表所列。'));
      if(extra.auxiliary)proof.append(node('p','专业代号来自湖南招生辅助表，正式填报以省考试院当年计划为准。学费为每学年人民币金额，分段收费见专业提示。'));
      return proof;
    }
    function historyButton({plan}:Item){
      if(!o.history||plan.year<=2024)return null;
      return button('历年录取',()=>{
        const box=popup('历年录取'),transfer=historyFocus(box);
        box.append(node('p',[plan.schoolName,plan.majorName,profile.province,category,plan.admissionType].join(' · ')),
          node('p',majorHistoryScope+'历年批次、校区、专业代码和选科可能不同，不作为当年组线。'));
        for(let y=plan.year-1;y>=Math.max(2024,plan.year-2);y--){
          const section=node('section');box.append(section);
          const target=y;
          historyControl(history,target,section,old=>{
            if(!box.open)return null;
            const matches=majorHistory(old.records,plan,target);
            const metrics=reading(plan,target,old.records);
            section.textContent=matches.length>1?target+' 年 · 多条记录，未合并':matches.length?'':target+' 年 · 暂无对应记录';
            const line=resultRow(metrics,'major');
            section.append(line);
            for(const row of matches){
              const source=old.sources.find(s=>s.id===row.sourceId);
              section.append(node('strong',target+' 年 · 最低 '+row.minScore+' 分 · '+(metrics.rankConflict?'位次口径待核':row.minRank?'位次 '+row.minRank:metrics.rank?'同分末位 '+metrics.rank:'位次未提供')),
                node('p',[row.batch||(!row.sourceLocator?'批次未提供':''),row.subjectRequirements,row.sourceLocator].filter(Boolean).join(' · ')));
              if(source && /^https?:\/\//.test(source.url)){
                const link=doc.createElement('a');link.href=source.url;link.textContent=source.title;
                link.rel='noopener noreferrer';link.target='_blank';section.append(link);
              }
            }
            return line;
          },transfer);
        }
      });
    }
    function showRequirement(field:HTMLElement,info:ReturnType<typeof subjectSummary>,stacked=false){
      field.textContent='选科要求 ';
      if(stacked)field.append(node('strong',info.subject));
      else field.append(info.subject);
      if(info.requirement){
        field.title=info.requirement;
        field.setAttribute('aria-label',info.requirement);
      }
    }
    function detail(item:Item){
      const {plan,line}=item;
      const part=node('div','','rec-major');
      part.append(node('strong',plan.majorName),node('p',[subjectDescription(plan),'计划 '+plan.planCount+' 人'].join(' · ')));
      const years=majorYears(plan,true);
      part.append(years);
      const note=roundNote(item);if(note)part.append(node('p',note,'rec-warning'));
      const extra=majorFacts(plan);
      const requirement=extra.notice||admissionWarning(plan);
      if(extra.code||extra.fee||extra.duration)part.append(node('p','专业代码 '+(extra.code||'—')+
        (extra.auxiliary?'（辅助表）':'')+' · 学费/学制 '+(extra.fee||'—')+' / '+(extra.duration||'—')+(extra.durationRef?'（学制参考）':'')));
      if(requirement)part.append(node('p',requirement,'rec-warning'));
      const proof=planProof(item);
      majorHelpKeys(proof.querySelector('summary')!,years);
      part.append(proof);
      const old=historyButton(item);if(old)part.append(old);
      if(canAdd||createOnSave){
        const entry=asEntry(item);
        const linked=entry.schoolId&&entry.planId;
        const exists=linked&&duplicate(o.entries,entry);
        const key=unitKey(entry),anchor=selectedByKey.get(key);
        const changed=conflicts.has(key);
        const placement=placed&&o.place&&!anchor?{...o.place,key}:undefined;
        function problem(){
          const next=keepPositions(o.entries,[...o.entries,entry],fixed);
          return planLimit(profile,next,entry)||assignSlot(o.entries,next,fixed,placement).error;
        }
        const add=button(!linked?'目录未唯一对应，请手动核对':changed?'计划已变更':exists?'已加入':'加入志愿表',()=>{
          if(!signal.aborted&&!add.disabled)launch([item],[item],add,false,undefined,true);
        });
        const reason=linked&&!exists&&!changed?problem():'';
        add.disabled=!linked||!!exists||changed||!!reason||!o.commit;
        if(reason)part.append(node('p',reason,'rec-warning'));
        add.className='rf-add';add.setAttribute('aria-haspopup','dialog');add.setAttribute('aria-expanded','false');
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
        const key=JSON.stringify([plan.schoolName,plan.schoolCode,plan.batch,plan.admissionType,links.get(plan)?.line.groupCode]);
        const existing=unnumbered.get(key);
        if(existing)existing.push(...group);
        else{unnumbered.set(key,group);cards.push(group)}
      }
      return cards;
    }
    const readOnlyReason=reference?'历史演练仅供浏览，不会写入当年志愿表。':!o.commit||(!canAdd&&!createOnSave)?'切换到同省同年且批次和类别相符的志愿表后可加入。':'';
    function planKey(item:Item){
      const p=item.plan;
      return JSON.stringify([p.schoolName,p.schoolCode,p.batch,p.admissionType,p.groupCode,p.id,p.majorName]);
    }
    function launch(rows:Item[],pool:Item[],trigger:HTMLButtonElement,fromList=false,resume?:PendingSelection,preselect=false){
      const target=rows[0]!,p=target.plan;
      const selected:MajorGroup={items:rows};
      const groups:MajorGroup[]=[selected];
      const own=pool.filter(i=>i.plan.schoolName===p.schoolName);
      for(const items of schoolCards(own)){
        if(!items.includes(target))groups.push({items});
      }
      const all=schoolCards(items.filter(i=>i.plan.schoolName===p.schoolName));
      for(const group of groups){
        const full=all.find(g=>g.includes(group.items[0]!));
        if(full)group.all=full;
      }
      // Show separately sourced special programmes as read-only. They never
      // participate in the ordinary recommendations or their writable count.
      if(mode==='院校'&&!filters.compare&&!Object.keys(filters.criteria||{}).length&&scopeOf(filters)==='院校'){
        for(const line of references.filter(r=>r.schoolName===p.schoolName&&matchesSearch(r,'院校',queryOf(filters)))){
          const special=specialPlans(packet.records,line);
          if(!special.length)continue;
          groups.push({reference:'须另核专项资格和选科，仅供查询，不能加入普通志愿。',
            items:special.map(plan=>({plan,line,delta:null,band:'待核',kind:plan.admissionType!,referenceDelta:null,
              trend:null,rankDelta:null,lineRank:null,metrics:scoreYear(plan,plan.year,line,points,points,myRank,score)}))});
        }
      }
      groups.sort((a,b)=>(a.items[0]!.plan.groupCode||'').localeCompare(b.items[0]!.plan.groupCode||'','zh-CN',{numeric:true}));
      const entry=asEntry(target);
      openMajorDialog({host,trigger,groups,selected,profile,stored:o.entries,asEntry,score,conflicts,resume,preselect,
        ...(list.contains(trigger)?{restoreFocus:()=>restoreResultFocus(trigger)}:{}),
        suspend:selection=>o.suspend?.({selection,fromList,scope:own.map(planKey),version:packet.version}),
        reading,roundNote,comparisonSpace,
        readonly:readOnlyReason,
        newPlan:createOnSave,commit:(next,selected,scope)=>{
          const active=asEntry(selected);
          const displayed=new Set(scope.map(unitKey));
          const count=next.filter(x=>displayed.has(unitKey(x))).length;
          if(!fromList&&next.some(e=>!selectedByKey.has(unitKey(e)))){
            const placement=placed&&o.place&&!selectedByKey.has(unitKey(active))?{...o.place,key:unitKey(active)}:undefined;
            const result=assignSlot(o.entries,next,fixed,placement);
            if(result.error)return result.error;
            next=result.next;
          }
          if(!fromList){
            filters.returnTo=entry.planId||'';
            filters.feedback='已保存 · '+selected.plan.schoolName+(active.groupCode?' '+active.groupCode+' 组':'')+' · '+count+' 个专业';
          }
          const error=o.commit!(keepPositions(o.entries,next,fixed),active);
          if(error){delete filters.returnTo;delete filters.feedback}
          else if(fromList&&!o.sheet)o.afterEdit?.();
          return error;
        },
        school,major,warning:admissionWarning,proof:planProof,historyButton,history:o.history?history:undefined,popup,
        compare:item=>item.trend?compareYears(item.trend):null,signal});
    }
    function priorLine(item:Item){
      const rank=previous(item);
      return node('p',rank?'上年位次 '+rank+' 名 · '+(rankPriority(myRank,rank)===0?'本人位次达到上年参考线':'本人位次低于上年参考线'):'上年位次待核','rec-basis');
    }
    function caption(item:Item){
      const code=item.plan.groupCode,referenceCode=links.get(item.plan)?.line.groupCode;
      return groupTitle(item)+(code?' ['+code+' 组]':referenceCode?
        ' [参考 '+referenceCode+' 组]':' · 未列组号，逐项核验');
    }
    function card(rows:Item[],pool:Item[]){
      const first=rows[0]!;
      const {plan,line}=first;
      const info=school(first);
      const el=node('article','','rec-card');
      const level=tier(first);
      const badge=node('b',level);
      badge.dataset.tier=level;
      badge.title=(mode==='专业'?'专业':'专业组')+'演练分档 · '+level;
      const referenceCode=links.get(plan)?.line.groupCode;
      const title=node('h3',caption(first));
      title.prepend(badge);
      const meta=[info?.province,info?.city,info?.category,info?.ownership,...(info?.features||[]),info?.supervisor,plan.batch,first.kind,
        first.kind==='中外合作办学'?'请核对学费、外语及培养地点':''].filter(Boolean);
      el.append(title,node('p',meta.join(' / '),'rec-meta'));
      if(referenceCode)el.append(node('p',(referenceCode==='Y02'?'艺术专业（不组织专业考试） · ':'')+
        '按辅助表对照省首投线，校方未列省组号。仅供参考，不参与组线分档。','rec-basis'));
      if(!deferredSources&&filters.sort===prior&&status.dataset.state==='done')el.append(priorLine(first));
      const metrics=node('div','','rec-metrics');
      function metric(label:string,value:string){
        const block=node('span',label);block.append(node('strong',value));metrics.append(block);
      }
      if(mode==='院校'&&plan.groupCode){
        el.classList.add('rec-grouped');
        const facts=node('div','','rec-group-facts');
        const whole=byGroup.get(first)||rows;
        const sum=seats(whole);
        const subject=node('b');
        showRequirement(subject,subjectSummary(whole.map(i=>i.plan)));
        facts.append(node('b',year.slice(-2)+'年招生 '+sum+'人'),node('b','院校代码 '+(line?.schoolCode||'—')),subject);
        el.append(facts);
        if(whole.length!==rows.length)metric('当前匹配计划',rows.reduce((n,i)=>n+i.plan.planCount!,0)+' 人');
      }else{
        metric('院校代号',line?.schoolCode||'待核');
        const subject=node('span');
        showRequirement(subject,subjectSummary(rows.map(i=>i.plan)),true);
        metrics.append(subject);
      }
      const condition=admissionWarning(plan);
      const previewWarning=rows.length===1&&mode==='院校'&&condition?node('p',condition,'rec-warning'):null;
      if(previewWarning)el.append(previewWarning);
      if(info?.admissionsUrl && /^https?:\/\//.test(info.admissionsUrl)){
        const link=doc.createElement('a');link.textContent='招生官网 ↗';link.href=info.admissionsUrl;
        link.target='_blank';link.rel='noopener noreferrer';el.append(link);
      }
      if(rows.length===1&&(!plan.groupCode||mode==='专业'))metric('专业计划',plan.planCount+' 人');
      if(mode==='院校'&&!plan.groupCode)metric('匹配计划合计',seats(rows)+' 人');
      if(mode==='院校'&&first.trend&&first.referenceDelta!==null){
        const d=first.referenceDelta;
        metric('演练分差',(d>0?'+':'')+Number(d.toFixed(1))+' 分');
      }
      if(metrics.childElementCount)el.append(metrics);
      if(mode==='院校'){
        // Multiple unnumbered offerings share a visual card, never a group quota.
        const seats=plan.groupCode?(byGroup.get(first)||rows).reduce((n,i)=>n+i.plan.planCount!,0):null;
        const group=groupYears(first.metrics,first.trend,seats);
        if(first.metrics.score===null){
          const original=firstWithoutScore(plan,packet.records);
          const status=group.querySelector('.rec-no-score');
          if(original&&status){
            status.textContent='首投表未列分数，暂无可核对的专业组投档线。';
            group.append(evidence(original));
          }
          const references=schoolHistory(rows);
          if(references.childElementCount&&!plan.groupCode){
            const unavailable=node('details','','rec-unavailable');
            unavailable.append(node('summary','暂无唯一匹配的专业组投档线 · 查看缺项'),group);
            el.append(references,unavailable);
          }else{
            el.append(group);
            if(references.childElementCount)el.append(references);
          }
        }else el.append(group);
      }else if(line){
        el.append(node('p','专业组投档线 '+line.minScore+' 分 · 组线分档 '+first.band+' · 以下为专业录取','rec-basis'));
      }
      if(first.trend)el.append(compareYears(first.trend));
      if(mode==='院校')el.append(node('p',[...new Set(rows.map(i=>i.plan.majorName))].slice(0,3).join('、')+(subjectCount(rows)>3?' 等':''),'rec-examples'));
      if(mode==='专业'){
        const d=currentMajor(plan).score;
        const tag=level==='待核'?'专业待核':'专业分档 '+level+' · 专业最低分 '+d+' 分';
        el.append(node('p',tag,'rf-major-band'),detail(first));
      }else{
        const {available}=majorAccess(profile,o.entries,rows.map(asEntry),conflicts,readOnlyReason);
        const label=available?'可填专业':'查看专业';
        const chosen=available&&plan.groupCode?selectedByKey.get(unitKey(asEntry(first))):undefined;
        const n=chosen?.items.some(e=>match(e))?chosen.items.length:0;
        const text=chosen&&n?(chosen.reserve?'备选':'志愿')+chosen.position+'·已选'+n:label+'('+(available||rows.length)+')';
        const toggle=button(text,()=>launch(rows,pool,toggle));
        toggle.dataset.available=String(available);
        if(n)toggle.dataset.chosen=String(n);
        toggle.className='rec-expand';
        toggle.setAttribute('aria-haspopup','dialog');
        toggle.setAttribute('aria-expanded','false');
        toggle.dataset.group=plan.groupCode||'';
        if(!reference){
          if(rows.some(i=>conflicts.has(unitKey(asEntry(i)))))el.append(node('span','计划已变更','rec-picked'));
          else if(!n&&rows.some(i=>duplicate(o.entries,asEntry(i))))el.append(node('span','已加入','rec-picked'));
        }
        el.append(toggle);
      }
      if(plan.id)el.dataset.plan=plan.id;
      return el;
    }
    let pendingRank=false;
    let deferredSources:Set<HTMLDetailsElement>|undefined;
    resultInput=new AbortController();
    const pressing=trackResultPress(list,resultInput.signal,opening=>{
      if(pendingRank)draw(true,opening);
    });
    const prior='优先去年同位次可录取';
    let historyRows:Fact[]|undefined,historyState:'idle'|'loading'|'error'|'ready'='idle';
    function previous(item:Item){
      const last=Number(year)-1;
      if(mode==='院校')return item.trend?.rows.find(row=>row.year===last)?.rank??null;
      if(!historyRows)return null;
      const row=reading(item.plan,last,historyRows);
      return row.scopeChanged||row.rankConflict?null:row.rank;
    }
    function priority(){
      status.replaceChildren();status.dataset.state='';
      if(filters.sort?.startsWith('招生人数')){
        status.textContent=mode==='院校'?'整组'+filters.sort+'，未列组号的院校按匹配计划合计。':'专业'+filters.sort+'，按单项计划排序。';
      }
      if(filters.sort?.startsWith('组线'))status.textContent=mode==='专业'?filters.sort.replace('组线','专业分'):filters.sort;
      if(filters.sort!==prior)return;
      if(!myRank){status.textContent='暂无可核对的本人位次，保留原顺序。';return}
      if(mode==='专业'&&!historyRows){
        if(!o.history){status.textContent='当前没有上年专业资料，保留原顺序。';return}
        const last=Number(year)-1;
        if(historyState==='error'){
          status.dataset.state='error';
          status.append('上年资料暂不可用，保留原顺序。',button('重新读取',()=>{
            history.retry(last);
            focusVisible(status);
            if(doc.activeElement===status)followed=status;
          }));
          return;
        }
        status.dataset.state='loading';status.textContent='正在核对上年专业位次…';
        if(historyState==='loading')return;
        const active=()=>filters.sort===prior&&mode==='专业';
        history.watch(last,status,{
          loading(){
            historyState='loading';
            if(active()&&status.dataset.state!=='loading')priority();
          },
          success(data){
            historyState='ready';historyRows=data.records;
            if(active()){
              // Leave the pressed node in the tree through pointerup and click.
              // The score rows update immediately. A new search supersedes the deferred reordering.
              if(pressing()){
                pendingRank=true;
                priority();
              }else draw(true);
              if(followed===status&&doc.activeElement===status)reveal(status);
            }
          },
          error(){
            historyState='error';
            if(active()){
              priority();
              if(followed===status&&doc.activeElement===status)reveal(status);
            }
          }
        });
        return;
      }
      status.dataset.state='done';
      status.textContent='优先展示本人位次不低于上年'+(mode==='院校'?'同口径专业组':'可比专业')+'最低位次的计划。缺少依据的排在末尾，仅供演练。';
    }
    const tier=(item:Item)=>mode==='院校'?item.band:professionalBand(conflict?null:score,currentMajor(item.plan));
    const seats=(rows:Item[])=>rows.reduce((n,i)=>n+i.plan.planCount!,0);
    function cardSeats(rows:Item[]){
      const item=rows[0]!;
      return seats(mode==='院校'&&item.plan.groupCode?byGroup.get(item)||rows:rows);
    }
    function orderCards(cards:Item[][]){
      const sort=filters.sort;
      if(!sort)return;
      if(sort==='院校名称'){
        cards.sort((a,b)=>a[0]!.plan.schoolName!.localeCompare(b[0]!.plan.schoolName!,'zh-CN'));
        return;
      }
      const values=new Map<Item[],number|null>();
      for(const group of cards){
        const item=group[0]!;
        if(sort===prior)values.set(group,rankPriority(myRank,previous(item)));
        else if(sort.startsWith('招生人数'))values.set(group,cardSeats(group));
        else{
          const row=mode==='专业'?currentMajor(item.plan):item.metrics;
          values.set(group,sort==='位次最接近'?(row.gap===null?null:Math.abs(row.gap)):row.score);
        }
      }
      cards.sort((a,b)=>orderMissingLast(values.get(a)!,values.get(b)!,!sort.endsWith('从高到低')));
    }
    // Keep focus and tab order through synchronous filtering and subsequent asynchronous re-ranking.
    const bandButtons=bands.map(value=>{
      const control=button('',()=>{if(band!==value){band=value;restart()}});
      control.dataset.band=value;
      tabs.append(control);
      return {value,control};
    });
    // A delayed rank lookup changes only order and the previous-rank line. Reuse
    // cards by Item identity within this packet, never by school name or list index.
    let visible=new Map<Item,HTMLElement>();
    function restoreResultFocus(origin:HTMLElement){
      if(signal.aborted||!count.isConnected)return;
      const target=list.contains(origin)?origin:count;
      focusVisible(target);
      if(target===origin&&doc.activeElement===origin)followed=origin;
    }
    function focusVisible(target:HTMLElement){
      target.focus({preventScroll:true});
      if(doc.activeElement===target)reveal(target);
    }
    function reveal(target:HTMLElement){
      const r=target.getBoundingClientRect();
      if([r.top+3,r.bottom-3].some(y=>!target.contains(doc.elementFromPoint(r.left+r.width/2,y)))){
        target.scrollIntoView({block:'center',behavior:'instant'});
      }
      revealSource(target);
    }
    list.addEventListener('toggle',event=>{
      if(event.target instanceof HTMLDetailsElement&&event.target.open&&followed&&event.target.contains(followed)){
        revealSource(followed);
      }
    },true);
    // Retain the ordered result set until a filter, search or rank update replaces it.
    // Paging over it must not replace open disclosures or re-register earlier history requests.
    let paging:{cards:Item[][];pool:Item[]};
    const more=button('显示更多',()=>{
      const start=limit;
      limit+=12;
      // If a disclosure holds back the new order, the click still advances
      // the currently visible order. Never consume a page without rendering it.
      const alreadyRanked=pendingRank&&draw(true);
      if(!alreadyRanked){
        const {cards,pool}=paging;
        const extra=cards.slice(start,limit).map(rows=>{
          const el=card(rows,pool);
          visible.set(rows[0]!,el);
          if(notice&&filters.anchor&&el.dataset.plan===filters.anchor)el.append(notice);
          return el;
        });
        more.before(...extra);
        if(cards.length<=limit)more.remove();
        filters.limit=limit;
        watchHistory();
        if(!reference)o.persist?.();
      }
      // A save notice may precede the cards, so count recommendation rows only.
      const heading=list.querySelectorAll<HTMLElement>(':scope > .rec-card > h3')[start];
      if(heading){
        heading.tabIndex=-1;
        heading.focus({preventScroll:true});
        heading.scrollIntoView({block:'center',behavior:'instant'});
      }
    });
    // Tab may cross cards after a dialog closes. Follow the new control, not the old opener.
    list.addEventListener('focusin',event=>{
      const target=event.target;
      if(reattaching||!(target instanceof HTMLElement))return;
      followed=notice?.contains(target)?notice:target;
      if(target.matches(':focus-visible'))reveal(target);
    });
    // Space, Enter, mouse and touch all produce click, even on an already focused summary.
    list.addEventListener('click',event=>{
      const current=doc.activeElement;
      if(current instanceof HTMLElement&&current.matches('summary,.rec-fetch button')&&
        event.target instanceof Node&&current.contains(event.target)){
        followed=current;
        reveal(current);
      }
    });
    // A second native edge jump can use the old scroll offset before the reveal is painted.
    // Handle only unmodified edge keys on disclosures, never in fields or other dialogs.
    list.addEventListener('keydown',event=>{
      if(event.defaultPrevented||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||
        !(event.target instanceof HTMLElement)||!event.target.matches('summary'))return;
      if(event.key!=='Home'&&event.key!=='End')return;
      const root=doc.scrollingElement;
      if(!root)return;
      event.preventDefault();
      root.scrollTo({top:event.key==='Home'?0:root.scrollHeight,behavior:'instant'});
    });
    function watchHistory(){
      historyObserver?.disconnect();
      if(!list.querySelector('.rec-fetch'))return;
      const observer=new MutationObserver(()=>{
        if(signal.aborted||!list.isConnected){observer.disconnect();return}
        if(!pressing()&&followed&&list.contains(followed)&&(followed===notice||followed===doc.activeElement))reveal(followed);
        if(!list.querySelector('.rec-fetch'))observer.disconnect();
      });
      historyObserver=observer;
      observer.observe(list,{childList:true,subtree:true});
    }
    // A click reaches the document just before a summary's native toggle. Other
    // sources may already be open when the ranking response finally arrives.
    function stillReading(page:Item[][],opening?:HTMLDetailsElement){
      const staying=new Set(page.map(rows=>rows[0]!));
      const waiting=new Set<HTMLDetailsElement>();
      for(const [item,el] of visible){
        if(staying.has(item))continue;
        if(opening&&el.contains(opening))waiting.add(opening);
        for(const source of el.querySelectorAll<HTMLDetailsElement>('details[open]'))waiting.add(source);
      }
      if(!waiting.size)return false;
      deferredSources=waiting;
      const message='收起来源后按上年位次更新排序。';
      status.textContent=message;
      for(const source of waiting){
        const note=node('small',message,'rec-no-score');
        source.querySelector('summary')?.after(note);
        function resume(){
          if(source.open)return;
          source.removeEventListener('toggle',resume);
          note.remove();
          waiting.delete(source);
          // A new search or explicit filter supersedes the previous readers.
          if(!waiting.size&&deferredSources===waiting&&list.contains(source)&&list.isConnected&&!signal.aborted)draw(true);
        }
        source.addEventListener('toggle',resume);
      }
      return true;
    }
    function draw(reorder=false,opening?:HTMLDetailsElement):boolean{
      pendingRank=false;
      Object.assign(filters,{mode,band,limit});
      if(!reorder)refreshToolbar();
      priority();
      compare.setAttribute('aria-pressed',String(!!filters.compare));
      const scope=scopeOf(filters),query=queryOf(filters);
      const pool=items.filter(i=>(!filters.compare||!comparable||i.trend)&&
        allows(facts.get(i)!,filters.criteria||{})&&matchesSearch(i.plan,scope,query,{
          ...(query&&scope==='院校'?{schoolTitle:groupTitle(i),caption:caption(i)}:{}),
          schoolCode:i.line?.schoolCode||'',groupCode:i.line?.groupCode||'',majorCode:codes.get(i)||''
        }));
      const labels:Record<string,string>={'冲':'冲击','稳':'稳妥','保':'保底','全部':'全部'+mode};
      const tiers=new Map(pool.map(i=>[i,tier(i)]));
      for(const {value,control} of bandButtons){
        const hits=value==='全部'?pool:pool.filter(i=>tiers.get(i)===value);
        const n=mode==='专业'?hits.length:new Set(hits.map(i=>i.plan.schoolName)).size;
        control.textContent=(labels[value]||value)+' '+n;
        control.setAttribute('aria-pressed',String(value===band));
      }
      const filtered=pool.filter(i=>band==='全部'||tiers.get(i)===band);
      count.textContent=filtered.length?'共 '+new Set(filtered.map(i=>i.plan.schoolName)).size+' 所院校 · '+subjectCount(filtered)+' 个专业 · '+filtered.length+' 条计划':'未匹配，请移除部分条件、更换关键词或分档';
      counting.textContent=mode==='专业'?'按专业计划分档，缺少本年专业分标为待核。':'各档按院校名称去重，同一院校可能有不同组别。';
      const cards=mode==='院校'?schoolCards(filtered):filtered.map(i=>[i]);
      orderCards(cards);
      const page=cards.slice(0,limit);
      if(reorder&&stillReading(page,opening))return false;
      deferredSources=undefined;
      paging={cards,pool};
      // Ranking can finish after the acknowledgement is already on screen.
      // Keep one notice for this result set, even if its card leaves the first page.
      const firstRender=!!filters.returnTo;
      const active=doc.activeElement;
      const keep=reorder&&active instanceof HTMLElement&&list.contains(active)?active:null;
      const next=new Map<Item,HTMLElement>();
      for(const rows of page){
        const item=rows[0]!;
        const existing=reorder?visible.get(item):undefined;
        if(existing)existing.querySelector(':scope > .rec-meta')!.after(priorLine(item));
        next.set(item,existing??card(rows,pool));
      }
      visible=next;
      list.replaceChildren(...visible.values());
      if(filters.returnTo){
        filters.anchor=filters.returnTo;
        notice=node('div',filters.feedback||'已保存','rec-saved');
        notice.setAttribute('role','status');
        if(o.review)notice.append(button('查看志愿表',o.review));
        delete filters.returnTo;delete filters.feedback;
      }
      if(notice){
        const row=[...list.children].find(c=>(c as HTMLElement).dataset.plan===filters.anchor);
        if(row)row.append(notice);else list.prepend(notice);
        if(firstRender){
          row?.querySelector<HTMLButtonElement>('.rec-expand')?.focus({preventScroll:true});
          followed=notice;
          notice.scrollIntoView({block:'center'});
        }
      }
      if(cards.length>limit)list.append(more);
      if(keep){
        const target=list.contains(keep)?keep:count;
        // Reattaching a node is not a new navigation action. Do not restart scroll tracking.
        reattaching=true;
        try{target.focus({preventScroll:true})}finally{reattaching=false}
        if(followed===keep)followed=target;
      }
      if(reorder&&followed&&(followed===count||list.contains(followed)))reveal(followed);
      watchHistory();
      if(!reference)o.persist?.();
      return true;
    }
    const byGroup=new Map<Item,Item[]>();
    for(const group of schoolCards(items))for(const item of group)byGroup.set(item,group);
    function match(entry:Entry){
      const hits=entry.planId&&byId.get(entry.planId);
      const found=hits&&hits.length===1?hits[0]:undefined;
      return found&&entry.schoolId&&duplicate([entry],asEntry(found))&&!changedPlan(entry,asEntry(found))?found:undefined;
    }
    function open(entry:Entry,trigger:HTMLButtonElement){
      if(signal.aborted||!entry.planId)return false;
      const hit=match(entry);
      const group=hit&&byGroup.get(hit);
      if(!group)return false;
      // A card may collect unrelated directions without a group number. A saved
      // sheet row in that case owns exactly one plan, including on reset.
      launch(hit.plan.groupCode?group:[hit],items,trigger,true);
      return true;
    }
    function restoreInterrupted(){
      const draft=o.resume;
      if(!draft||reference||readOnlyReason)return;
      const saved=draft.selection.rows,ids=new Set(saved.map(e=>e.planId));
      const rows=items.filter(i=>ids.has(i.plan.id));
      const scope=new Set(draft.scope);
      const pool=items.filter(item=>scope.has(planKey(item)));
      const unchanged=pool.length===draft.scope.length&&rows.every(item=>pool.includes(item))&&
        draft.version===packet.version&&rows.length===saved.length&&rows.every(item=>{
        const row=asEntry(item);
        return saved.some(e=>e.schoolId===row.schoolId&&e.groupCode===row.groupCode&&e.planId===row.planId&&e.planMajor===row.planMajor);
      });
      const view=host.parentElement;
      const trigger=view?.querySelector<HTMLButtonElement>('.vs-nav button[aria-current],.vs-nav button');
      if(!trigger||!unchanged||!rows.length||majorAccess(profile,o.entries,rows.map(asEntry),conflicts,'').reason){
        const warning=node('p','计划已变化，未恢复之前的专业选择。请重新核对。','rec-warning');
        warning.setAttribute('role','alert');view?.querySelector('.vs-nav')?.after(warning);
        return;
      }
      launch(rows,pool,trigger,draft.fromList,draft.selection);
    }
    if(canAdd)o.bindEditor?.(open);
    if(o.sheet){
      host.replaceChildren();
      o.sheet({open,lookup(entry){
        const item=match(entry);
        if(!item)return;
        const extra=majorFacts(item.plan);
        const full=byGroup.get(item)!;
        const subjects=subjectSummary(item.plan.groupCode?full.map(row=>row.plan):[item.plan]);
        return {item,current:currentMajor(item.plan),extra,name:groupTitle(item),...subjects,full,
          warning:[extra.notice||admissionWarning(item.plan),roundNote(item)].filter(Boolean).join(' '),sourceNote:asEntry(item).note,proof:()=>planProof(item)};
      },history,reading,historyNotes(plan,y){
        const note=comparisonSpace(plan,y);
        const masks=note?[note]:[];
        // A rank conflict can coexist with a historical name change.
        if(rowSize?.(plan,y)==='warning')masks.push(rankWarning('0000'));
        return masks;
      }});
      restoreInterrupted();
      return;
    }
    collect();
    const refreshToolbar=recommendationToolbar(tools,filters,[...facts.values()],restart,count,signal);
    const totalLine=node('div','','rec-summary-line');
    totalLine.append(count);
    if(comparable)totalLine.append(compare);
    host.append(tabs,tools,status,totalLine,list);
    draw();
    restoreInterrupted();
    if(o.restore&&filters.anchor&&!o.resume){
      const card=[...list.children].find(c=>(c as HTMLElement).dataset.plan===filters.anchor);
      const previous=card?.querySelector<HTMLButtonElement>('.rec-expand');
      if(previous){previous.focus({preventScroll:true});previous.scrollIntoView({block:'center'})}
    }
  }
  function load(year=o.profile.year){
    stopWatching();
    host.replaceChildren(node('p','正在核对分数与招生计划…'));
    o.load(year).then(packet=>show(packet,year),()=>{
      if(!signal.aborted)o.sheet?.(null);
      if(!signal.aborted)host.replaceChildren(node('p','暂时无法读取招生资料，手动填报仍可使用。'),button('重试',()=>load(year)));
    });
  }
  function dispose(){
    if(signal.aborted)return;
    stopWatching();
    controller.abort();
    for(const dialog of host.querySelectorAll('dialog')){
      if(dialog.open)dialog.close();
      dialog.remove();
    }
  }
  doc.defaultView?.addEventListener('hashchange',dispose,{once:true,signal});
  load();
  return dispose;
}
