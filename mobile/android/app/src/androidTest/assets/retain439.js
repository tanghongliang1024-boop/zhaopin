// Test APK only. The replacement APK receives a fresh same-owner session, no admissions data.
(() => {
  const person='gaojiu:admissions-profile:1', plans='gaojiu:admissions-plans:1';
  const $=selector=>document.querySelector(selector), read=key=>GaojiuChoices.getItem(key);
  const text=el=>el.innerText.replace(/\s/g,'');
  const row='.vs-main .vs-row[data-index="1"]', count=row+' .vs-expand', nav='.vs-nav button:nth-child(3)';
  const expectedGroup='26年招生2人最低分606分最低位次16047名比我位次靠前2829名等效分606分等效分差高6分';
  const missing='26年招生2人最低分—最低位次—比我位次—等效分—等效分差—';
  const check=(ok,reason)=>{if(!ok)throw Error(reason)};
  let phase, initial, previous, observation, sequence=[], trace, box;
  function watch(selector){
    trace=[];
    for(const type of ['pointerdown','pointerup','click'])$(selector).addEventListener(type,e=>{
      trace.push([e.type,e.isTrusted,e.pointerType,e.clientX,e.clientY]);
    },{capture:true,once:true});
  }
  function trusted(label){
    check(trace.length===3 && trace.every(([type,trusted,device],i)=>
      trusted && device==='touch' && type===['pointerdown','pointerup','click'][i]),label+' requires native touch');
    sequence.push([label,trace]);
  }
  async function sha(raw){
    const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw));
    return [...new Uint8Array(bytes)].map(n=>n.toString(16).padStart(2,'0')).join('');
  }
  function stored(){
    const p=read(person),b=read(plans);
    check(!!p && !!b,'missing profile or saved plan');
    const profile=JSON.parse(p),book=JSON.parse(b),sheet=book.plans[book.activeId];
    check(profile.province==='湖南' && profile.year==='2026' && profile.batch==='本科批' && profile.examType==='普通类' &&
      profile.subjects.join('/')==='物理/化学/生物' && profile.score==='600' && profile.rank==='18876','profile changed');
    const selected=Object.values(sheet.entries).filter(Boolean), first=selected[0];
    check(selected.length===1 && first.id && first.planId && first.schoolId && first.groupCode==='213' &&
      first.planMajor==='药学(中外合作办学)' && first.adjustment==='服从' && first.sheetPosition===1 && !first.reserve,
      'selection changed');
    if(previous)check(p===previous[0] && b===previous[1],'storage changed within phase');
    previous=[p,b];
    return {p,b,identity:{province:profile.province,year:profile.year,score:profile.score,rank:profile.rank,
      group:first.groupCode,major:first.planMajor,adjustment:first.adjustment,position:first.sheetPosition}};
  }
  let selection;
  const selectionEvents=[];
  const api = {
    choiceSample(begin) {
      const current=$('.md-adjust select');
      if(begin){
        check(!selection && current, 'missing or repeated native chooser');
        selection=current;
        for(const type of ['input','change'])selection.addEventListener(type,e=>{
          selectionEvents.push([type,e.isTrusted,selection.selectedIndex]);
        },{capture:true});
      }
      const r=current?.getBoundingClientRect();
      return {same:!!current && current===selection && current.isConnected,visible:!!current?.getClientRects().length,
        index:current?.selectedIndex ?? -1,options:current?[...current.options].map(o=>['','服从','不服从'].includes(o.value)?o.value:'other'):[],
        rect:r?[r.left,r.top,r.right,r.bottom]:[],events:selectionEvents};
    },
    init(mode){
      check(!phase && ['old','new'].includes(mode),'unexpected test phase');
      phase=mode;
      return true;
    },
    seed(){
      check(phase==='old' && read(person)===null && read(plans)===null,'only a fresh old installation may seed');
      GaojiuChoices.setItem(person,JSON.stringify({province:'湖南',year:'2026',examType:'普通类',batch:'本科批',
        track:'新高考选科',subjects:['物理','化学','生物'],score:'600',rank:'18876',scoreMode:'estimate'}));
      location.hash='admissions/plans';
      return true;
    },
    search(){
      check(phase==='old','search only on previous release');
      const target=$('[data-rec-search]');
      target.value='武汉大学';
      target.dispatchEvent(new Event('input',{bubbles:true}));
      return true;
    },
    group(){
      const button='.rec-expand[data-group="213"]';
      check(phase==='old' && text($(button).closest('.rec-card').querySelector('.score-year[data-level=group]'))===expectedGroup,
        'wrong recommendation metrics');
      initial=read(plans);
      watch(button);
      return true;
    },
    picker(){
      trusted('picker');
      const card=$('dialog.md-picker[open] .md-card');
      check(card.innerText.includes('药学(中外合作办学)') && card.innerText.includes('078') &&
        text(card.querySelector('.score-year[data-level=major]'))===missing && $('.md-adjust select').value==='' &&
        text($('.md-add'))==='加入志愿表' && $('.md-save').disabled,'wrong initial picker');
      watch('.md-add');
      return true;
    },
    draft(){
      trusted('add');
      check(phase==='old' && read(plans)===initial && $('.md-adjust select').value==='服从' &&
        text($('.md-save'))==='保存志愿' && !$('.md-save').disabled,'wrong draft');
      watch('.md-save');
      return true;
    },
    capture(stage){
      check(stage==='start' || stage==='end','invalid capture stage');
      if(stage==='start' && phase==='old'){
        trusted('save');
        check(!$('.md-picker[open]') && text($('.rec-saved button'))==='查看志愿表','old save receipt missing');
      }
      if(stage==='start' && phase==='new')check(!location.hash.startsWith('#admissions'),'candidate already opened admissions');
      const {p,b,identity}=stored();
      observation=null;
      Promise.all([sha(p),sha(b)]).then(([profile,plans])=>{
        observation={stage,profile,plans,identity,sequence};
      }).catch(()=>{observation={error:'hash computation failed'}});
      return true;
    },
    ready:()=>!!observation,
    take(){
      check(observation && !observation.error,'missing digest');
      const value=observation;
      observation=null;
      sequence=[];
      return value;
    },
    reopen(){
      check(phase==='new' && previous,'read previous saved bytes before any navigation');
      stored();
      location.hash='admissions/plans';
      return true;
    },
    tab(){
      stored();
      check(text($(nav))==='志愿表(1)','missing saved tab');
      watch(nav);
      return true;
    },
    first(){
      trusted('tab');
      stored();
      const btn=$(count),r=btn.getBoundingClientRect(),x=(r.left+r.right)/2,y=(r.top+r.bottom)/2;
      const header=$('.vs-nav').getBoundingClientRect().bottom,footer=$('.gj-bottom-nav'),limit=footer.getBoundingClientRect().top;
      const hit=[r.top+2,y,r.bottom-2].map(py=>btn.contains(document.elementFromPoint(x,py)));
      const title=text($('.vs-title p')),capacity=text($('.vs-capacity')),facts=text($(row+' .vs-school .vs-facts'));
      const adjust=text($(row+' .vs-adjust'));
      check(location.hash==='#admissions/plans?view=sheet' && $('.vs-switcher input:checked').value==='精简模式' &&
        document.querySelectorAll('.vs-main .vs-row').length===45 && document.querySelectorAll('.vs-reserve .vs-row').length===10 &&
        $(row).innerText.includes('武汉大学中外合作 [213组]') && title==='湖南2026年普通类本科批物理/化学/生物600分位次18876' &&
        capacity==='1/45已填/可填' && facts==='26年招生2人院校代码4201选科要求化' && adjust==='专业服从：服从','wrong compact sheet');
      check(text(btn)==='已填专业1' && btn.getAttribute('aria-expanded')==='false' && getComputedStyle(footer).position==='fixed' &&
        hit.every(Boolean) && r.top>=header-.5 && r.bottom<=limit+.5 && limit<innerHeight && y<limit,'obstructed initial expansion');
      box={width:innerWidth,height:innerHeight,x,y,top:r.top,bottom:r.bottom,header,limit,hit};
      watch(count);
      return {box,title,capacity,facts,adjust};
    },
    opened(){
      trusted('expand');
      const slots=document.querySelectorAll(row+' .vs-major'),first=text(slots[0]);
      check(trace.every(e=>Math.abs(e[3]-box.x)<2 && Math.abs(e[4]-box.y)<2) && $(count).getAttribute('aria-expanded')==='true' &&
        slots.length===6 && /药学\(中外合作办学\).*26年招生2人专业代码078学费\/学制80000.*\/4年/.test(first),'wrong direct expansion');
      stored();
      watch('.vs-switcher label:nth-child(2) input');
      return true;
    },
    details(){
      trusted('detail');
      const group=text($(row+' .vs-school .vs-year')),major=text($(row+' .vs-major .vs-year'));
      check(group===expectedGroup && major===missing,'group and major scores differ');
      watch('.vs-switcher label:nth-child(3) input');
      return {group,major};
    },
    grid(){
      trusted('grid');
      const cols=[...document.querySelectorAll('.vs-main th')].map(text);
      const rows=document.querySelectorAll('.vs-main tbody tr'), cells=[...rows[0].cells].map(text);
      check(cols.length===13 && rows.length===6 && cells.length===13 && !cells.slice(10).some(c=>/606|16047/.test(c)),
        'bad grid shape or inherited group score');
      stored();
      return {cols,cells,slots:rows.length};
    }
  };
  window.__retain439=Object.fromEntries(Object.entries(api).map(([name,fn])=>[name,(...args)=>{
    try{return fn(...args)}catch(error){return {error:error.message}}
  }]));
  return true;
})()
