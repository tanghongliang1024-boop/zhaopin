(() => {
  'use strict';
  const root = document.getElementById('admissionsApp');
  if (!root) return;
  const keys = {profile:'gaojiu:admissions-profile:1',plans:'gaojiu:admissions-plans:1',favorites:'gaojiu:admissions-favorites:1'};
  const provinces = '北京 天津 河北 山西 内蒙古 辽宁 吉林 黑龙江 上海 江苏 浙江 安徽 福建 江西 山东 河南 湖北 湖南 广东 广西 海南 重庆 四川 贵州 云南 西藏 陕西 甘肃 青海 宁夏 新疆'.split(' ');
  const subjects = ['物理','历史','化学','生物','思想政治','地理','技术'];
  const gradeOptions = () => GaojiuExamYears.examYearChoices(Date.now());
  const validYear = year => (typeof year==='string'||typeof year==='number') && gradeOptions().some(([value])=>value===String(year));
  const ui = {query:'',province:'',category:'',level:'',page:1,onlyFavorites:false,route:'',notice:'',error:false,pickSchool:'',pickMajor:'',planId:'',drafts:new Map()};
  const facts = () => window.GaojiuAdmissionsFacts;
  const dataLink = (school='',label='查询已收录招生数据',cls='ad-secondary') => '<a class="'+cls+'" href="'+esc(facts()?.linkFor(getProfile(),school)||'#admissions/data')+'">'+esc(label)+'</a>';
  const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const clean = (value,limit=120) => String(value ?? '').trim().slice(0,limit);
  const data = () => window.GaojiuAdmissionsData || window.GaojiuAdmissionsPreview || {schools:[],majors:[],provinceSources:[]};
  const read = (key,fallback) => {try {const v=JSON.parse(window.GaojiuChoices.getItem(key));return v && typeof v==='object' && !Array.isArray(v)?v:fallback;} catch {return fallback;}};
  const getProfile = () => read(keys.profile,{});
  const plansState = () => read(keys.plans,{plans:{},activeId:''});
  const favorites = () => read(keys.favorites,{schools:{},majors:{}});
  const values = obj => Object.values(obj || {}).filter(v=>v && typeof v==='object' && !Array.isArray(v));
  const plans = () => values(plansState().plans).filter(p=>typeof p.id==='string' && provinces.includes(p.province) && validYear(p.year));
  const entries = plan => values(plan?.entries).sort((a,b)=>(Number(a.order)||0)-(Number(b.order)||0)||String(a.id).localeCompare(String(b.id)));
  const schoolById = id => (data().schools||[]).find(s=>s.id===id);
  const majorTitle = m => m.name+'（'+m.levelLabel+' · '+m.code+'）';
  const majorById = id => (data().majors||[]).find(m=>m.id===id);
  const routeInfo = () => {const [path,query]=location.hash.slice(1).split('?');return {path:path||'admissions',query:new URLSearchParams(query)};};
  const safeUrl = value => {try {const url=new URL(value);return url.protocol==='https:' || url.protocol==='http:'?url.href:'';}catch{return '';}};
  const external = (url,label,cls='ad-link') => safeUrl(url)?'<a class="'+cls+'" href="'+esc(safeUrl(url))+'" target="_blank" rel="noopener noreferrer">'+esc(label)+'</a>':'';
  const link = (path,label,cls='ad-secondary') => '<a class="'+cls+'" href="#admissions'+path+'">'+esc(label)+'</a>';
  const option = (value,label,current) => '<option value="'+esc(value)+'"'+(String(value)===String(current)?' selected':'')+'>'+esc(label)+'</option>';
  const source = item => '<p class="ad-source">基础资料来源 '+external(item.sourceUrl,item.sourceTitle||'官方目录')+' · '+esc(item.sourceYear||'年份待核验')+' 年'+(item.verifiedAt?' · 核验 '+esc(item.verifiedAt):'')+(item.sourceYearNote?'<br>'+esc(item.sourceYearNote):'')+'</p>';
  const validProfile = p => provinces.includes(p.province) && validYear(p.year);
  function save(key,value,message) {
    try {
      window.GaojiuChoices.setItem(key,JSON.stringify(value));
      ui.notice=message || '已保存。';ui.error=false;
      ui.receipt={key,text:ui.notice};
      document.dispatchEvent(new CustomEvent('gaojiu:admissions-changed'));
      return true;
    } catch (e) {
      const conflict=e?.code==='choice-conflict';
      ui.notice=conflict?'请先核对两个版本再保存。':'保存未完成，请检查浏览器存储空间或稍后重试。';
      ui.receipt=conflict?{key,text:ui.notice}:null;
      ui.error=true;return false;
    }
  }
  function summary() {
    const f=favorites();
    return {profile:getProfile(),planCount:plans().length,favoriteCount:Object.values(f.schools||{}).filter(Boolean).length+Object.values(f.majors||{}).filter(Boolean).length};
  }
  function status() {
    const text=window.GaojiuChoices?.describe?.()||'资料保存在当前浏览器。';
    return '<div class="ad-status'+(ui.error?' ad-error':'')+'" role="'+(ui.error?'alert':'status')+'"><span>'+esc(ui.notice)+'</span><small data-ad-sync>'+esc(text)+'</small></div>';
  }
  // Keep a cross-year estimate out of the saved rank used for same-year recommendations.
  function rankSummary(p,empty=''){
    if(p.rank&&!p.autoRankYear)return '位次 '+esc(p.rank);
    if(p.scoreMode==='official'||!p.score||p.examType==='艺术类'||!GaojiuExamYears.grouped(p.province,p.track))return esc(empty);
    return '<span data-score-rank>正在查询位次…</span>';
  }
  function showSavedRank(p){
    const labels=root.querySelectorAll('[data-score-rank]');
    if(!labels.length||!facts())return;
    return GaojiuExamYears.scoreRank(p,facts(),Date.now()).then(result=>{
      const text=result?.range?result.year+' 年参考位次 '+result.range[1]+' 名':'暂无精确位次';
      for(const label of labels)if(label.isConnected)label.textContent=text;
      return result;
    }).catch(()=>{
      for(const label of labels)if(label.isConnected)label.textContent='参考位次暂不可用';
      return 'unavailable';
    });
  }
  function profileCard(compact=false) {
    const p=getProfile(), parts=[p.province?'生源省份 '+p.province:'尚未设置生源省份',p.year?p.year+' 年高考':''];
    const selection=Array.isArray(p.subjects)?p.subjects.join(' / '):'';
    if(compact){
      const score=p.score?esc(p.score)+' 分':'分数待填',status=p.scoreMode==='official'?'正式成绩':p.scoreMode==='estimate'?'估分演练':'';
      const profile=[esc(p.province)+' '+esc(p.year)+' 年高考',esc(selection.replaceAll(' / ','/')),status].filter(Boolean).join(' · ');
      return '<section class="ad-profile ad-simulation rec-profile"><div><h1>模拟志愿填报</h1><p>'+profile+'</p><strong>'+score+' · '+rankSummary(p,'位次待填')+'</strong></div>'+link('/profile','修改高考信息')+'</section>';
    }
    return '<section class="ad-profile"><div><span class="ad-eyebrow">从专业选择开始规划未来</span><h1>高考志愿</h1><p>'+esc(parts.filter(Boolean).join(' · '))+'</p><p class="ad-muted">'+([esc(p.track),esc(selection),p.score?esc(p.score)+' 分':'',rankSummary(p),p.scoreMode==='official'?'正式成绩':p.scoreMode==='estimate'?'估分演练':''].filter(Boolean).join(' · ')||'填写选科与成绩，整理自己的院校和专业意向。')+'</p></div>'+link('/profile',validProfile(p)?'修改高考信息':'填写高考信息')+'</section>';
  }
  function nav(path) {
    return '<nav class="ad-nav" aria-label="高考志愿导航">'+[['','志愿首页'],['/data','数据查询'],['/schools','查大学'],['/majors','查专业'],['/plans','模拟填报'],['/profile','高考信息']].map(([route,label])=>'<a href="#admissions'+route+'"'+(path==='admissions'+route || (route==='/schools'&&path==='admissions/school') || (route==='/majors'&&path==='admissions/major')?' aria-current="page"':'')+'>'+label+'</a>').join('')+'</nav>';
  }
  function officialSources() {
    const p=getProfile(), all=data().provinceSources||[], local=all.filter(s=>s.province===p.province);
    return '<section class="ad-panel"><h2>招生计划与填报日程</h2><p class="ad-muted">查询'+esc(p.province||'生源省份')+'已收录的招生记录，核对年份与批次。'+esc(p.year||'报考当年')+' 年的正式计划与填报日程以官方发布为准。</p><div class="ad-actions">'+dataLink()+'</div>'+(!local.length?'<p class="ad-source">'+(p.province?'该省考试院入口尚未收录，可从阳光高考平台查找省级招生信息。':'先填写生源省份，查看已收录的省级官方入口。')+'</p>':'')+'<div class="ad-source-links">'+local.map(s=>external(s.url,s.name)).join('')+external('https://gaokao.chsi.com.cn/','阳光高考官方平台')+'</div></section>';
  }
  function aside() {
    const count=plans().length;
    return '<aside class="ad-side"><section class="ad-panel"><h2>我的志愿草稿</h2><p class="ad-count">'+count+' <span>个方案</span></p><p class="ad-muted">按生源省份与高考年份分别保存。</p>'+link('/plans','管理志愿方案','ad-primary')+'</section>'+officialSources()+'<section class="ad-panel"><h2>先了解专业，再看职业</h2><p class="ad-muted">参考真实招聘岗位的专业和学历要求，了解不同方向的准备路径。</p>'+link('/majors','查看专业与岗位','ad-link')+'</section></aside>';
  }
  function favoriteButton(type,id) {
    const active=!!favorites()[type]?.[id];
    return '<button type="button" class="ad-favorite" data-ad-favorite="'+type+'" data-id="'+esc(id)+'" aria-pressed="'+active+'">'+(active?'已收藏':'收藏')+'</button>';
  }
  function schoolCard(s) {
    return '<article class="ad-panel ad-school-card"><div class="ad-card-head"><div><p class="ad-eyebrow">'+esc(s.province)+' · '+esc(s.city)+'</p><h3><a href="#admissions/school?id='+encodeURIComponent(s.id)+'">'+esc(s.name)+'</a></h3></div>'+favoriteButton('schools',s.id)+'</div><p class="ad-muted">'+esc(s.level||'本科')+' · 院校基础目录</p><div class="ad-data-note">按生源省份、年份核对招生记录</div><div class="ad-actions">'+link('/school?id='+encodeURIComponent(s.id),'查看院校')+'<button class="ad-link" type="button" data-ad-school="'+esc(s.id)+'">加入意向草稿</button></div></article>';
  }
  function majorCard(m) {
    return '<article class="ad-panel"><div class="ad-card-head"><div><p class="ad-eyebrow">'+esc(m.levelLabel)+' · '+esc(m.category||'专业')+(m.code?' · '+esc(m.code):'')+'</p><h3><a href="#admissions/major?id='+encodeURIComponent(m.id)+'">'+esc(m.name)+'</a></h3></div>'+favoriteButton('majors',m.id)+'</div><p class="ad-muted">'+esc(m.description)+'</p><div class="ad-actions">'+link('/major?id='+encodeURIComponent(m.id),'专业详情')+'<a class="ad-link" href="#positions?major='+encodeURIComponent((m.keywords||[])[0]||m.name)+'">查看相关岗位</a></div></article>';
  }
  function home() {
    const {schools,majors,schoolCount,majorCount}=data();
    return '<div class="ad-layout"><div class="ad-stack">'+(facts()?.summaryShell()||'')+'<section class="ad-panel ad-start"><h2>先填写高考信息，再整理志愿方案</h2><p>把意向院校和专业放进草稿，逐项核验当年招生条件。</p><div class="ad-tools">'+[['/schools','查大学','浏览院校与官方招生网'],['/majors','查专业','了解方向与真实岗位'],['/plans','模拟志愿填报','添加、排序与导出草表']].map(([route,label,desc])=>link(route,label+' · '+desc,'ad-tool')).join('')+'</div></section><section><div class="ad-section-heading"><h2>院校基础目录</h2>'+link('/schools','查看全部','ad-link')+'</div><div class="ad-grid">'+schools.slice(0,4).map(schoolCard).join('')+'</div></section><section class="ad-panel"><h2>数据覆盖情况</h2><p>已收录 '+(schoolCount??schools.length)+' 所院校、'+(majorCount??majors.length)+' 个专业的基础资料与官方入口。</p><p class="ad-muted">院校与专业基础目录用于检索与整理意向。招生数据按省份、年份和类型分开收录，具体范围见数据查询页；缺失字段显示“未提供”，暂不提供冲稳保判断或录取概率。</p></section></div>'+aside()+'</div>';
  }
  function directory(type) {
    const school=type==='schools', title=school?'查大学':'查专业';
    const select=school?'<label for="ad-region-filter">院校所在地<select id="ad-region-filter">'+option('','全部所在地',ui.province)+provinces.map(p=>option(p,p,ui.province)).join('')+'</select></label>':'<label for="ad-level-filter">专业层次<select id="ad-level-filter">'+[['','全部层次'],['bachelor','普通本科'],['vocational-bachelor','职业本科'],['college','高职专科']].map(([value,label])=>option(value,label,ui.level)).join('')+'</select></label><label for="ad-category-filter">专业类别<select id="ad-category-filter">'+option('','全部类别',ui.category)+[...new Set((data().majors||[]).map(m=>m.category).filter(Boolean))].map(c=>option(c,c,ui.category)).join('')+'</select></label>';
    return '<div class="ad-layout"><div class="ad-stack"><section class="ad-panel"><h2>'+title+'</h2><div class="ad-filters"><label for="ad-search">搜索'+(school?'院校名称或城市':'专业名称或方向')+'<input id="ad-search" type="search" value="'+esc(ui.query)+'" placeholder="'+(school?'例如 湖南大学、武汉':'例如 电气、计算机')+'"></label>'+select+'</div><label class="ad-check"><input id="ad-favorites-filter" type="checkbox"'+(ui.onlyFavorites?' checked':'')+'>仅看我的收藏</label><p class="ad-muted">基础目录不代表该院校或专业在你的生源省份当年有招生名额。</p></section><p id="ad-result-count" class="ad-muted" aria-live="polite"></p><div id="ad-directory-results" class="ad-grid"></div><div id="ad-directory-pages"></div></div>'+aside()+'</div>';
  }
  function renderResults(type) {
    const container=root.querySelector('#ad-directory-results');if(!container)return;
    const f=favorites()[type]||{}, query=ui.query.trim().toLowerCase();
    const items=(data()[type]||[]).filter(item=>{
      const hay=[item.name,item.city,item.province,item.code,item.category,item.levelLabel,...(item.keywords||[])].join(' ').toLowerCase();
      return (!query||hay.includes(query))&&(!ui.onlyFavorites||f[item.id])&&(type!=='schools'||!ui.province||item.province===ui.province)&&(type!=='majors'||!ui.level||item.level===ui.level)&&(type!=='majors'||!ui.category||item.category===ui.category);
    });
    const pageSize=24,totalPages=Math.max(1,Math.ceil(items.length/pageSize));ui.page=Math.min(ui.page,totalPages);
    const start=(ui.page-1)*pageSize;
    root.querySelector('#ad-result-count').textContent='找到 '+items.length+' '+(type==='schools'?'所院校':'个专业')+' · 当前基础目录范围内'+(items.length?' · 显示 '+(start+1)+'–'+Math.min(start+pageSize,items.length)+' 项':'');
    root.querySelector('#ad-directory-pages').innerHTML=items.length?'<nav class="ad-pagination" aria-label="基础目录分页"><button type="button" class="ad-secondary" data-ad-page="'+(ui.page-1)+'"'+(ui.page===1?' disabled':'')+'>上一页</button><span>第 '+ui.page+' / '+totalPages+' 页</span><button type="button" class="ad-secondary" data-ad-page="'+(ui.page+1)+'"'+(ui.page===totalPages?' disabled':'')+'>下一页</button></nav>':'';
    container.innerHTML=items.length?items.slice(start,start+pageSize).map(type==='schools'?schoolCard:majorCard).join(''):'<div class="ad-empty"><h3>没有找到符合条件的资料</h3><p>可以更换关键词、所在地或取消“仅看我的收藏”。</p><button class="ad-secondary" data-ad-reset type="button">重置查询条件</button></div>';
  }
  const schoolOverview = school => window.GaojiuSchoolProfile?.render(school) || '<section class="ad-panel" data-school-profile><h2>院校概况</h2><p>院校信息暂未加载，请刷新重试。重点建设标识待核实。</p></section>';
  function schoolDetail(id) {
    const s=schoolById(id);if(!s)return notFound();
    return '<div class="ad-layout"><div class="ad-stack"><section class="ad-panel"><p class="ad-eyebrow">'+esc(s.province)+' · '+esc(s.city)+'</p><div class="ad-card-head"><h2>'+esc(s.name)+'</h2>'+favoriteButton('schools',s.id)+'</div><p>'+esc(s.level||'本科')+'院校</p>'+(s.locationNote?'<p class="ad-muted">'+esc(s.locationNote)+'</p>':'')+source(s)+'<div class="ad-actions">'+external(s.admissionsUrl,'前往官方招生网','ad-primary')+'<button class="ad-secondary" data-ad-school="'+esc(s.id)+'" type="button">加入意向草稿</button></div>'+(s.campusSources?.length?'<div class="ad-source-links">'+s.campusSources.map(c=>external(c.url||c.admissionsUrl,c.name||c.label||'其他校区官方招生入口')).join('')+'</div>':'')+'</section>'+schoolOverview(s)+'<section class="ad-panel"><h2>报考前逐项核验</h2><dl class="ad-data-list"><dt>在生源省份的招生记录</dt><dd>按省份与年份查询已收录数据</dd><dt>专业组与组内专业</dt><dd>查看招生计划原始来源</dd><dt>选科要求与调剂条件</dt><dd>核对计划与当年招生章程</dd><dt>历年录取分数与位次</dt><dd>查询投档 / 录取及一分一段记录</dd><dt>学费、校区与体检要求</dt><dd>请查当年招生章程</dd></dl><div class="ad-actions">'+dataLink(s.name,'查询该校招生记录','ad-primary')+'</div><p class="ad-muted">查询会使用高考信息中的生源省份；无记录不表示不招生。在官方招生网核对年份、生源省份和招生类型后，再完善自己的志愿草稿。</p></section></div>'+aside()+'</div>';
  }
  function majorDetail(id) {
    const m=majorById(id);if(!m)return notFound();
    const words=m.keywords||[m.name];
    const profile=getProfile(),params=new URLSearchParams({type:'plan',major:m.code});
    if(provinces.includes(profile.province))params.set('province',profile.province);
    return '<div class="ad-layout"><div class="ad-stack"><section class="ad-panel"><p class="ad-eyebrow">'+esc(m.levelLabel)+' · '+esc(m.category||'专业')+' · '+esc(m.code)+'</p><div class="ad-card-head"><h2>'+esc(m.name)+'</h2>'+favoriteButton('majors',m.id)+'</div><p>'+esc(m.description)+'</p>'+source(m)+'<button class="ad-secondary" data-ad-major="'+esc(m.id)+'" type="button">加入意向草稿</button></section><section class="ad-panel"><h2>在真实招聘中了解专业要求</h2><p class="ad-muted">查看近期央国企公告中出现的相关岗位，逐项核对实际专业、学历和工作地要求。</p><div class="ad-actions">'+words.slice(0,5).map(w=>'<a class="ad-primary" href="#positions?major='+encodeURIComponent(w)+'">'+esc(w)+'相关岗位</a>').join('')+'</div><p class="ad-source">关键词查询用于探索职业方向。能否报考以具体岗位公告为准，近期岗位不代表未来招聘承诺。</p></section><section class="ad-panel"><h2>哪些院校开设及如何招生</h2><p class="ad-muted">按生源省份查询已收录年份的招生计划。有大类记录时，可分别查看“专业单列”和“大类包含”。大类名额由多个专业共享，具体分流以学校规定为准。</p>'+link('/data?'+params,'查询目标院校','ad-secondary')+'</section></div>'+aside()+'</div>';
  }
  function describeRank(form){
    const output=form.querySelector('.exam-range'),{rank,scoreMode}=form.elements;
    const result=output.lookup;
    if(!result?.range)return;
    const note=rank.dataset.autoYear
      ?(scoreMode.value==='official'?'可手动输入实际位次。':'按同分末位估算。')
      :!rank.value?'位次已清空。':rank.dataset.manual?'已手动填写位次。':'已保存位次。';
    output.textContent=result.year+' 年'+result.category+'同分位次 '+result.range.join('–')+' 名，'+note;
  }
  function subjectHint(form) {
    const {province,track}=form.elements;
    const mode=GaojiuSimulation.subjectMode(province.value,track.value);
    const box=form.querySelector('.ad-subjects');
    box.hidden=!mode;
    box.dataset.mode=mode;
    const technology=box.querySelector('[value="技术"]');
    technology.parentElement.hidden=province.value!=='浙江';
    if(technology.parentElement.hidden)technology.checked=false;
    const labels=box.querySelectorAll('.ei-row>span');
    labels[0].textContent=mode==='3+3'?'选考科目':'首选科目';
    labels[1].textContent=mode==='3+3'?'任选三门':'再选科目';
    const selected=[...form.querySelectorAll('[name=subjects]:checked')].map(el=>el.value);
    const grouped=GaojiuSimulation.grouped(province.value,track.value);
    const inputs=[...form.querySelectorAll('[name=subjects]')];
    for(const input of inputs)input.disabled=!mode || input.parentElement.hidden || (!input.checked && (mode==='3+3'?selected.length>=3:GaojiuSimulation.secondaryFull(selected,input.value)));
    const fields=form.elements, art=fields.examType.value==='艺术类';
    form.dataset.kind=art?'art':'ordinary';
    const meta=GaojiuSimulation.examFacts(province.value,fields.year.value,selected,art,fields.culture.value,fields.artScore.value);
    fields.combined.value=meta.combined;
    fields.score.disabled=fields.rank.disabled=art;
    fields.culture.disabled=fields.artScore.disabled=!art;
    fields.score.max=mode==='3+1+2'?'750':'1000';
    if(province.value&&!mode)form.querySelector('.ei-more').open=true;
    const ordinary=grouped && !art && fields.batch.value==='本科批';
    form.querySelector('.ei-custom').hidden=!ordinary;
    const lines=[meta.undergraduate,meta.vocational];
    const recommended=meta.undergraduate&&!art&&fields.score.value!==''?
      (Number(fields.score.value)>=parseInt(meta.undergraduate,10)?0:Number(fields.score.value)>=200?1:-1):-1;
    [...fields.batch.options].forEach((opt,i)=>{
      opt.textContent=opt.value+(i===recommended?' · 推荐':'')+(lines[i]?'　批次线 '+lines[i]:'');
    });
    form.querySelector('.exam-batch').textContent=fields.year.value+' 年 · '+(ordinary?'普通本科模拟演练':'仅可整理草稿，暂无该范围的模拟推荐')+
      (art&&!meta.undergraduate?' · 暂无综合分公式':'');
    if(!form.hasAttribute('data-stale'))form.querySelector('.ei-error').textContent='';
    const hint=form.querySelector('.ad-subject-hint');
    const output=form.querySelector('.exam-range');
    const {year,score,rank}=fields;
    const scoreLabel=fields.scoreMode.value==='official'?'高考分数':'预估分数';
    score.setAttribute('aria-label',scoreLabel);
    score.closest('.ei-row').querySelector('span').textContent=scoreLabel;
    const candidate={province:province.value,track:track.value,year:year.value,subjects:selected,
      score:score.value,scoreMode:fields.scoreMode.value,examType:fields.examType.value};
    const request=output.request=Symbol();
    output.lookup=null;
    output.textContent=province.value&&!grouped?'当前地区或选科方式暂未收录对应位次，可手动输入。':'选择首选科目并输入分数，查看对应位次。';
    if(!art && grouped && score.value && selected.some(s=>s==='物理'||s==='历史') && facts()){
      output.textContent='正在查询位次…';
      GaojiuExamYears.scoreRank(candidate,facts(),Date.now()).then(result=>{
        if(!output.isConnected || output.request!==request)return;
        const range=result?.range;
        if(range && !rank.dataset.manual && (!rank.value||rank.dataset.autoYear)){
          rank.value=String(range[1]);
          rank.dataset.autoYear=result.year;
          // A lookup may finish between focusing the empty field and typing.
          // Keep the estimate visible but replaceable by the first manual input.
          if(rank===form.ownerDocument.activeElement)rank.select();
          if(ui.drafts.has(formKey(form)))captureDraft(form);
        }
        output.lookup=result;
        if(range)describeRank(form);
        else output.textContent=(result?result.year+' 年'+result.category:'')+'未收录对应分数的精确位次，可手动输入。';
      }).catch(()=>{if(output.isConnected && output.request===request)output.textContent='位次查询失败，可手动输入。';});
    }
    hint.hidden=!mode || !GaojiuSimulation.subjectError(province.value,track.value,selected);
    hint.textContent=mode?(GaojiuSimulation.subjectError(province.value,track.value,selected)||'选科组合已填齐'):'';
    form.querySelector('.ad-subjects').classList.toggle('ad-grouped',grouped);
  }
  // The score, year and rank in this form are one snapshot. Re-rendering a draft
  // must never rebase it onto another tab's updated year or province.
  const profileSources=new WeakMap();
  function profileSource(){
    try{
      const raw=window.GaojiuChoices.getItem(keys.profile);
      const owner=window.GaojiuChoices.status?.(keys.profile)?.owner;
      const value=raw==null?{}:JSON.parse(raw);
      if(value&&typeof value==='object'&&!Array.isArray(value))return {revision:JSON.stringify([owner,raw]),value};
    }catch{}
    return {revision:null,value:{}};
  }
  function profileConflict(form){
    const source=profileSources.get(form);
    const message=form.querySelector('.ei-error');
    if(!source?.revision || source.revision!==profileSource().revision || form.hasAttribute('data-stale')){
      if(!form.hasAttribute('data-stale')){
        form.setAttribute('data-stale','');
        for(const button of form.querySelectorAll('[type=submit]'))button.disabled=true;
        message.textContent=source?.revision?'高考信息已更新。请核对草稿后载入最新信息。':'暂时无法读取高考信息，请稍后重试。';
        const reload=document.createElement('button');
        reload.type='button';
        reload.className='ad-secondary';
        reload.textContent='放弃草稿并载入最新信息';
        reload.onclick=()=>{ui.drafts.delete(formKey(form));ui.notice='';ui.error=false;render();};
        message.append(reload);
        if(form.closest('dialog')?.open)message.scrollIntoView({block:'nearest'});
      }
      return true;
    }
    return false;
  }
  function examInformation(p) {
    const selected=Array.isArray(p.subjects)?p.subjects:[];
    const grades=gradeOptions();
    const fields=(label,body)=>'<div class="ei-row"><span>'+label+'</span>'+body+'</div>';
    const select=(key,label,items,value)=>'<select name="'+key+'" aria-label="'+label+'">'+items.map(([v,t])=>option(v,t,value)).join('')+'</select>';
    const number=(name,label,value,max,unit,extra='')=>fields(label,'<div class="ei-number"><input type="number" name="'+name+'" aria-label="'+label+'" min="'+(name==='rank'?1:0)+'" max="'+max+'" step="'+(unit==='名'?1:0.1)+'" inputmode="decimal" value="'+esc(value??'')+'" '+extra+'><span>'+unit+'</span></div>');
    const chips=list=>'<div class="ei-chips">'+list.map(v=>'<label><input type="checkbox" name="subjects" value="'+v+'"'+(selected.includes(v)?' checked':'')+'><span>'+(v==='思想政治'?'政治':v)+'</span></label>').join('')+'</div>';
    return '<dialog class="exam-dialog" aria-labelledby="ei-title"><form id="ad-profile-form" class="exam-info">'+
      '<header><h2 id="ei-title">请填写您的高考信息</h2><button type="button" aria-label="关闭" data-exam-close>×</button></header>'+
      '<div class="ei-fields"><div class="ei-pair ei-types">'+['普通类','艺术类'].map(v=>'<label><input type="radio" name="examType" value="'+v+'"'+((p.examType||'普通类')===v?' checked':'')+'><span>'+v+'</span></label>').join('')+'</div>'+
      '<div class="ei-pair ei-location-grade">'+fields('考试地区',select('province','考试地区',[['','请选择'],...provinces.map(v=>[v,v])],p.province))+
      fields('所属年级',select('year','所属年级',grades,p.year||grades[0][0]))+'</div>'+
      '<div class="ei-art">'+fields('专业类别','<select aria-label="专业类别"><option>美术与设计类</option></select>')+'</div>'+
      '<div class="ad-subjects">'+fields('首选科目',chips(subjects.slice(0,2)))+fields('再选科目',chips(subjects.slice(2)))+'</div>'+
      '<div class="ei-ordinary"><div class="ei-pair">'+number('score','预估分数',p.score,1000,'分')+number('rank','对应位次',p.autoRankYear?'':p.rank,9999999,'名','aria-describedby="ei-rank-source"')+'</div>'+
      '<p class="exam-range" id="ei-rank-source" role="status"></p></div>'+
      '<div class="ei-art"><div class="ei-pair">'+number('culture','文化分数',p.culture,750,'分')+number('artScore','统考分数',p.artScore,300,'分')+'</div>'+
      '<div class="ei-pair">'+number('combined','综合分数','',750,'分','disabled placeholder="暂无公式"')+number('artRank','综合分位次','',9999999,'名','disabled placeholder="暂无数据"')+'</div></div>'+
      fields('填报批次',select('batch','填报批次',[['本科批','本科批'],['专科批','专科批']],p.batch))+
      '<p class="exam-batch"></p><p class="ad-subject-hint" aria-live="polite"></p>'+
      '<details class="ei-more"><summary>选科方式与成绩状态</summary><div class="ei-pair">'+
      fields('选科方式',select('track','选科方式',['新高考选科','尚未确定','文科','理科','其他科类'].map(v=>[v,v]),p.track||'新高考选科'))+
      fields('成绩状态',select('scoreMode','成绩状态',[['estimate','估分演练'],['official','正式成绩']],p.scoreMode))+'</div></details>'+
      '</div><div class="ei-actions"><div class="ei-error" role="alert"></div><footer><button type="submit" class="ei-save">保存高考信息</button>'+
      '<button type="submit" class="ei-custom" name="custom">定制方案<small>一键生成专属志愿</small></button>'+
      '<button type="submit" class="exam-start" aria-label="模拟填报" name="start">模拟填报<small>自选冲稳保院校</small></button></footer></div></form></dialog>';
  }
  function currentPlan(store) {
    return store.plans?.[ui.planId] || store.plans?.[store.activeId] || values(store.plans)[0] || null;
  }
  function planEntry(e,index,total) {
    const school=schoolById(e.schoolId), major=majorById(e.majorId);
    return '<article class="ad-entry" data-entry="'+esc(e.id)+'"><div class="ad-entry-heading"><span class="ad-order">'+(index+1)+'</span><div><h3>'+esc(school?.name||'院校资料待更新')+'</h3><p>'+esc(e.planMajor||(major?majorTitle(major):'专业待确定'))+(e.adjustment?' · 专业服从：'+esc(e.adjustment):'')+'</p></div><div class="ad-entry-actions">'+(e.planId?'<button type="button" data-change-choices="'+esc(e.id)+'" hidden>修改专业</button>':'')+'<button type="button" data-ad-move="up" data-id="'+esc(e.id)+'"'+(index===0?' disabled':'')+' aria-label="上移第 '+(index+1)+' 项">上移</button><button type="button" data-ad-move="down" data-id="'+esc(e.id)+'"'+(index===total-1?' disabled':'')+' aria-label="下移第 '+(index+1)+' 项">下移</button><button type="button" data-ad-remove="'+esc(e.id)+'">移除</button></div></div><form class="ad-entry-form" data-entry-form="'+esc(e.id)+'"><label>'+(e.planId?'计划专业组代码':'官方专业组代码（核验后填写）')+'<input name="groupCode" '+(e.planId?'readonly ':'')+'value="'+esc(e.groupCode||'')+'" maxlength="40" placeholder="待核验"></label><label>核验笔记<input name="note" value="'+esc(e.note||'')+'" maxlength="600" placeholder="记录选科、校区、计划及调剂条件"></label><button class="ad-secondary" type="submit">保存备注</button></form></article>';
  }
  const profileIssue=p=>GaojiuSimulation.subjectError(p.province,p.track,Array.isArray(p.subjects)?p.subjects:[]);
  let displayedPlan='',displayedTarget='';
  function plansView(p,ready) {
    retainRemovedNotes();
    const store=plansState(), all=plans(), plan=currentPlan(store), list=entries(plan);
    const target=JSON.stringify([plan?.id,plan?.province,plan?.year,plan?.createdAt]);
    if(displayedTarget&&target!==displayedTarget){ui.drafts.clear();ui.sheet=null;}
    displayedTarget=target;
    displayedPlan=JSON.stringify(plan);
    ui.planId=plan?.id||'';
    const audit=GaojiuSimulation.audit(list);
    const overview=validProfile(p)?[esc(p.province),esc(p.year),p.score?esc(p.score)+' 分':'分数待填',rankSummary(p,'位次待填')].join(' · '):'先选择生源省份和高考年份';
    const problem=profileIssue(p);
    const stage=!plan&&(!validProfile(p)||problem)?0:!plan?1:list.length?3:2;
    const steps='<section class="ad-simulation"><h2>模拟志愿填报</h2><strong>'+overview+'</strong><ol>'+
      ['填写高考信息','创建方案','选择院校专业','检查志愿表'].map((label,i)=>
        '<li'+(stage===i?' aria-current="step"':'')+'>'+label+'</li>').join('')+
      '</ol><p>仅供演练，不会提交至考试院。请核对当年招生计划与选科要求。</p></section>';
    if(stage===0)return steps+examInformation(p);
    const bar='<nav class="vs-nav" aria-label="志愿填报工具"></nav>';
    if(sheetView())return bar+'<section class="vs-sheet"></section><section class="ad-recommend" data-sheet-editor></section>';
    const create=problem?'<p class="ad-profile-error" role="alert">'+esc(problem)+'。已有草稿已保留，请修正高考信息再创建方案。</p>'+link('/profile','修正选科','ad-primary'):validProfile(p)?'<form id="ad-create-plan" class="ad-inline-form"><label>新方案名称<input name="name" maxlength="80" placeholder="例如 专业优先方案" required></label><button class="ad-primary" type="submit">新建方案</button></form><p class="ad-source">新方案使用 '+esc(p.province)+' · '+esc(p.year)+' 年高考信息。</p>':'<p>先填写生源省份和高考年份，再创建对应的方案。</p>'+link('/profile','填写高考信息','ad-primary');
    const select='<label>切换方案<select id="ad-plan-select">'+all.map(item=>option(item.id,item.name+' · '+item.province+' '+item.year,plan?.id)).join('')+'</select></label>';
    const checklist='<div class="ad-audit"><strong>模拟志愿表 · '+list.length+' 项</strong><span>院校 '+audit.schools+'</span><span>专业待选 '+audit.majorsPending+'</span><span>专业组待核对 '+audit.groupsPending+'</span><button type="button" class="ad-secondary" data-review-list>查看志愿表</button></div>';
    const editable=plan&&GaojiuSimulation.sheetMatches(p,plan);
    const scope=plan&&GaojiuSimulation.sheetScope(plan);
    const editor=plan?'<section class="ad-panel ad-stack"><div class="ad-section-heading"><div><h2>'+esc(plan.name)+'</h2><p class="ad-muted">'+esc(plan.province)+' · '+esc(plan.year)+' 年 · 意向草稿</p></div><button class="ad-secondary" data-ad-export type="button">导出草表 CSV</button></div>'+(!editable?'<p class="ad-notice">本表只读。请切换到 '+esc([scope.province,scope.year+' 年',scope.examType,scope.batch].join(' · '))+' 后再编辑，或新建方案。</p>':'')+'<form id="ad-rename-plan" class="ad-inline-form"><label>方案名称<input name="name" value="'+esc(plan.name)+'" maxlength="80" required></label><button type="submit" class="ad-secondary">重命名</button></form>'+checklist+'<details class="ad-add-box"  open><summary>添加意向院校与专业</summary><form id="ad-add-entry" class="ad-form-grid"><label>意向院校<input type="search" name="schoolSearch" aria-label="搜索院校" placeholder="输入校名或所在省份"><select name="schoolId" required>'+option('','请选择院校',ui.pickSchool)+(data().schools||[]).map(s=>option(s.id,s.name+' · '+s.province,ui.pickSchool)).join('')+'</select></label><label>意向专业<input type="search" name="majorSearch" aria-label="搜索专业" placeholder="输入专业名或代码"><select name="majorId">'+option('','专业待确定',ui.pickMajor)+(data().majors||[]).map(m=>option(m.id,majorTitle(m),ui.pickMajor)).join('')+'</select></label><label>专业组代码（核验后填写）<input name="groupCode" maxlength="40" placeholder="待核验，可稍后补充"></label><label>核验笔记<input name="note" maxlength="600" placeholder="记录官方章程中的条件"></label><p class="ad-muted ad-full">院校与专业自由组合用于记录个人意向。请核验该校是否开设、是否在你的生源省份招生，以及正式志愿填报单位。</p><button class="ad-primary ad-full" type="submit">加入当前方案</button></form></details><div class="ad-section-heading"><h3 id="ad-list-title" tabindex="-1">志愿意向清单</h3><button type="button" class="ad-secondary" data-review-back hidden>继续选专业</button><span class="ad-muted">'+list.length+' 项</span></div><div class="ad-entries">'+(list.length?list.map((e,i)=>planEntry(e,i,list.length)).join(''):'<div class="ad-empty"><p>还没有添加意向。选一所院校开始整理。</p></div>')+'</div><details class="ad-delete-plan"><summary>删除这个方案</summary><p>删除后会同步到账号，其他方案不受影响。</p><button class="ad-danger" type="button" data-ad-delete-plan>确认删除此方案</button></details></section>':'<section class="ad-empty"><h2>开始你的第一份志愿方案</h2><p>创建后可以添加意向、调整顺序和导出草表。</p></section>';
    const rec=ready
      ?'<section class="ad-panel ad-recommend"></section><p class="rec-caution">仅供演练，不会提交至考试院。请核对当年招生计划与选科要求。</p>'
      :'<p class="ad-muted">当前条件可整理志愿草稿。模拟推荐限湘鄂赣新高考普通类本科批。</p>';
    return bar+(ready?'':steps)+rec+'<div class="ad-layout"><div class="ad-stack"><section class="ad-panel" id="ad-manage"><h2>我的志愿方案</h2><p class="ad-muted">按省份与年份独立保存。草稿用于准备，正式志愿请前往生源省份官方系统提交。</p>'+(all.length?select:'')+create+'</section>'+editor+'</div>'+aside()+'</div>';
  }
  function notFound() {return '<section class="ad-empty"><h2>这条资料暂未收录</h2><p>可以返回当前院校与专业目录继续查询。</p>'+link('','返回志愿首页','ad-primary')+'</section>';}
  function formKey(form) {return form.id || form.dataset.entryForm || '';}
  function formValues(form,defaults=false) {
    const result={};
    for(const el of form.elements) {
      if(!el.name || el.disabled || ['submit','button'].includes(el.type))continue;
      result[el.name]||=[];
      if(el.type==='checkbox' || el.type==='radio') {if(defaults?el.defaultChecked:el.checked)result[el.name].push(el.value);}
      else if(el instanceof HTMLSelectElement) {
        const selected=[...el.options].filter(o=>defaults?o.defaultSelected:o.selected);
        result[el.name].push(...(selected.length?selected:[el.options[0]]).filter(Boolean).map(o=>o.value));
      } else result[el.name].push(defaults?el.defaultValue:el.value);
    }
    return result;
  }
  function captureDraft(form) {
    const key=formKey(form);if(!key)return;
    const previous=ui.drafts.get(key);
    const rankFlags=form.id==='ad-profile-form'?{...form.elements.rank.dataset}:undefined;
    ui.drafts.set(key,{entry:form.dataset.entryForm,source:profileSources.get(form),values:formValues(form),rankFlags,
      baseline:previous?.baseline||formValues(form,true),unsaved:previous?.unsaved});
  }
  function planDraftChanged(form){
    if(!form.dataset.entryForm&&form.id!=='ad-rename-plan')return false;
    const draft=ui.drafts.get(formKey(form));
    if(!draft)return false;
    const current=formValues(form,true);
    return Object.keys(draft.baseline).some(key=>JSON.stringify(draft.baseline[key])!==JSON.stringify(current[key]));
  }
  function warnDraft(form){
    if(!planDraftChanged(form))return;
    form.querySelector('button[type=submit]').disabled=true;
    const alert=document.createElement('div');
    alert.className='ad-notice ad-full';
    alert.setAttribute('role','alert');
    alert.textContent='这项内容已在其他页面更新，未覆盖新值。请先核对草稿。';
    const reload=document.createElement('button');
    reload.type='button';
    reload.className='ad-secondary';
    reload.textContent='放弃草稿并载入最新内容';
    reload.onclick=()=>{
      const key=formKey(form);
      ui.drafts.delete(key);ui.notice='已载入最新内容。';ui.error=false;render();
      const next=[...root.querySelectorAll('form')].find(f=>formKey(f)===key);
      next?.querySelector('input:not([readonly])')?.focus();
    };
    alert.append(reload);form.append(alert);
  }
  const removedNotes=new Map();
  function retainRemovedNotes(){
    if(!ui.planId||!ui.drafts.size)return;
    const plan=plansState().plans?.[ui.planId];
    for(const [key,draft] of ui.drafts){
      if(!draft.entry||plan?.entries?.[draft.entry])continue;
      removedNotes.set(id(),{group:draft.values.groupCode?.[0],note:draft.values.note?.[0]});
      ui.drafts.delete(key);
    }
  }
  function displayRemovedNotes(){
    const nav=root.querySelector('.vs-nav');
    if(!nav)return;
    for(const [key,draft] of removedNotes){
      const box=document.createElement('section');
      box.setAttribute('data-orphan-note','');
      box.className='ad-notice';box.setAttribute('role','status');
      box.textContent='其他页面已删除该志愿。以下草稿仅供复制，未写回已删除的志愿。';
      const text=document.createElement('p');
      text.style.overflowWrap='anywhere';
      text.textContent='组号 '+(draft.group||'未填写')+' · 笔记 '+(draft.note||'未填写');
      const discard=document.createElement('button');
      discard.className='ad-secondary';discard.type='button';discard.textContent='放弃这份草稿';
      discard.onclick=()=>{removedNotes.delete(key);box.remove()};
      box.append(text,discard);nav.after(box);
    }
  }
  function unsavedWarning(form){
    const existing=form.querySelector('[data-unsaved]');
    if(existing)return existing;
    const warning=document.createElement('p');
    warning.dataset.unsaved='';
    warning.className='ad-notice ad-full';
    warning.textContent='本次编辑未保存。请检查本机存储空间后重试，离开前请复制保留。';
    form.append(warning);
    return warning;
  }
  function restoreDrafts() {
    for(const form of root.querySelectorAll('form')){
      const snapshot=ui.drafts.get(formKey(form));if(!snapshot)continue;
      for(const el of form.elements) {
        const selected=snapshot.values[el.name];if(!selected)continue;
        if(el.type==='checkbox'||el.type==='radio')el.checked=selected.includes(el.value);
        else if(el instanceof HTMLSelectElement)[...el.options].forEach(o=>{o.selected=selected.includes(o.value);});
        else if('value' in el)el.value=selected[0]||'';
      }
      if(snapshot.rankFlags)Object.assign(form.elements.rank.dataset,snapshot.rankFlags);
      if(snapshot.unsaved)unsavedWarning(form);
      warnDraft(form);
    }
  }
  function changedField(form,name) {
    const before=ui.drafts.get(formKey(form))?.baseline || formValues(form,true);
    return JSON.stringify(before[name]||[])!==JSON.stringify(formValues(form)[name]||[]);
  }
  let disposeRecommendations;
  let recommendationState,disposeSheet;
  const sheetView=()=>routeInfo().query.get('view')==='sheet';
  function reviewList(){location.hash='admissions/plans?view=sheet';}
  function recommendations(profile,scoreReference){
    const host=root.querySelector('.ad-recommend');
    const tabs=root.querySelector('.vs-nav');if(!tabs)return;
    const plan=currentPlan(plansState());
    const owner=window.GaojiuChoices.status?.(keys.plans)?.owner;
    const emptySnapshot=plan?null:JSON.stringify(plansState());
    const canAdd=!!plan&&GaojiuSimulation.sheetMatches(profile,plan);
    if(plan&&!canAdd){
      const locked='#ad-rename-plan,#ad-add-entry,.ad-entries,.ad-delete-plan';
      for(const host of root.querySelectorAll(locked)){
        for(const control of host.querySelectorAll('input,button,select'))control.disabled=true;
      }
    }
    const target=JSON.stringify([owner,displayedTarget,profile]);
    if(recommendationState?.target!==target)recommendationState={target,filters:{}};
    const mode=routeInfo().query.get('view'),sheet=root.querySelector('.vs-sheet');
    const list=entries(plan),state=ui.sheet||={mode:'精简模式',expanded:new Set()};
    const restore=recommendationState.inSheet&&!sheet&&!recommendationState.place;
    recommendationState.inSheet=!!sheet;
    const options=recommendationState,profileOK=validProfile(profile)&&!profileIssue(profile);
    const ready=profileOK&&GaojiuSimulation.ordinaryPreview(profile)&&GaojiuSimulation.grouped(profile.province,profile.track);
    let diagnose;
    const stale='高考信息或目标方案已更新，请关闭后刷新页面再选择。';
    const originalBook=JSON.stringify(plansState());
    function current(){
      return tabs.isConnected&&routeInfo().path==='admissions/plans'&&routeInfo().query.get('view')===mode
        &&JSON.stringify(profile)===JSON.stringify(getProfile())&&window.GaojiuChoices.status?.(keys.plans)?.owner===owner
        &&(plan?plan.id===ui.planId&&sameTarget():!ui.planId&&!currentPlan(plansState()));
    }
    // Only an opaque handle travels in browser history. Keep one draft in
    // this tab, bound to its original history entry, owner, profile and book.
    const hash=location.hash;
    const token=history.state?.majorSelection||id();
    if(!history.state?.majorSelection)history.replaceState({...history.state,majorSelection:token},'');
    const previous=ui.interrupted;
    const resume=previous?.token===token&&previous.hash===hash&&previous.owner===owner
      &&previous.target===target&&previous.book===originalBook?previous.draft:undefined;
    if(previous?.token===token){
      ui.interrupted=null;
      if(resume){
        options.filters=previous.filters;options.place=previous.place;
      }
    }
    // The scope binds this entry to a profile snapshot, owner and sheet without
    // copying the score, rank, or selection draft into browser history.
    const filterScope=GaojiuVoluntary.filterScope(target);
    function rememberFilters(){
      if(!filterScope||options!==recommendationState||!tabs.isConnected||location.hash!==hash)return;
      const filters=GaojiuVoluntary.restoreFilters(options.filters);
      try{history.replaceState({...history.state,voluntary:{scope:filterScope,filters}},'');}
      catch{/* Browsers may deny or rate-limit history updates. Keep the in-page state. */}
    }
    const saved=history.state?.voluntary;
    if(saved?.scope===filterScope&&!Object.keys(options.filters).length){
      Object.assign(options.filters,GaojiuVoluntary.restoreFilters(saved.filters));
    }
    rememberFilters();
    const context=canAdd||!plan?profile:GaojiuSimulation.sheetScope(plan);
    GaojiuVoluntary.tabs(tabs,{mode,context,list,place:options.place,
      cancel:()=>{delete options.place;render();},
      diagnose:()=>diagnose?diagnose():null,review:reviewList});
    function showSheet(catalog){
      if(!sheet?.isConnected)return;
      disposeSheet?.();
      disposeSheet=GaojiuVoluntary.mount(sheet,{state,context,plan,list,plans:plans(),catalog,schoolById,majorById,
        compatible:canAdd||!plan,ready,commit,exportPlan:notify=>{if(!current())return stale;exportPlan(notify);return ui.notice;},
        place:slot=>{if(!current())return stale;options.place=slot;location.hash='admissions/plans';return '';},
        manage:op=>{
          if(!current()||JSON.stringify(plansState())!==originalBook)return stale;
          if(op.kind==='rename'&&!canAdd)return stale;
          if(op.kind==='new'&&!profileOK)return '请先填写高考信息。';
          if(op.kind!=='rename'&&ui.drafts.size)return '请先返回模拟填报，保存正在编辑的内容。';
          let book;
          try{
            const raw=window.GaojiuChoices.getItem(keys.plans);
            book=raw==null?{plans:{},activeId:''}:JSON.parse(raw);
            if(!book?.plans||JSON.stringify(book)!==originalBook)return stale;
          }catch{return '无法读取志愿表，请检查本机存储后重试。';}
          const result=GaojiuVoluntary.manageSheets(book,ui.planId,op,{id,now:()=>new Date().toISOString(),profile});
          if(result.error)return result.error;
          if(!save(keys.plans,result.next,'志愿表已更新。'))return ui.notice;
          ui.planId=result.next.activeId;render();return '';
        }});
    }
    if(!host||!ready||!facts()?.recommendationData||sheet&&(!canAdd||!list.length)){if(sheet)showSheet(null);return;}
    const mountOptions={
      scoreReference,
      resume,suspend:draft=>{
        if(location.hash!==hash&&window.GaojiuChoices.status?.(keys.plans)?.owner===owner)
          ui.interrupted={token,owner,hash,target,book:originalBook,draft,filters:{...options.filters},place:options.place};
      },
      restore,customize:mode==='custom'||profile.customize===true,createOnSave:!plan,place:sheet?undefined:options.place,
      sheet:sheet?showSheet:undefined,bindDiagnosis:show=>{diagnose=show;},filters:recommendationState.filters,profile,canAdd,entries:canAdd?entries(plan):[],schools:data().schools,majors:data().majors,
      ranks:year=>facts().recommendationData(profile.province,year,['rank']),
      history:year=>facts().recommendationData(profile.province,year,['admission','plan','rank']),
      persist:rememberFilters,
      load:(year=profile.year)=>facts().recommendationData(profile.province,year),
      manage:()=>{
        if(canAdd&&entries(plan).length){reviewList();return;}
        root.querySelector('#ad-manage')?.scrollIntoView({block:'start'});root.querySelector('#ad-manage input')?.focus({preventScroll:true});
      },
      review:reviewList,
      afterEdit:()=>{
        const title=root.querySelector('#ad-list-title');
        if(title){title.textContent+=' · 志愿已保存';title.focus({preventScroll:true});title.scrollIntoView({block:'center'});}
      },
      bindEditor:open=>{
        const back=root.querySelector('[data-review-back]');
        if(back)back.hidden=false;
        for(const button of root.querySelectorAll('[data-change-choices]')){
          const entry=plan.entries?.[button.dataset.changeChoices];if(!entry)continue;
          button.hidden=false;
          button.onclick=()=>{
            if(open(entry,button))return;
            ui.notice='该招生计划已变更或不符合当前选科，请重新核对。';ui.error=true;updateStatus();
            root.querySelector('.ad-status')?.scrollIntoView({block:'center'});
          };
        }
      },
      commit
    };
    disposeRecommendations=GaojiuSimulation.mountRecommendations(host,mountOptions);
    function commit(next,active){
        if(!current()||plan&&!canAdd)return stale;
        let store;
        try{
          const raw=window.GaojiuChoices.getItem(keys.plans);
          store=raw===null?{plans:{},activeId:''}:JSON.parse(raw);
          if(!store?.plans||typeof store.plans!=='object'||Array.isArray(store.plans))return stale;
        }catch{return '无法读取志愿表，请检查本机存储后重试。';}
        if(plan?JSON.stringify(store.plans[plan.id])!==displayedPlan:JSON.stringify(store)!==emptySnapshot)return stale;
        if(!plan&&(!next.length||values(store.plans).length>=30))return '无法新建方案，请检查已选项和方案数量。';
        const now=new Date().toISOString();
        const dest=plan?store.plans[plan.id]:{id:id(),name:profile.year+' 年模拟志愿表',...GaojiuSimulation.sheetScope(profile),createdAt:now,entries:{}};
        const keep=new Set(next.map(e=>e.id).filter(Boolean));
        const removed=entries(dest).filter(e=>!keep.has(e.id));
        if(removed.some(e=>ui.drafts.has(e.id)))return '该专业有未保存的核验笔记，请先保存备注。';
        dest.entries||={};
        for(const e of removed)dest.entries[e.id]=null;
        for(const [order,e] of next.entries()){
          const entryId=e.id||id();
          dest.entries[entryId]={...e,id:entryId,order};
        }
        dest.updatedAt=now;store.activeId=dest.id;store.plans[dest.id]=dest;
        if(!save(keys.plans,store,'志愿已保存到「'+dest.name+'」，共 '+next.length+' 项。'))return ui.notice;
        ui.planId=dest.id;delete options.place;
        if(sheet){state.focusKey=active?GaojiuSimulation.unitKey(active):'';state.message='志愿已保存';}
        const identity=JSON.stringify([dest.id,dest.province,dest.year,dest.createdAt]);
        recommendationState.target=JSON.stringify([owner,identity,profile]);
        render();
        return '';
    }
  }
  function sameTarget(){
    const store=plansState();
    return !!ui.planId&&JSON.stringify(store.plans?.[ui.planId])===displayedPlan&&store.plans?.[ui.planId]?.id===ui.planId&&(!store.activeId||store.activeId===ui.planId);
  }
  function keepExamFieldInView(dialog) {
    const fields=dialog.querySelector('.ei-fields');
    const observer=new ResizeObserver(()=>{
      if(!dialog.open || !dialog.isConnected){observer.disconnect();return;}
      const active=fields.ownerDocument.activeElement;
      if(!fields.contains(active))return;
      // Keep the estimate and its reference year together when they fit.
      const pair=active.closest('.ei-ordinary');
      const target=pair && pair.offsetHeight<=fields.clientHeight-16?pair:active;
      const bounds=fields.getBoundingClientRect(),rect=target.getBoundingClientRect();
      if(rect.height && (rect.top<bounds.top || rect.bottom>bounds.bottom)){
        target.scrollIntoView({block:'center',inline:'nearest'});
      }
    });
    observer.observe(fields);
    const stop=()=>observer.disconnect();
    dialog.addEventListener('close',stop,{once:true});
    return stop;
  }
  let disposeConflicts,stopExamResize;
  function mountConflicts(){
    disposeConflicts?.();
    disposeConflicts=window.GaojiuChoices?.mountAdmissionsConflicts?.(root,{
      load:async()=>{
        if(!window.GaojiuAdmissionsData)await window.loadGaojiuAdmissionsDirectory();
        if(!window.GaojiuAdmissionsData)throw new Error('院校资料未能载入。');
      },
      grade:year=>gradeOptions().find(([value])=>value===year)?.[1],
      school:id=>schoolById(id)?.name,major:id=>majorById(id)?.name
    });
  }
  function render() {
    stopExamResize?.();stopExamResize=null;
    disposeConflicts?.();disposeConflicts=null;
    disposeSheet?.();disposeSheet=null;disposeRecommendations?.();disposeRecommendations=null;
    const route=routeInfo();if(!route.path.startsWith('admissions'))return;
    if(ui.route!==route.path&&route.path==='admissions/profile'){ui.notice='';ui.error=false;}
    if(ui.route!==route.path){recommendationState=null;ui.sheet=null;ui.page=1;ui.query='';ui.province='';ui.category='';ui.level='';ui.onlyFavorites=route.query.get('favorites')==='1';ui.route=route.path;ui.drafts.clear();ui.planId='';}
    else if(route.query.get('favorites')==='1')ui.onlyFavorites=true;
    const source=ui.drafts.get('ad-profile-form')?.source||profileSource();
    const planning=route.path==='admissions/plans';
    const p=source.value;
    const preview=planning&&!sheetView()&&GaojiuSimulation.ordinaryPreview(p)&&validProfile(p)&&!profileIssue(p)&&GaojiuSimulation.grouped(p.province,p.track);
    let body;
    if(route.path==='admissions/data')body=facts()?.shell()||'<section class="ad-empty"><h2>数据查询暂时无法打开</h2><p>请刷新页面后重试。</p></section>';
    else if(route.path==='admissions/schools')body=directory('schools');
    else if(route.path==='admissions/majors')body=directory('majors');
    else if(route.path==='admissions/school')body=schoolDetail(route.query.get('id'));
    else if(route.path==='admissions/major')body=majorDetail(route.query.get('id'));
    else if(route.path==='admissions/profile')body=examInformation(source.value);
    else if(route.path==='admissions/plans')body=plansView(p,preview);
    else body=home();
    root.classList.add('ad');
    root.classList.toggle('vs-plans',planning);
    root.classList.toggle('vs-preview',!!preview);
    const card=profileCard(preview);
    const summary=ui.notice&&!ui.error?status()+card:card+status();
    // Detaching a focused control fires a final change event synchronously.
    // A disposed form must not repopulate a cleared draft (especially on sign-out).
    ui.replacing=true;
    try{root.innerHTML=nav(route.path)+(planning&&sheetView()?'':summary)+body;}
    finally{ui.replacing=false;}
    restoreDrafts();
    const savedProfile=getProfile();
    const scoreReference=showSavedRank(savedProfile);
    if(planning)displayRemovedNotes();
    const profile=root.querySelector('#ad-profile-form');
    if(profile){
      profileSources.set(profile,source);
      const dialog=profile.closest('dialog');
      const close=()=>{
        // Closing a focused input can synchronously dispatch change. Clear
        // the abandoned draft after that last event, even on immediate return.
        dialog.close();
        ui.drafts.delete(formKey(profile));ui.notice='';ui.error=false;
        location.hash='admissions';
      };
      dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
      profile.querySelector('[data-exam-close]').onclick=close;
      if(!source.value.province && !ui.drafts.has(formKey(profile)))profile.elements.province.value='';
      if(!ui.drafts.has(formKey(profile)) && source.value.manualRank===true && profile.elements.rank.value){
        profile.elements.rank.dataset.manual='yes';
      }
      const rank=profile.elements.rank;
      // A tap may finish after the estimate has already arrived. Only select
      // the automatic value on entry, never a saved or partially typed rank.
      rank.addEventListener('focus',()=>{if(rank.dataset.autoYear)rank.select()});
      subjectHint(profile);
      dialog.showModal();
      stopExamResize=keepExamFieldInView(dialog);
      profileConflict(profile);
    }
    root.querySelectorAll('#ad-add-entry input[type=search]').forEach(filterChoices);
    if(planning)recommendations(savedProfile,scoreReference);
    mountConflicts();
    if(route.path==='admissions/data')facts()?.mount(root,getProfile());
    else facts()?.mountSummary(root,getProfile());
    if(['admissions/schools','admissions/majors'].includes(route.path))renderResults(route.path.split('/')[1]);
  }
  function canEdit(){
    const plan=currentPlan(plansState());
    return !!plan&&sameTarget()&&GaojiuSimulation.sheetMatches(getProfile(),plan);
  }
  function changeManual(change,message,form,note){
    if(!canEdit()){ui.notice='目标方案已更新，请重新选择。';ui.error=true;render();return;}
    const plan=currentPlan(plansState()),list=entries(plan);
    if(change.kind==='append')change.entry.order=list.length?Number(list[list.length-1].order)+1:0;
    const result=GaojiuSimulation.editManual(plan,list,change);
    if(result.error){ui.notice=result.error;ui.error=true;updateStatus();return;}
    changePlan(dest=>{
      dest.entries||={};
      for(const entry of result.next)dest.entries[entry.id]=entry;
      if(change.kind==='remove')dest.entries[change.id]=null;
      if(change.kind==='regroup'&&note!==undefined)dest.entries[change.id].note=note;
      if(change.kind==='append'){ui.pickSchool='';ui.pickMajor='';}
    },message,form);
  }
  function changePlan(callback,message,form) {
    if(!canEdit()){ui.notice='方案已切换，请重新核对。';ui.error=true;render();return;}
    const store=plansState(), plan=currentPlan(store);if(!plan){ui.notice='请先创建一个志愿方案。';ui.error=true;render();return;}
    callback(plan,store);plan.updatedAt=new Date().toISOString();store.activeId=plan.id;
    if(save(keys.plans,store,message)){
      if(form)ui.drafts.delete(formKey(form));
      render();return;
    }
    updateStatus();
    if(form&&!ui.receipt&&formKey(form)){
      captureDraft(form);
      ui.drafts.get(formKey(form)).unsaved=true;
      unsavedWarning(form).scrollIntoView({block:'center'});
    }
  }
  function updateStatus() {
    const message=root.querySelector('.ei-error');
    if(message)message.textContent=ui.notice;
    const old=root.querySelector('.ad-status');if(old)old.outerHTML=status();
  }
  function id() {return typeof crypto.randomUUID==='function'?crypto.randomUUID():'plan-'+Date.now()+'-'+Math.random().toString(36).slice(2);}
  let exportSerial=0;
  function exportPlan(notify) {
    if(!sameTarget()){ui.notice='当前方案已更新，请重新核对后导出。';ui.error=true;render();return;}
    const plan=currentPlan(plansState());if(!plan)return;
    const csvCell=value=>{let s=String(value??'');if(/^[\s]*[=+\-@]/.test(s)||/^[\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
    const rows=[['高就志愿意向草表（正式提交请前往省级官方系统）'],['方案','生源省份','高考年份','顺序','院校','意向专业','专业组代码','核验笔记','专业服从','院校官方招生网','数据状态','志愿位','专业序号']];
    let i=0;
    for(const group of GaojiuSimulation.sheetGroups(entries(plan),!!GaojiuSimulation.sheetRules(plan)))group.items.forEach((entry,index)=>{const school=schoolById(entry.schoolId),major=majorById(entry.majorId);rows.push([plan.name,plan.province,plan.year,++i,school?.name||entry.schoolId,entry.planMajor||(major?majorTitle(major):'待确定'),entry.groupCode||'待核验',entry.note||'',entry.adjustment||'未选择',safeUrl(school?.admissionsUrl),'意向草稿；请在数据查询与官方发布中核对招生计划、位次及组内专业，院校专业组合待核验',(group.reserve?'备选':'志愿')+group.position,index+1]);});
    const blob=new Blob(['\ufeff'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8;'});
    const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='高就-'+String(plan.name).replace(/[<>:"/\\|?*\u0000-\u001f]/g,'_').slice(0,50)+'-'+plan.year+'.csv';
    const serial=++exportSerial;
    const view=root.querySelector('.vs-nav'),owner=window.GaojiuChoices.status?.(keys.plans)?.owner;
    a.addEventListener('gaojiu:download-result',event=>{
      if(serial!==exportSerial||!view?.isConnected||owner!==window.GaojiuChoices.status?.(keys.plans)?.owner||plan.id!==ui.planId||!sameTarget())return;
      ui.error=event.detail==='error';
      ui.notice=ui.error?'志愿草表保存失败。':event.detail==='saved'?'志愿草表已保存。':'已取消保存。';
      updateStatus();notify?.(ui.notice);
    },{once:true});
    ui.notice='已发起导出，请在设备上确认文件。';ui.error=false;updateStatus();
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  root.addEventListener('submit',event=>{
    const form=event.target;if(!(form instanceof HTMLFormElement))return;event.preventDefault();
    if(planDraftChanged(form)||!form.reportValidity())return;
    const fd=new FormData(form);
    if(form.id==='ad-profile-form'){
      const art=fd.get('examType')==='艺术类';
      const submitted={examType:art?'艺术类':'普通类',batch:fd.get('batch')==='专科批'?'专科批':'本科批',
        culture:art?clean(fd.get('culture'),12):'',artScore:art?clean(fd.get('artScore'),12):'',province:clean(fd.get('province')),year:clean(fd.get('year')),track:clean(fd.get('track')),subjects:fd.getAll('subjects').filter(s=>subjects.includes(s)),scoreMode:fd.get('scoreMode')==='official'?'official':'estimate',score:clean(fd.get('score'),12),rank:clean(fd.get('rank'),12)};
      if(profileConflict(form))return;
      const p={...profileSources.get(form).value};
      for(const [key,value] of Object.entries(submitted))if(changedField(form,key)||p[key]===undefined)p[key]=value;
      const autoYear=form.elements.rank.dataset.autoYear;
      // Unlike a typed value, a computed rank has an empty default on reopen and
      // may become empty again after editing. Persist the current field in both cases.
      p.rank=autoYear && autoYear!==String(p.year)?'':submitted.rank;
      delete p.autoRankYear;
      delete p.manualRank;
      if(p.rank && !art){
        if(autoYear && p.scoreMode==='estimate')p.autoRankYear=autoYear;
        else if(form.elements.rank.dataset.manual)p.manualRank=true;
      }
      if(!GaojiuSimulation.subjectMode(p.province,p.track))p.subjects=[];
      p.customize=event.submitter?.name==='custom' && GaojiuSimulation.ordinaryPreview(p);
      if(p.examType==='艺术类'){
        p.score='';p.rank='';p.artCategory='美术与设计类';
        p.combined=GaojiuSimulation.examFacts(p.province,p.year,p.subjects,true,p.culture,p.artScore).combined;
      }else{p.culture='';p.artScore='';p.combined='';p.artCategory='';}
      if(!validProfile(p)){ui.notice='请选择生源省份与高考年份。';ui.error=true;updateStatus();return;}
      if(p.score!==''&&(!Number.isFinite(Number(p.score))||Number(p.score)<0||Number(p.score)>1000)||p.rank!==''&&(!Number.isInteger(Number(p.rank))||Number(p.rank)<1||Number(p.rank)>9999999)){ui.notice='请检查分数与位次。';ui.error=true;updateStatus();return;}
      const error=profileIssue(p);
      if(error){ui.notice=error;ui.error=true;updateStatus();return;}
      if(save(keys.profile,p,'高考信息已保存。')){ui.drafts.delete(formKey(form));
        if(routeInfo().path==='admissions/profile')location.hash=event.submitter?.name==='start'||GaojiuSimulation.grouped(p.province,p.track)?'admissions/plans':'admissions';
        else render();
      }else updateStatus();
    } else if(form.id==='ad-create-plan'){
      const p=getProfile(),name=clean(fd.get('name'),80);if(!validProfile(p)||!name)return;
      if(profileIssue(p)){ui.notice=profileIssue(p);ui.error=true;render();return;}
      if(plans().length>=30){ui.notice='已达到 30 个方案，请删除不再需要的方案。';ui.error=true;updateStatus();return;}
      const store=plansState(),planId=id();store.plans||={};store.plans[planId]={id:planId,name,...GaojiuSimulation.sheetScope(p),createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),entries:{}};store.activeId=planId;
      if(save(keys.plans,store,'方案已创建。')){ui.planId=planId;ui.drafts.clear();render();}else updateStatus();
    } else if(form.id==='ad-rename-plan'){
      const name=clean(fd.get('name'),80);if(name)changePlan(plan=>{plan.name=name;},'方案名称已保存。',form);
    } else if(form.id==='ad-add-entry'){
      const schoolId=clean(fd.get('schoolId')),majorId=clean(fd.get('majorId')),groupCode=clean(fd.get('groupCode'),40),note=clean(fd.get('note'),600);
      if(clean(fd.get('majorSearch'))&&!majorId){ui.notice='请选择匹配专业，或清空专业搜索后仅添加院校。';ui.error=true;updateStatus();return;}
      if(!schoolById(schoolId)||majorId&&!majorById(majorId))return;
      changeManual({kind:'append',entry:{id:id(),schoolId,majorId,groupCode,note}},'意向已加入当前方案。',form);
    } else if(form.dataset.entryForm){
      const entryId=form.dataset.entryForm;
      const list=entries(currentPlan(plansState())), current=list.find(e=>e.id===entryId);
      if(!current){ui.notice='该志愿已移除，请刷新。';ui.error=true;updateStatus();return;}
      const note=changedField(form,'note')?clean(fd.get('note'),600):undefined;
      const message='专业组代码与核验笔记已保存。';
      if(changedField(form,'groupCode')){
        changeManual({kind:'regroup',id:entryId,code:clean(fd.get('groupCode'),40)},message,form,note);
      }else changePlan(plan=>{if(note!==undefined)plan.entries[entryId].note=note;},message,form);
    }
  });
  root.addEventListener('click',event=>{
    const button=event.target.closest('button');if(!button)return;
    if(button.hasAttribute('data-review-list')){
      reviewList();
    } else if(button.hasAttribute('data-review-back')){
      const next=root.querySelector('.rec-saved button')||root.querySelector('[data-rec-search]');
      next?.focus({preventScroll:true});next?.scrollIntoView({block:'center'});
    } else if(button.dataset.adPage){
      ui.page=Math.max(1,Number(button.dataset.adPage)||1);renderResults(routeInfo().path.split('/')[1]);root.querySelector('#ad-result-count')?.scrollIntoView({behavior:'smooth',block:'start'});
    } else if(button.dataset.adFavorite){
      const type=button.dataset.adFavorite,id=button.dataset.id;
      if(!['schools','majors'].includes(type))return;
      const f=favorites();f[type]||={};f[type][id]=!f[type][id];
      if(save(keys.favorites,f,f[type][id]?'已加入收藏。':'已取消收藏。'))render();else updateStatus();
    } else if(button.dataset.adSchool||button.dataset.adMajor){
      ui.pickSchool=button.dataset.adSchool||'';ui.pickMajor=button.dataset.adMajor||'';
      ui.notice='请在方案中核对院校、专业及生源省份，再加入意向。';ui.error=false;
      location.hash='admissions/plans';
    } else if(button.hasAttribute('data-ad-reset')){
      ui.query='';ui.province='';ui.category='';ui.level='';ui.onlyFavorites=false;ui.page=1;
      history.replaceState(null,'','#'+routeInfo().path);render();
    } else if(button.dataset.adRemove){
      changeManual({kind:'remove',id:button.dataset.adRemove},'意向已移除。');
    } else if(button.dataset.adMove){
      const entryId=button.dataset.id,direction=button.dataset.adMove;
      const plan=currentPlan(plansState());
      if(!plan)return;
      const result=GaojiuSimulation.stepChoice(entries(plan),!!GaojiuSimulation.sheetRules(plan),entryId,direction==='up'?-1:1);
      if(result.error){ui.notice=result.error;ui.error=true;updateStatus();return;}
      changePlan(p=>{result.next.forEach((e,order)=>{p.entries[e.id]={...e,order};});},'志愿意向顺序已保存。');
    } else if(button.hasAttribute('data-ad-delete-plan')){
      if(!canEdit()){render();return;}
      const store=plansState(),plan=currentPlan(store);if(!plan)return;store.plans[plan.id]=null;store.activeId=values(store.plans)[0]?.id||'';
      if(save(keys.plans,store,'方案已删除。')){ui.planId=store.activeId;ui.drafts.clear();render();}else updateStatus();
    } else if(button.hasAttribute('data-ad-export'))exportPlan();
  });
  function filterChoices(input) {
    const select=input.nextElementSibling;
    const query=input.value.trim().toLowerCase();
    let count=0;
    for(const option of select.options){
      if(!option.value)continue;
      option.disabled=option.hidden=!option.text.toLowerCase().includes(query);
      if(!option.hidden)count++;
      else if(option.selected)select.value='';
    }
    select.options[0].text=count?'请选择（'+count+' 项）':'无匹配，请修改关键词';
    if(!query&&input.name==='majorSearch')select.options[0].text='专业待确定';
  }
  root.addEventListener('input',event=>{
    if(ui.replacing)return;
    if(event.target.matches('#ad-add-entry input[type=search]'))filterChoices(event.target);
    if(event.target.id==='ad-search'){ui.page=1;ui.query=event.target.value;renderResults(routeInfo().path.split('/')[1]);}
    else if(event.target.closest('form')){
      const el=event.target, form=el.closest('form');
      if(form.id==='ad-profile-form' && el.name==='rank'){
        delete el.dataset.autoYear;
        el.dataset.manual='yes';
        describeRank(form);
      }
      if(form.id==='ad-profile-form' && ['score','province','year','track','subjects','examType','culture','artScore','batch','scoreMode'].includes(el.name)){
        if(el.name==='subjects' && el.checked && GaojiuSimulation.subjectMode(form.elements.province.value,form.elements.track.value)==='3+1+2'){
          for(const other of form.querySelectorAll('[name=subjects]:checked')){
            if(GaojiuSimulation.replacesFirst(el.value,other.value))other.checked=false;
          }
        }
        if(['score','province','year','track','examType','scoreMode'].includes(el.name)||(el.name==='subjects'&&['物理','历史'].includes(el.value))){
          form.elements.rank.value='';
          delete form.elements.rank.dataset.manual;
          delete form.elements.rank.dataset.autoYear;
        }
        subjectHint(form);
      }
      captureDraft(form);
    }
  });
  root.addEventListener('change',event=>{
    if(ui.replacing)return;
    const el=event.target;

    if(el.id==='ad-region-filter')ui.province=el.value;
    else if(el.id==='ad-level-filter')ui.level=el.value;
    else if(el.id==='ad-category-filter')ui.category=el.value;
    else if(el.id==='ad-favorites-filter'){ui.onlyFavorites=el.checked;if(!el.checked)history.replaceState(null,'','#'+routeInfo().path);}
    else if(el.id==='ad-plan-select'){
      const store=plansState();
      if(!store.plans?.[el.value]){el.value=ui.planId;return;}
      store.activeId=el.value;
      if(save(keys.plans,store,'已切换方案。')){ui.planId=el.value;ui.drafts.clear();render();}
      else{el.value=ui.planId;updateStatus();}
      return;
    }
    else {if(el.closest('form'))captureDraft(el.closest('form'));return;}
    ui.page=1;renderResults(routeInfo().path.split('/')[1]);
  });
  document.addEventListener('gaojiu:choices-status',()=>{const el=root.querySelector('[data-ad-sync]');if(el)el.textContent=window.GaojiuChoices.describe();});
  // A save receipt describes one version. A new value or a conflict supersedes
  // it, even when the plan ID is unchanged or the editor keeps its dirty fields.
  function expireReceipt(detail){
    const changed=key=>detail?.ownerChanged||!detail?.keys||detail.keys.includes(key);
    if(changed(keys.plans)||changed(keys.profile)){
      const filters=recommendationState?.filters;
      if(filters){delete filters.feedback;delete filters.returnTo;}
      if(ui.sheet)delete ui.sheet.message;
      root.querySelector('.rec-saved')?.remove();
    }
    if(!ui.receipt||!changed(ui.receipt.key))return;
    if(ui.notice===ui.receipt.text){
      ui.notice='';ui.error=false;
      const old=root.querySelector('.ad-status');
      if(old)old.outerHTML=status();
    }
    ui.receipt=null;
  }
  document.addEventListener('gaojiu:choices-changed',event=>{
    expireReceipt(event.detail);
    if(event.detail?.ownerChanged){disposeConflicts?.();disposeConflicts=null;}
    // Same-owner storage/sync notifications must not destroy a pending modal.
    // A different identity always takes the normal teardown path immediately.
    const form=root.querySelector('#ad-profile-form');
    if(form&&!event.detail?.ownerChanged&&!root.hidden&&ui.drafts.has(formKey(form))){
      profileConflict(form);
      if(!event.detail?.keys||event.detail.keys.some(k=>k===keys.profile||k===keys.plans))mountConflicts();
      return;
    }
    // Keep a deleted entry's draft before a stale dialog can reset planId.
    if(!event.detail?.ownerChanged)retainRemovedNotes();
    const open=root.querySelector('dialog.md-picker[open]');
    if(open&&!event.detail?.ownerChanged&&!root.hidden){
      const affected=event.detail?.keys;
      if(!affected||affected.includes(keys.profile)||affected.includes(keys.plans)){
        if(!open.hasAttribute('data-stale')){
          open.setAttribute('data-stale','');
          open.dispatchEvent(new Event('gaojiu:selection-stale'));
          const host=open.parentElement;
          open.addEventListener('close',()=>{
            if(host?.isConnected&&routeInfo().path==='admissions/plans'){
              ui.planId='';ui.notice='已载入其他页面更新的高考信息和方案。';ui.error=false;render();
            }
          },{once:true});
        }
      }
      return;
    }
    if(event.detail?.ownerChanged){removedNotes.clear();ui.interrupted=null;displayedPlan='';displayedTarget='';recommendationState=null;ui.sheet=null;ui.notice='';ui.error=false;ui.pickSchool='';ui.pickMajor='';ui.planId='';ui.drafts.clear();}
    else if(ui.drafts.size){
      if(!ui.error)ui.notice='账号资料有更新，正在编辑的内容仍在本页，尚未保存。';
    }
    else if(!event.detail?.keys||event.detail.keys.includes(keys.plans))ui.planId=plansState().activeId||'';
    if(ui.planId && !plansState().plans?.[ui.planId]){ui.planId='';ui.drafts.clear();ui.notice='该方案已在其他设备删除。';ui.error=false;}
    if(!root.hidden&&(!event.detail?.keys||event.detail.keys.some(k=>Object.values(keys).includes(k))))render();
  });
  window.GaojiuAdmissions={render,summary,getProfile};
})();
