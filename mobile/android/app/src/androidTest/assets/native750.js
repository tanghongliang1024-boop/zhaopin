// Instrumentation APK only. Read geometry at the trusted resize; never scroll the sheet.
(() => {
  const $ = s => document.querySelector(s), text = e => e.innerText.replace(/\s/g, '');
  const row = '.vs-main .vs-row[data-index="1"]', count = row + ' .vs-expand';
  const book = () => GaojiuChoices.getItem('gaojiu:admissions-plans:1');
  const check = (ok, message) => { if (!ok) throw Error(message); };
  let spec, initial, resize, trace, tap, page;
  const upstream=[];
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
  function dimensions(expected) {
    const vv = visualViewport;
    check(innerWidth === expected[0] && innerHeight === expected[1] && devicePixelRatio === 1 &&
      Math.abs(vv.width-innerWidth) < .5 && Math.abs(vv.height-innerHeight) < .5 && vv.scale === 1,
      'wrong viewport ' + [innerWidth,innerHeight,devicePixelRatio,vv.width,vv.height,vv.scale]);
  }
  function inspect(stage, raw) {
    const before = stage === 'before';
    dimensions(before ? spec.from : spec.to);
    if (before) trusted('sheet entrance');
    if (stage === 'after') check(page === document && resize?.[2] === true, 'missing trusted resize on same page');
    if (stage === 'reload') check(performance.getEntriesByType('navigation')[0]?.type === 'reload', 'missing reload');
    check(location.hash === '#admissions/plans?view=sheet' && saved() === raw, 'route or saved bytes changed');
    check(document.querySelectorAll('.vs-main .vs-row').length === 45 && document.querySelectorAll('.vs-reserve .vs-row').length === 10 &&
      $(row).innerText.includes('武汉大学中外合作 [213组]') && $('.vs-switcher input:checked').value === '精简模式', 'wrong sheet');
    const button = $(count), r = button.getBoundingClientRect(), x=(r.left+r.right)/2, y=(r.top+r.bottom)/2;
    const nav = $('.gj-bottom-nav'), bottom = nav?.getBoundingClientRect();
    check(bottom?.height > 0 && getComputedStyle(nav).position === 'fixed', 'no fixed bottom navigation');
    const limit = bottom.top, header = $('.vs-nav').getBoundingClientRect().bottom;
    const hit = [r.top+2, y, r.bottom-2].map(h => button.contains(document.elementFromPoint(x,h)));
    const result = {stage,css:[innerWidth,innerHeight,devicePixelRatio],resize:resize || null,header,limit,
      xy:[x,y],edges:[r.top,r.bottom],hit,scroll:scrollY,choice:spec.choice};
    if(before) result.upstream=upstream;
    const ensure = (ok, message) => check(ok, message+' '+JSON.stringify(result));
    ensure(button.getAttribute('aria-expanded') === 'false' && text(button) === '已填专业1', 'wrong first action');
    ensure(hit.every(Boolean) && r.left >= 0 && r.right <= innerWidth+.5 && r.top >= header-.5 &&
      r.bottom <= limit+.5 && y < limit, 'covered first action');
    const visible = e => {
      const b=e.getBoundingClientRect();
      return b.width>0 && b.height>0 && b.left>=0 && b.right<=innerWidth+.5 && b.top>=header-.5 && b.bottom<=limit+.5;
    };
    const labels=$('.vs-labels'), profile=$('.vs-title p'), capacity=$('.vs-capacity');
    result.risk=labels.textContent.replace(/\s/g,'');
    result.profile=visible(profile);
    result.capacity=visible(capacity);
    ensure(result.risk==='冲1组100%稳0组0%保0组0%' && (innerWidth<560 || visible(labels)), 'risk distribution clipped');
    ensure(/湖南.*2026.*600.*18876/.test(text(profile)) && text(capacity)==='1/45已填/可填', 'wrong profile/count');
    if (innerWidth>=640 && innerHeight>=360) ensure(result.profile && result.capacity, 'profile or count clipped');
    for(const sel of ['.vs-title p','.vs-capacity','.vs-bar','.vs-labels','.vs-tip','.vs-warning']){
      const box=$(sel).getBoundingClientRect();
      ensure(box.height>0 && (box.top>=header-.5 || box.bottom<=header+.5), 'tab clips '+sel);
    }
    ensure(/填报提醒.*主表.*专业组.*分档.*演练.*专业限制.*调剂意愿.*考试院.*正式填报/.test(text($('.vs-tip'))) &&
      /重要提示.*中外合作/.test(text($('.vs-warning'))), 'missing reminder');
    const info=$(row+' .vs-school'), choice=info.querySelector('.vs-adjust'), facts=[...info.querySelectorAll('.vs-facts span')];
    ensure(facts.length===3 && (choice?.textContent || '')===(spec.choice?'专业服从：'+spec.choice:''), 'wrong adjustment');
    for(const item of choice ? [...facts,choice] : facts) {
      const box=item.getBoundingClientRect();
      ensure(visible(item) && item.contains(document.elementFromPoint((box.left+box.right)/2,(box.top+box.bottom)/2)), 'clipped group details');
      if(choice && item!==choice){
        const q=choice.getBoundingClientRect();
        ensure(box.right<=q.left || q.right<=box.left || box.bottom<=q.top || q.bottom<=box.top,'overlapping adjustment');
      }
    }
    tap=result;
    if(!before) watch(count);
    return result;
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
    configure(id) {
      check(/^(?:[pdu][012]|e[0123])$/.test(id),'unknown case');
      const n=Number(id[1]),edge=[560,567,568,569][n];
      const [from,to]=({p:[[320,568],[568,320]], d:[[640,360],[640,320]], u:[[640,320],[640,360]], e:[[edge,360],[edge,320]]})[id[0]];
      const choice=id[0]==='e'?(n?'不服从':'服从'):['','服从','不服从'][n];
      spec={id,from,to,choice,link:n%2?'.rec-saved button':'.vs-nav button:nth-child(3)'};
      return spec;
    },
    profile() {
      dimensions(spec.from);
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
    arm() {
      page=document; resize=null;
      const onResize=e=>{
        if(!e.isTrusted || innerWidth!==spec.to[0] || innerHeight!==spec.to[1])return;
        resize=[innerWidth,innerHeight,e.isTrusted];
        removeEventListener('resize',onResize);
      };
      addEventListener('resize',onResize);
      return true;
    },
    resized:()=>!!resize,
    inspect,
    expanded(raw) {
      trusted('expand');
      dimensions(spec.to);
      check(trace.every(e=>Math.abs(e[3]-tap.xy[0])<2 && Math.abs(e[4]-tap.xy[1])<2) &&
        $(count).getAttribute('aria-expanded')==='true' && document.querySelectorAll(row+' .vs-major').length===6 &&
        /药学.*中外合作办学.*078.*80000/.test(text($(row+' .vs-major'))) && location.hash==='#admissions/plans?view=sheet' &&
        saved()===raw,'incorrect center, expansion or saved bytes');
      return {events:trace,slots:6,code:'078',unchanged:true};
    }
  };
  window.__native750=Object.fromEntries(Object.entries(api).map(([key,fn])=>[key,(...args)=>{
    try{return fn(...args)}catch(e){return {error:e.message}}
  }]));
  return true;
})()
