// Instrumentation APK only. Read geometry at the trusted resize; never scroll the sheet.
(() => {
  const $ = s => document.querySelector(s), text = e => e.innerText.replace(/\s/g, '');
  const row = '.vs-main .vs-row[data-index="1"]', count = row + ' .vs-expand';
  const book = () => GaojiuChoices.getItem('gaojiu:admissions-plans:1');
  const check = (ok, message) => { if (!ok) throw Error(message); };
  let spec,initial,trace,tap,page,step=0,input=0,resize=null;
  const upstream=[];
  function dimensions(expected) {
    const vv=visualViewport;
    check(innerWidth===expected[0] && innerHeight===expected[1] && devicePixelRatio===spec.scale &&
      vv.width===innerWidth && vv.height===innerHeight && vv.scale===1,
      'wrong viewport '+[innerWidth,innerHeight,devicePixelRatio,vv.width,vv.height,vv.scale]);
  }
  const eventKeys=['pointerdown','pointerup','touchstart','touchend','click','wheel','keydown'];
  const interrupted=()=>{input++};
  function inspect(stage,raw){
    const before=stage==='before', reload=stage==='reload', last=spec.sizes.length-1;
    if(before){
      trusted('sheet entrance');
      check(!page && !step && !resize,'not a fresh approach');
      page=document;
      for(const key of eventKeys)document.addEventListener(key,interrupted,{capture:true,passive:true});
    }else if(reload){
      check(!page && !step && !resize && performance.getEntriesByType('navigation')[0]?.type==='reload','no fresh reload');
      step=last;
      page=document;
    }else{
      check(step>0 && stage===(step===last?'after':'via'+step) && resize?.[3]===true,'unexpected resize step');
    }
    dimensions(spec.sizes[step]);
    check(page===document && !input && location.hash==='#admissions/plans?view=sheet' && saved()===raw,
      'route, document, input or saved bytes diverged');
    const button=$(count),nav=$('.gj-bottom-nav'),bottom=nav?.getBoundingClientRect();
    const fixed=!!(bottom?.height && getComputedStyle(nav).position==='fixed');
    const limit=fixed?bottom.top:innerHeight,header=$('.vs-nav').getBoundingClientRect().bottom;
    check(fixed===(innerWidth<=760) && (fixed || !bottom?.height),'unexpected bottom navigation');
    check(document.querySelectorAll('.vs-main .vs-row').length===45 && document.querySelectorAll('.vs-reserve .vs-row').length===10 &&
      $(row).innerText.includes('武汉大学中外合作 [213组]') && $('.vs-switcher input:checked').value==='精简模式','wrong sheet');
    check(button.getAttribute('aria-expanded')==='false' && text(button)==='已填专业1','unexpected first action');
    const sample=el=>{
      const {left:l,top:t,right:r,bottom:b}=el.getBoundingClientRect();
      return [l,t,r,b,...[t+2,(t+b)/2,b-2].map(y=>el.contains(document.elementFromPoint((l+r)/2,y)))];
    };
    const profile=$('.vs-title p'),capacity=$('.vs-capacity'),labels=$('.vs-labels');
    const result={stage,css:[innerWidth,innerHeight,devicePixelRatio],visual:[visualViewport.width,visualViewport.height,visualViewport.scale],
      resize,header,limit,fixed,scroll:scrollY,input,aligning:$('.vs-sheet').classList.contains('vs-aligning'),summary:sample(profile),capacity:sample(capacity),button:sample(button),
      risk:labels.textContent.replace(/\s/g,''),profile:text(profile),filled:text(capacity),
      saved:true,same:page===document,entry:spec.entry,reloaded:reload};
    if(before)result.upstream=upstream;
    const ensure=(ok,m)=>check(ok,m+' '+JSON.stringify(result));
    const visible=([l,t,r,b,...points])=>l>=0 && t>=header-.5 && r<=innerWidth+.5 && b<=limit+.5 && r>l && b>t+4 && points.every(Boolean);
    ensure(visible(result.summary) && visible(result.capacity) && visible(result.button),'clipped or covered');
    ensure(result.profile==='湖南2026年普通类本科批物理/化学/生物600分位次18876' && result.filled==='1/45已填/可填','wrong profile or capacity');
    ensure(result.risk==='冲1组100%稳0组0%保0组0%' && visibleBounds(labels),'clipped risk');
    function visibleBounds(item){
      const box=item.getBoundingClientRect();
      return box.width>0 && box.height>0 && box.left>=0 && box.right<=innerWidth+.5 && box.top>=header-.5 && box.bottom<=limit+.5;
    }
    for(const sel of ['.vs-bar','.vs-labels','.vs-tip','.vs-warning'])ensure(visibleBounds($(sel)),'clipped '+sel);
    ensure(/填报提醒.*主表.*专业组.*分档.*演练.*专业限制.*调剂意愿.*考试院.*正式填报/.test(text($('.vs-tip'))) &&
      /重要提示.*中外合作/.test(text($('.vs-warning'))),'missing reminder');
    const info=$(row+' .vs-school'),facts=info.querySelectorAll('.vs-facts span');
    ensure(!info.querySelector('.vs-adjust') && facts.length===3,'unexpected adjustment or incomplete details');
    for(const f of facts){
      const r=f.getBoundingClientRect();
      ensure(visibleBounds(f) && f.contains(document.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2)),'hidden group detail');
    }
    if(step===last){
      for(const key of eventKeys)document.removeEventListener(key,interrupted,true);
      const [l,t,r,b]=result.button;
      tap={xy:[(l+r)/2,(t+b)/2]};
      watch(count);
    }
    return result;
  }
  function watch(selector) {
    const element = $(selector);
    trace = [];
    for (const name of ['pointerdown', 'pointerup', 'click']) {
      element.addEventListener(name, e => trace.push([name, e.isTrusted, e.pointerType, e.clientX, e.clientY]), {capture:true, once:true});
    }
  }
  function trusted(label) {
    check(trace.length === 3 && trace.every(([type, real, pointer], i) =>
      type === ['pointerdown','pointerup','click'][i] && real && pointer === 'touch'),
      label + ' touch ' + JSON.stringify(trace));
    if(label!=='expand') upstream.push([label,trace]);
  }
  function saved() {
    const raw = book(), data = JSON.parse(raw), items = Object.values(data.plans[data.activeId].entries).filter(Boolean);
    const item = items[0];
    check(items.length === 1 && item.id && item.groupCode === '213' && item.planMajor === '药学(中外合作办学)' &&
      (item.adjustment || '') === spec.choice, 'wrong saved major or adjustment');
    return raw;
  }
  const api={
    configure(id){
      check(/^(?:[wz][0-3]|z4)$/.test(id) && !spec,'unexpected trial');
      const slot=Number(id[1]), zoom=id[0]==='z', entry=slot%2?'receipt':'nav';
      const a=[1024,768],b=[1280,820];
      const sizes=([[a,b],[b,a],[[1040,768],[zoom?1044:1041,768],[1040,768]],[[zoom?764:761,768],[760,768]],
        [a,b,[640,360],[820,360],[812,360],[1044,360],[1040,360],[1024,360]]])[slot];
      sizes.push([640,360]);
      spec={id,sizes,choice:'',entry,scale:zoom?1.25:1,
        link:entry==='receipt'?'.rec-saved button':'.vs-nav button:nth-child(3)'};
      return spec;
    },
    profile() {
      dimensions(spec.sizes[0]);
      GaojiuChoices.setItem('gaojiu:admissions-profile:1', JSON.stringify({province:'湖南',year:'2026',examType:'普通类',
        batch:'本科批',track:'新高考选科',subjects:['物理','化学','生物'],score:'600',rank:'18876',scoreMode:'estimate'}));
      location.hash='admissions/plans';
      return true;
    },
    search() {
      const q=$('[data-rec-search]'); q.value='武汉大学'; q.dispatchEvent(new Event('input',{bubbles:true}));
      return true;
    },
    group() {
      const open='.rec-expand[data-group="213"]';
      check(text($(open).closest('.rec-card').querySelector('.score-year[data-level=group]'))===
        '26年招生2人最低分606分最低位次16047名比我位次靠前2829名等效分606分等效分差高6分','wrong WHU 213 metrics');
      watch(open);
      initial=book();
      return true;
    },
    major() {
      trusted('open 213');
      const card=$('dialog.md-picker[open] .md-card');
      check(card.innerText.includes('药学(中外合作办学)') && card.innerText.includes('078') && $('.md-save').disabled &&
        text(card.querySelector('.score-year[data-level=major]'))==='26年招生2人最低分—最低位次—比我位次—等效分—等效分差—' &&
        $('.md-adjust select').value==='' && text($('.md-add'))==='加入志愿表', 'wrong 078 picker');
      watch('.md-add');
      return true;
    },
    draft() {
      trusted('add');
      check(book()===initial && $('.md-adjust select').value===spec.choice && text($('.md-save'))==='保存志愿' && !$('.md-save').disabled,
        'draft persisted early or wrong adjustment');
      watch('.md-save');
      return true;
    },
    saved() {
      trusted('save');
      check(!$('.md-picker[open]') && text($('.rec-saved button'))==='查看志愿表' && text($('.vs-nav button:nth-child(3)'))==='志愿表(1)', 'wrong receipt');
      watch(spec.link);
      return saved();
    },
    arm(index,raw){
      check(index===step+1 && index<spec.sizes.length && page===document && !input && saved()===raw,'unexpected transition');
      dimensions(spec.sizes[step]);
      step=index;resize=null;
      const [w,h]=spec.sizes[index];
      const done=e=>{
        if(!e.isTrusted || innerWidth!==w || innerHeight!==h)return;
        resize=[innerWidth,innerHeight,devicePixelRatio,e.isTrusted];
        removeEventListener('resize',done);
      };
      addEventListener('resize',done);
      return true;
    },
    resized:()=>!!resize,
    inspect,
    expanded(raw) {
      trusted('expand');
      dimensions(spec.sizes.at(-1));
      check(trace.every(e=>Math.abs(e[3]-tap.xy[0])<2 && Math.abs(e[4]-tap.xy[1])<2) &&
        $(count).getAttribute('aria-expanded')==='true' && document.querySelectorAll(row+' .vs-major').length===6 &&
        /药学.*中外合作办学.*078.*80000/.test(text($(row+' .vs-major'))) && location.hash==='#admissions/plans?view=sheet' &&
        saved()===raw,'incorrect center, expansion or saved bytes');
      return {events:trace,slots:6,code:'078',unchanged:true};
    }
  };
  window.__tablet770=Object.fromEntries(Object.entries(api).map(([key,fn])=>[key,(...args)=>{
    try{return fn(...args)}catch(e){return {error:e.message}}
  }]));
  return true;
})()
