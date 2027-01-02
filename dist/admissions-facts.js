(() => {
  'use strict';
  const provinces='北京 天津 河北 山西 内蒙古 辽宁 吉林 黑龙江 上海 江苏 浙江 安徽 福建 江西 山东 河南 湖北 湖南 广东 广西 海南 重庆 四川 贵州 云南 西藏 陕西 甘肃 青海 宁夏 新疆'.split(' ');
  const types={plan:'招生计划',admission:'投档 / 录取',rank:'一分一段',cutoff:'批次线',rule:'填报规则'};
  const pageSize=40;
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const value=text=>text===null||text===undefined||String(text).trim()===''?'未提供':String(text);
  const number=n=>Number.isFinite(Number(n))&&n!==null&&n!==''?Number(n).toLocaleString('zh-CN'):'未提供';
  const safeUrl=url=>{try{const u=new URL(url);return ['http:','https:'].includes(u.protocol)?u.href:'';}catch{return '';}};
  const external=(url,label)=>safeUrl(url)?'<a href="'+esc(safeUrl(url))+'" target="_blank" rel="noopener noreferrer">'+esc(label)+'</a>':'';
  const option=(v,label,current)=>'<option value="'+esc(v)+'"'+(String(v)===String(current)?' selected':'')+'>'+esc(label)+'</option>';
  const metadata=document.currentScript?.dataset;
  const simulationIntegrity=metadata?.simulationIndex;
  const fullIntegrity=metadata?.simulationManifest;
  const validDigest=value=>/^sha256-[A-Za-z0-9+/]{43}=$/.test(value||'');
  const pinned=validDigest(simulationIntegrity);
  // Only legacy entry pages have no integrity metadata at all. A missing
  // compact index changes the directory, never the checks on rank files.
  const legacy=[simulationIntegrity,fullIntegrity,metadata?.rankIntegrity].every(value=>value===undefined);
  const rankPins=new Map();
  for(const token of (metadata?.rankIntegrity||'').split(' ')){
    if(!token)continue;
    const [name,digest]=token.split(':');
    rankPins.set(name,!rankPins.has(name)&&/^[\w-]+\.json:sha256-[A-Za-z0-9+/]{43}=$/.test(token)?digest:null);
  }
  let manifestPromise,indexPromise,manifestReady=false;
  const provincePromises=new Map();
  const base=new URL('./admissions-db/',document.baseURI);
  async function fetchJson(url,integrity){
    const response=await fetch(url,integrity?{cache:'no-cache',integrity}:{cache:'no-cache'});
    if(!response.ok)throw new Error('数据文件暂时无法读取（'+response.status+'）');
    return response.json();
  }
  function shardUrl(file){
    try{
      const url=new URL(file.replace(/^\.?\/?admissions-db\//,''),base);
      if(url.origin===base.origin&&url.pathname.startsWith(base.pathname)&&url.pathname!==base.pathname)return url;
    }catch{/* An invalid file cannot be loaded. */}
  }
  function checkedDirectory(m){
    if(!Array.isArray(m?.provinces)||!m.provinces.length)throw new Error('数据目录格式异常');
    // Older entry pages can use the legacy, single-file province format.
    if(legacy)return m;
    const text=s=>typeof s==='string'&&s.trim().length>0;
    const seen=new Set();
    const fileOK=f=>text(f?.file)&&text(f.type)&&Object.hasOwn(types,f.type)&&
      Number.isInteger(f.year)&&f.year>0&&Number.isSafeInteger(f.records)&&f.records>=0;
    const entryOK=p=>{
      if(!text(p?.province)||seen.has(p.province))return false;
      seen.add(p.province);
      if(!Array.isArray(p.files))return false;
      const paths=new Set(),counts=new Map();
      for(const file of p.files){
        if(!fileOK(file))return false;
        const path=shardUrl(file.file)?.pathname;
        if(!path||paths.has(path))return false;
        paths.add(path);
        counts.set(file.type,(counts.get(file.type)??0)+file.records);
      }
      return p.counts===undefined||Object.keys(types).every(type=>(p.counts?.[type]??0)===(counts.get(type)??0));
    };
    if(!text(m.version)||!m.provinces.every(entryOK)||!m.provinces.some(p=>p.files.length)||
       !Array.isArray(m.sources)||!m.sources.length||!m.sources.every(s=>text(s?.id)&&text(s.title)&&text(s.url)))
      throw new Error('数据目录格式异常');
    return m;
  }
  function getManifest(){
    // Both the details and fallback paths share this cache. An unchecked
    // directory can omit the latest year even when each older file is valid.
    if(!legacy&&!validDigest(fullIntegrity))
      return Promise.reject(new Error('完整目录校验信息异常，请刷新页面后重试。'));
    if(!manifestPromise)manifestPromise=fetchJson(new URL('manifest.json',base),fullIntegrity).then(checkedDirectory).then(m=>{
      manifestReady=true;
      return m;
    }).catch(error=>{manifestPromise=null;throw error;});
    return manifestPromise;
  }
  // Scores and choices only need the shard directory and source links. Keep
  // the full manifest for attachment pages, mixed releases and failed reads.
  function simulationManifest(){
    if(indexPromise)return indexPromise;
    // A pending details request must never block a new score or plan lookup.
    if(manifestReady||!pinned)return getManifest();
    const url=new URL('../simulation-index.json',base);
    url.searchParams.set('v',simulationIntegrity.slice(7,23));
    indexPromise=fetchJson(url,simulationIntegrity).then(checkedDirectory)
      .catch(getManifest).catch(error=>{indexPromise=null;throw error;});
    return indexPromise;
  }
  function loadProvince(entry,manifest,state={}){
    const fileType=state.type==='quota'?'admission':state.type;
    const files=Array.isArray(entry?.files)?entry.files.filter(f=>(!fileType||f.type===fileType)&&(!state.year||String(f.year)===state.year)):entry?.file?[{file:entry.file}]:[];
    return Promise.all(files.map(part=>{
      const url=shardUrl(part.file);
      if(!url)throw new Error('省份数据地址无效');
      const verifyRank=!legacy&&part.type==='rank';
      const integrity=verifyRank?rankPins.get(part.file):undefined;
      if(verifyRank&&!integrity)throw new Error('位次文件校验信息缺失或重复');
      const key=String(manifest.version||manifest.updatedAt||'')+':'+url.href+':'+(integrity||'');
      if(!provincePromises.has(key))provincePromises.set(key,fetchJson(url,integrity).then(payload=>{
        if(!Array.isArray(payload.records))throw new Error('省份数据格式异常');
        return payload.records;
      }).catch(error=>{provincePromises.delete(key);throw error;}));
      return provincePromises.get(key);
    })).then(groups=>state.type==='quota'?groups.flat().filter(window.GaojiuMajorQuery.publishedQuota):groups.flat());
  }
  function linkFor(profile={},school=''){
    const params=new URLSearchParams();
    if(provinces.includes(profile.province))params.set('province',profile.province);
    if(school)params.set('school',school);
    return '#admissions/data'+(params.size?'?'+params:'');
  }
  function summaryShell(){
    return '<section class="ad-panel ad-facts-summary" data-facts-summary aria-live="polite"><div class="ad-section-heading"><h2>真实招生数据</h2><a class="ad-link" href="#admissions/data">进入数据查询</a></div><p class="ad-muted">正在读取已收录的省份、年份与数据类型…</p></section>';
  }
  function totals(manifest){
    const counts=Object.fromEntries(Object.keys(types).map(type=>[type,0]));
    for(const entry of manifest.provinces)for(const type of Object.keys(types))counts[type]+=Number(entry.counts?.[type])||0;
    return counts;
  }
  function notesText(notes){return Array.isArray(notes)?notes.filter(Boolean).join('；'):String(notes||'');}
  function updated(manifest){return manifest.updatedAt?String(manifest.updatedAt).slice(0,10):'未提供';}
  function planCoverageMarkup(manifest,profile){
    const count=manifest.totals?.planSchools;
    const catalogueCount=manifest.totals?.planCatalogueSchools;
    if(count===null||count===undefined||!Number.isFinite(Number(count)))return '';
    const names=Array.isArray(manifest.planSchoolNames)?manifest.planSchoolNames:[];
    const local=manifest.provinces.find(p=>p.province===profile.province);
    const examples=(local?.planSchoolNames?.length?local.planSchoolNames:manifest.planSchoolExamples||names).slice(0,6);
    const links=examples.map(name=>{
      const available=local?.planSchoolNames?.includes(name)?local:manifest.provinces.find(p=>p.planSchoolNames?.includes(name));
      const href=linkFor(available||profile,name);
      return '<a class="ad-link" href="'+esc(href+(href.includes('?')?'&':'?')+'type=plan')+'">'+esc(name)+'</a>';
    }).join('、');
    const years=Object.entries(manifest.planByYear||{}).sort(([a],[b])=>b-a).map(([year,s])=>'<span><strong>'+esc(year)+' 年</strong> '+number(s.records)+' 条 · '+(Number.isFinite(s.catalogueSchools)?number(s.catalogueSchools)+' 所目录院校':number(s.schools)+' 个原文院校名称')+' · '+number(s.provinces)+' 个生源省份有记录</span>').join('<br>');
    const headline=Number.isFinite(catalogueCount)?'可查询 '+number(catalogueCount)+' 所目录院校的计划记录':'已接入独立招生计划：'+number(count)+' 个原文院校名称';
    return '<div class="ad-facts-local"><p><strong>'+headline+'</strong></p>'+(years?'<p data-plan-years>'+years+'</p>':'')+(links?'<p>院校查询示例：'+links+'。点击可核对其计划。</p>':'')+'<p>院校数量按教育部目录名称精确匹配，尚未合并别名。原文保留 '+number(count)+' 个招生名称，含校区、定向等标注，不把这些名称当作独立高校数量。投档 / 录取表附带的计划数不计入此处。</p><p>有记录不表示该校在所有省份、所有年份的计划已齐全。请在查询页选择生源省份和年份，查看具体覆盖范围。</p></div>';
  }
  function summaryMarkup(manifest,profile){
    const counts=totals(manifest),covered=manifest.provinces.filter(e=>Object.values(e.counts||{}).some(n=>Number(n)>0)).length;
    const local=manifest.provinces.find(e=>e.province===profile.province);
    return '<div class="ad-section-heading"><div><p class="ad-eyebrow">官方公开资料 · 可追溯来源</p><h2>真实招生数据</h2></div><a class="ad-primary" href="'+esc(linkFor(profile))+'">查询招生数据</a></div><div class="ad-fact-stats">'+Object.entries(types).map(([type,label])=>'<div><strong>'+number(counts[type])+'</strong><span>'+label+(type==='plan'?'来源记录':'记录')+'</span></div>').join('')+'</div><p class="ad-muted">'+covered+' 个省份有已收录记录 · 数据整理日期 '+esc(updated(manifest))+'。记录量不代表覆盖完整度。</p>'+planCoverageMarkup(manifest,profile)+(local?'<p class="ad-facts-local">'+esc(profile.province)+'已收录年份：'+esc((local.years||[]).join('、')||'暂无')+'。'+esc(notesText(local.notes))+'</p>':'')+'<p class="ad-source">'+esc(manifest.coverageNote||'各省、年份与批次覆盖不同；未出现的院校或专业不表示不招生。')+' 历史数据供核对参考，正式报考以当年官方发布为准。</p>';
  }
  function errorMarkup(message){return '<div class="ad-empty" role="alert"><h3>数据暂时未加载成功</h3><p>'+esc(message||'请检查网络连接后重试。')+'</p><button class="ad-secondary" data-facts-retry type="button">重新加载</button></div>';}
  function mountSummary(root,profile={}){
    const target=root.querySelector('[data-facts-summary]');if(!target)return;
    if(window.GaojiuAdmissionsPreview?.manifest){
      target.innerHTML=summaryMarkup(window.GaojiuAdmissionsPreview.manifest,profile);
      return;
    }
    const hash=location.hash;
    const current=()=>target.isConnected&&location.hash===hash;
    const load=()=>{
      getManifest().then(manifest=>{if(current())target.innerHTML=summaryMarkup(manifest,profile);}).catch(error=>{if(current())target.innerHTML=errorMarkup(error.message);});
    };
    target.addEventListener('click',event=>{if(event.target.closest('[data-facts-retry]')){target.innerHTML='<p class="ad-muted">正在重新读取数据目录…</p>';load();}});
    load();
  }
  function shell(){
    return '<div class="ad-stack" data-facts-view><section class="ad-panel"><p class="ad-eyebrow">按生源省份核对真实记录</p><h2>招生数据查询</h2><p class="ad-muted" role="status">正在读取数据目录…</p></section></div>';
  }
  function readQuery(profile,manifest){
    const query=new URLSearchParams(location.hash.split('?')[1]||'');
    const province=provinces.includes(query.get('province'))?query.get('province'):(provinces.includes(profile.province)?profile.province:'湖南');
    const type=Object.hasOwn(types,query.get('type'))||query.get('type')==='quota'?query.get('type'):'';
    if(type==='quota'&&(!window.GaojiuMajorQuery?.publishedQuota||query.get('major')))throw Error('投档表查询需要按原专业名称检索，请从招生计划页重新选择。');
    const major=['rank','cutoff','rule'].includes(type)?'':query.get('major')||'';
    const subject=major?(window.GaojiuAdmissionsData?.majors||[]).find(m=>m.code===major):null;
    if(major&&(!subject||!window.GaojiuMajorQuery?.majorCodeLookup))throw Error('专业目录或查询工具不可用，请返回查专业重新选择。');
    const from=type==='quota'&&query.get('fromMajor');
    const back=from&&(window.GaojiuAdmissionsData?.majors||[]).find(m=>m.code===from&&m.name===query.get('q'));
    const relation=major&&type==='plan'&&['member','direct'].includes(query.get('relation'))?query.get('relation'):'';
    const printed=type==='plan'&&query.get('school')&&query.get('printed')==='1'?'1':'';
    return {province,type,major,subject,relation,printed,fromMajor:back?.code||'',year:query.get('year')||'',category:query.get('category')||'',q:query.get('q')||query.get('search')||'',school:query.get('school')||'',page:Math.max(1,parseInt(query.get('page'),10)||1)};
  }
  function navigate(state,changes={}){
    const next={...state,...changes},query=new URLSearchParams();
    if(next.q!==state.q)next.fromMajor='';
    if(next.type!=='plan'||!next.school||next.school!==state.school)next.printed='';
    if(next.type==='plan'&&next.fromMajor){next.major=next.fromMajor;next.q='';}
    if(next.type!=='quota')next.fromMajor='';
    if(['rank','cutoff','rule'].includes(next.type))next.major='';
    if(!next.major||next.type!=='plan')next.relation='';
    for(const field of ['province','year','type','category','q','school','printed','major','fromMajor','relation','page'])if(next[field]&&!(field==='page'&&Number(next[field])===1))query.set(field,String(next[field]));
    location.hash='admissions/data?'+query;
  }
  function filterMarkup(state,entry,records,loading){
    const years=[...new Set([...(entry?.years||[]).map(String),...records.map(r=>String(r.year||'')).filter(Boolean),...(state.year?[state.year]:[])])].sort((a,b)=>Number(b)-Number(a));
    const categories=[...new Set(records.filter(r=>(!state.year||String(r.year)===state.year)&&(!state.type||state.type==='quota'||r.type===state.type)).map(r=>r.category).filter(Boolean))].sort();
    if(state.category&&!categories.includes(state.category))categories.unshift(state.category);
    return '<section class="ad-panel"><div class="ad-section-heading"><div><p class="ad-eyebrow">按生源省份核对真实记录</p><h2>招生数据查询</h2></div><a class="ad-link" href="#admissions/data?'+new URLSearchParams({province:state.province})+'" data-facts-coverage>全国覆盖情况</a></div><p class="ad-muted">选择生源省份，而非院校所在地。历史记录不代表当年招生承诺；本页不计算录取概率。</p><form class="ad-facts-form" data-facts-form><label>生源省份<select name="province">'+provinces.map(p=>option(p,p,state.province)).join('')+'</select></label><label>数据年份<select name="year">'+option('','全部已收录年份',state.year)+years.map(y=>option(y,y+' 年',state.year)).join('')+'</select></label><label>数据类型<select name="type">'+option('','全部类型',state.type)+Object.entries(types).map(([type,label])=>option(type,label,state.type)).join('')+(state.type==='quota'||(!state.major&&window.GaojiuMajorQuery?.hasFilingTable?.(state.province,state.year))?option('quota','投档表列计划数',state.type):'')+'</select></label><label>科类<select name="category"'+(loading?' disabled':'')+'>'+option('','全部科类',state.category)+categories.map(c=>option(c,c,state.category)).join('')+'</select></label><label class="ad-facts-search">关键词<input type="search" name="q" maxlength="160" value="'+esc(state.q)+'" placeholder="院校、专业、批次、专业组代码或规则"></label><button class="ad-primary" type="submit">查询</button></form>'+(state.school?'<p class="ad-facts-scope">'+(state.printed?'按招生原名精确查询':'当前院校（保留校区，兼容全半角括号）')+' <strong>'+esc(state.school)+'</strong><button class="ad-link" type="button" data-facts-clear-school>取消院校限定</button></p>':'')+'<p class="ad-source">年份默认显示已收录历史数据；可切换到具体年份。不同年份、科类、批次和轮次请分别比较。</p></section>';
  }
  function provinceNote(state,entry){
    const missing=Object.entries(types).filter(([type])=>!Number(entry?.counts?.[type])).map(([,label])=>label);
    const years=Object.entries(entry?.planByYear||{}).filter(([year])=>!state.year||year===state.year).map(([year,s])=>year+' 年：'+number(s.records)+' 条 / '+(Number.isFinite(s.catalogueSchools)?number(s.catalogueSchools)+' 所目录院校':number(s.schools)+' 个原文院校名称')).join('；');
    return '<section class="ad-facts-coverage-note"><strong>'+esc(state.province)+' · '+(missing.length===5?'暂无已收录记录':'部分数据已收录')+'</strong><p>'+esc(notesText(entry?.notes)||'请按具体年份与批次核对，当前记录不代表完整覆盖。')+'</p>'+(years?'<p data-province-plan-years>独立招生计划（院校按目录名称精确匹配）：'+esc(years)+'。</p>':'')+(missing.length?'<p>尚未收录类型：'+missing.join('、')+'。</p>':'')+'</section>';
  }
  function sourceMap(manifest){return new Map((manifest.sources||[]).map(source=>[source.id,source]));}
  function sourceMarkup(record,sources){
    const source=sources.get(record.sourceId)||{},url=record.sourceUrl||source.url;
    const page=Number.isSafeInteger(record.rawPage)&&record.rawPage>0?source.imagePages?.[record.rawPage-1]:null;
    const picture=page&&page.page===record.rawPage?page.url:null;
    const attachment=picture||source.assetUrl||source.attachmentUrl;
    return '<div class="ad-facts-source">'+(external(url,source.title||record.sourceTitle||'查看原始发布')||'<span>来源链接未提供</span>')+(attachment&&attachment!==url?'<span>'+external(attachment,picture?'原表第 '+record.rawPage+' 页':'原始附件')+'</span>':'')+(record.type==='plan'&&source.degreeSourceUrl?'<span>'+external(source.degreeSourceUrl,'核对学历层次依据')+'</span>':'')+'<small>'+esc([source.year?source.year+' 年':'',source.notes||''].filter(Boolean).join(' · '))+'</small></div>';
  }
  function detailsMarkup(r,member){
    const fields=[['招生类型',r.admissionType],['招生层级',({school:'院校',group:'专业组',major:'专业'})[r.level]||r.level],['学历层次',r.educationLevel],['原文院校名称',r.schoolNameRaw],['原文院校所在地',r.schoolPublishedCity],['院校代码',r.schoolCode],['院校代码口径',r.schoolCodeSystem],['专业组代码',r.groupCode],...(r.groupSource?[['专业组补证',r.groupSource]]:[]),['专业名称',r.majorName],['专业代码',r.majorCode],['报名专业代码',r.applicationMajorCode],...(r.universityPrintedCode?[['校表专业代码（仅供核对）',r.universityPrintedCode]]:[]),...(String(r.universityMajorCode??'').trim()?[['校表专业代号（仅供核对）',r.universityMajorCode]]:[]),[window.GaojiuMajorQuery?.publishedQuota?.(r)?'投档表列计划数':member?'大类合计':'招生人数',r.planCount],['计划口径',r.quotaScope],['原文计划数',r.planCountOriginal],['选科要求',r.subjectRequirements],['学费',r.tuition],['校区',r.campus],['学制',r.studyLength||r.duration],['最低分',r.minScore],['最高分',r.maxScore],['平均分',r.averageScore],['录取人数',r.admittedCount],['最低位次',r.minRank],['分数 / 分数段',r.scoreLabel||r.score],['本段人数',r.count],['累计人数',r.cumulative],['原始位置',r.sourceLocator||(r.rawPage?'原文第 '+r.rawPage+' 页':r.rawRow?'原表第 '+r.rawRow+' 行':'')]];
    return '<details class="ad-facts-detail"><summary>查看完整字段</summary><dl>'+fields.map(([label,v])=>'<div><dt>'+label+'</dt><dd>'+esc(value(v))+'</dd></div>').join('')+'</dl>'+(r.text?'<p class="ad-facts-text">'+esc(r.text)+'</p>':'')+'</details>';
  }
  function scopeMarkup(r){return '<strong>'+esc(r.schoolName||r.majorName||(r.type==='rank'?'分数段':types[r.type]||'招生记录'))+'</strong>'+(r.schoolCode?'<small>院校代码 '+esc(r.schoolCode)+'</small>':'')+(r.groupCode?'<small>专业组 '+esc(r.groupCode)+'</small>':'')+(r.groupName?'<small>'+esc(r.groupName)+'</small>':'')+(r.schoolName&&r.majorName?'<small>'+esc(r.majorName)+(r.majorCode?'（'+esc(r.majorCode)+'）':'')+'</small>':'');}
  function metricsMarkup(r,member){
    const metric=(label,v,unit='')=>'<span><small>'+label+'</small><strong>'+esc(value(v))+(v!==null&&v!==undefined&&String(v).trim()!==''?unit:'')+'</strong></span>';
    if(r.type==='plan')return '<div class="ad-facts-metrics">'+(r.quotaScope?metric('计划口径',r.quotaScope):'')+(r.quotaScope&&r.planCount===undefined?metric('本省计划人数','未单列'):metric(member?'大类合计':'招生人数',r.planCount,' 人'))+metric('选科要求',r.subjectRequirements)+'</div>';
    if(r.type==='rank')return '<div class="ad-facts-metrics">'+metric(r.scoreLabel?'分数段':'分数',r.scoreLabel||r.score,r.scoreLabel?'':' 分')+metric('本段人数',r.count,' 人')+metric('累计人数',r.cumulative,' 人')+'</div>'+(r.text?'<p class="ad-facts-text">'+esc(r.text)+'</p>':'');
    if(r.type==='rule')return '<p class="ad-facts-text">'+esc(value(r.text))+'</p>';
    const quota=window.GaojiuMajorQuery?.publishedQuota?.(r)?metric('投档表列计划数',r.planCount,' 人'):'';
    const filing=r.type==='admission'&&r.resultKind==='filing';
    const groupPlan=filing&&r.level==='group'&&Number.isInteger(r.groupPlanCount)?metric('专业组计划数',r.groupPlanCount,' 人'):'';
    const filed=filing&&Object.hasOwn(r,'filedCount')?metric('投档人数',r.filedCount,' 人'):'';
    const line=filing&&r.batchCutoff!=null?metric('批次线',r.batchCutoff,' 分'):'';
    const label=r.type==='cutoff'?'分数线':filing?'投档最低分':'最低分';
    const rankLabel=filing?'投档最低位次':'最低位次';
    return '<div class="ad-facts-metrics">'+quota+groupPlan+filed+line+metric(label,r.minScore??r.score,' 分')+
      (r.type==='cutoff'?'':metric(rankLabel,r.minRank))+'</div>'+(r.text?'<p class="ad-facts-text">'+esc(r.text)+'</p>':'');
  }
  // Source-specific notes stay separate from the original, searchable fields.
  function reviewMarkup(r,sources){
    const notes=sources.get(r.sourceId)?.reviewNotes;
    if(!notes||!Object.hasOwn(notes,r.id))return '';
    const note=notes[r.id];
    if(!note||typeof note.text!=='string'||!note.text.trim())return '';
    let more=note.url?external(note.url,'核对学校公布的组内专业'):'';
    if(note.school&&note.major){
      const type=r.type==='plan'?'admission':'plan';
      const params=new URLSearchParams({province:r.province,year:String(r.year),category:r.category,type,school:note.school,q:note.major});
      more='<a class="ad-link" href="#admissions/data?'+esc(params.toString())+'">'+(type==='plan'?'对照两项招生计划':'对照两条投档记录')+'</a>';
    }
    if(note.compareMajor===true&&r.level==='major'&&r.majorName&&r.schoolName&&r.category&&r.year&&r.province&&['plan','admission'].includes(r.type)){
      const type=r.type==='plan'?'admission':'plan';
      const params=new URLSearchParams({province:r.province,year:String(r.year),category:r.category,type,school:r.schoolName,q:r.majorName});
      more='<a class="ad-link" href="#admissions/data?'+esc(params.toString())+'">'+(type==='plan'?'查看同名招生计划':'查看同名专业录取')+'</a>';
    }
    if(note.planUrl)more+=' '+external(note.planUrl,'查看校方补充说明');
    if(note.codeUrl)more+=' '+external(note.codeUrl,'核对省编院校代号');
    if(r.type==='plan'&&Array.isArray(note.supplementaryPlans)){
      for(const entry of note.supplementaryPlans){
        if(!entry||entry.phase!=='supplementary'||entry.province!==r.province||entry.year!==r.year||
          entry.category!==r.category||!Number.isSafeInteger(entry.planCount)||entry.planCount<1)continue;
        const title=entry.round+'（代号'+entry.majorCode+'，'+entry.planCount+'人，第'+entry.page+'页）';
        more+=' '+external(entry.url+'#page='+entry.page,title);
      }
    }
    if(note.crossSourceUrl&&(r.type==='plan'||r.type==='admission'))more+=' '+external(note.crossSourceUrl,r.type==='plan'?'查看省考试院投档原表':'查看校方招生计划原表');
    if(note.retrospectiveUrl&&r.type==='admission')more+=' '+external(note.retrospectiveUrl,'核对校方录取回顾的计划数列');
    if(note.charterUrl&&(r.type==='plan'||r.type==='admission'))more+=' '+external(note.charterUrl,'核对学校招生章程');
    if(note.feeUrl)more+=' '+external(note.feeUrl,'核对学校招生章程');
    return '<p data-ad-review class="ad-source">'+esc(note.text)+(more?' '+more:'')+'</p>';
  }
  function recordRow(r,sources,member,major){
    const levelNote=major&&!member&&r.type==='plan'&&!r.educationLevel&&!/本科|专科|高职/.test(r.batch||'')
      ?'<small class="ad-facts-type">同名线索 · 层次待核</small>':'';
    const cell=(label,content,cls='')=>'<td data-label="'+label+'" class="'+cls+'">'+content+'</td>';
    const badge=member?'<strong class="ad-facts-type">大类包含 · '+esc(member)+'</strong><small>分专业人数未公布。具体分流以学校规定为准。</small>':'';
    return (member?'<tr data-member-plan>':'<tr>')+cell('年份 / 科类','<strong>'+esc(value(r.year))+' 年</strong><small>'+esc(value(r.category))+'</small><span class="ad-facts-type">'+esc(types[r.type]||r.type)+'</span>')+cell('院校 / 对象',scopeMarkup(r)+badge+levelNote)+cell('批次 / 轮次',esc(value(r.batch))+(r.admissionType?'<small>'+esc(r.admissionType)+'</small>':'')+(r.round?'<small>'+esc(r.round)+'</small>':''))+cell('数据 / 详情',metricsMarkup(r,member)+reviewMarkup(r,sources)+detailsMarkup(r,member),'ad-facts-data')+cell('原始来源',sourceMarkup(r,sources),'ad-facts-origin')+'</tr>';
  }
  function filterRecords(records,state){
    const query=state.q.trim().toLowerCase();
    const namedQuery=query&&window.GaojiuMajorQuery?.schoolNameFilter?.(state.q.trim(),window.GaojiuAdmissionsData?.schools||[]);
    const lookup=state.major&&window.GaojiuMajorQuery.majorCodeLookup(window.GaojiuAdmissionsData.majors,window.GaojiuAdmissionsData.schools);
    const members=state.major&&window.GaojiuMajorQuery.memberPlanLookup(window.GaojiuAdmissionsData.majors);
    const grouped=new Set();
    const matchesSchool=state.school&&window.GaojiuMajorQuery?.schoolNameFilter?.(state.school,window.GaojiuAdmissionsData?.schools||[],state.printed?'printed':'lookup');
    const relevant=records.filter(r=>(!state.year||String(r.year)===state.year)&&(!state.type||state.type==='quota'||r.type===state.type)&&(!state.category||r.category===state.category)&&(!state.school||(matchesSchool?matchesSchool(r.schoolName,r):r.schoolName===state.school))&&(!query||namedQuery?.(r.schoolName,r)||[r.schoolName,r.schoolCode,r.groupCode,r.groupName,r.majorName,r.majorCode,r.category,r.batch,r.round,r.admissionType,r.subjectRequirements,r.text,r.score].join(' ').toLowerCase().includes(query)));
    const matched=!state.major?relevant:relevant.filter(r=>{
      if(lookup(r)===state.major)return true;
      if(r.type!=='plan'||!members(r).includes(state.major)||grouped.has(r.id))return false;
      grouped.add(r.id);
      return true;
    });
    const filtered=state.relation?matched.filter(r=>grouped.has(r.id)===(state.relation==='member')):matched;
    return {filtered,grouped,total:matched.length};
  }
  async function otherPlans(state,manifest){
    if(!state.major)return null;
    try{
      const index=await fetchJson(new URL('../major-coverage.json',base));
      if(index.version!==manifest.version||!index.byCode)return null;
      if(typeof index.byCode!=='object'||Array.isArray(index.byCode))return null;
      const rows=Object.hasOwn(index.byCode,state.major)?index.byCode[state.major]:[];
      const pending=index.unresolved?.[state.major]??[];
      const member=index.byMember?.[state.major]??[];
      const valid=window.GaojiuMajorQuery.validSummaries;
      return valid(rows,provinces)&&valid(pending,provinces)&&valid(member,provinces)?{rows,pending,member}:null;
    }catch{return null;}
  }
  function majorMarkup(state,summaries,profile){
    const entries=summaries?.rows??null;
    const pending=(summaries?.pending||[]).map(([province,year,,schools])=>{
      const school=schools[0],params=new URLSearchParams({province,year,type:'plan',school,q:state.subject.name});
      return '<li><a class="ad-link" href="#admissions/data?'+esc(params)+'">'+esc(province)+' · '+esc(year)+' 年 · '+esc(school)+'</a></li>';
    });
    const clues=pending.length?'<div data-unresolved-level><strong>同名计划，层次待核</strong><p>原表只标明本科，无法区分普通本科与职业本科。以下线索未计入本专业结果，可查看原表核实。</p><ul>'+pending.join('')+'</ul></div>':'';
    if(!state.major)return '';
    const title=esc(state.subject.name)+' · '+esc(state.major)+' · '+esc(state.subject.levelLabel);
    const scope=esc(state.province)+'生源 · '+(state.year?esc(state.year)+' 年':'全部已收录年份');
    const fallback=!provinces.includes(profile.province)&&!new URLSearchParams(location.hash.split('?')[1]).has('province');
    const keyword=new URLSearchParams({province:state.province,type:'plan',q:state.subject.name});
    if(state.year)keyword.set('year',state.year);
    const options=(entries||[]).filter(([p,y])=>p!==state.province||state.year&&String(y)!==state.year||state.type!=='plan');
    const links=options.map(([province,year,count,names])=>{
      const params=new URLSearchParams({province,year,type:'plan',major:state.major,relation:'direct'});
      return '<li><a class="ad-link" href="#admissions/data?'+esc(params)+'">'+esc(province)+' · '+esc(year)+' 年 · '+number(count)+' 条</a> '+esc(names.join('、'))+(count>names.length?' 等':'')+'</li>';
    });
    const groups=(summaries?.member||[]).filter(([p,y])=>p!==state.province||state.year&&String(y)!==state.year||state.type!=='plan');
    const groupNav=groups.length?'<details data-member-other><summary>其他生源地或年份的大类包含计划</summary><ul>'+groups.map(([province,year,count,names])=>{
      const params=new URLSearchParams({province,year,type:'plan',major:state.major,relation:'member'});
      return '<li><a class="ad-link" href="#admissions/data?'+esc(params)+'">'+esc(province)+' · '+esc(year)+' 年 · '+number(count)+' 条</a> '+esc(names.join('、'))+'</li>';
    }).join('')+'</ul></details>':'';
    const nav=entries===null?'<p class="ad-muted">其他省份与年份的计划索引暂不可用，可手动切换生源地或年份。</p>':
      links.length?'<p><strong>其他生源地或年份的同名计划</strong> · 切换后单独查看，不修改高考信息。</p><ul>'+links.slice(0,4).join('')+'</ul>'+
        (links.length>4?'<details><summary>更多生源地与年份</summary><ul>'+links.slice(4).join('')+'</ul></details>':''):
        '<p class="ad-muted">未找到其他省份或年份的同名计划。未收录不代表不招生。</p>';
    return '<section class="ad-panel" data-major-scope><div class="ad-section-heading"><h3>'+title+'</h3><button type="button" class="ad-link" data-clear-major>取消专业限定</button></div>'+
      '<p>'+scope+(fallback?'（未选择生源地，默认湖南）':'')+'</p><p class="ad-muted">单列计划按原表专业名检索，层次待核的同名线索请查阅原文。另列校方明确包含本专业的大类。大类人数由成员专业共享，不能相加。目录代码不等于当地报名代码，请以招生原文为准。</p>'+
      '<a class="ad-link" href="#admissions/data?'+esc(keyword)+'">用关键词另查大类、方向和备注</a>'+clues+groupNav+nav+'</section>';
  }
  function filingMarkup(state){
    if(state.type!=='quota'&&state.type!=='plan')return '';
    const available=window.GaojiuMajorQuery?.hasFilingTable?.(state.province,state.year);
    if(!available&&state.type!=='quota')return '';
    const filing=state.type==='quota';
    const params=new URLSearchParams({province:state.province,type:filing?'plan':'quota'});
    for(const field of ['year','school','q'])if(state[field])params.set(field,state[field]);
    if(state.major){
      if(state.q)return '';
      params.set('q',state.subject.name);
      params.set('fromMajor',state.major);
    }else if(state.fromMajor){
      params.delete('q');
      params.set('major',state.fromMajor);
    }
    const link='<a class="ad-link" '+(filing?'data-plan-link':'data-filing-link')+' href="#admissions/data?'+esc(params)+'">'+
      (filing?'返回独立招生计划':state.major?'用“'+esc(state.subject.name)+'”作关键词另查投档表（不限层次）':'查看投档表列计划数')+'</a>';
    const scope=state.province==='贵州'?'贵州普通类本科和高职（专科）批投档（计划数含调整）':
      state.province==='浙江'?'浙江普通类第一段平行投档':'山东普通类常规批第 1 次志愿投档';
    const note=available?scope+'表中公布的专业计划数可能与首次计划不同，不代表实际录取人数。两份数据请勿相加。':'当前筛选范围没有已收录的投档计划表。可查浙江 2025、2026 年，或山东、贵州 2025 年。';
    return '<section class="ad-panel" '+(filing?'data-filing-view':'data-filing-note')+'><strong>'+(filing?'投档表列计划数':'另查投档时的专业计划')+'</strong><p class="ad-muted">'+note+(state.category?' 切换后请按另一张表的科类重新筛选。':'')+'</p>'+link+'</section>';
  }
  function resultsMarkup(records,state,manifest){
    const {filtered,grouped,total}=filterRecords(records,state);
    const tabs=state.type==='plan'&&state.major&&(grouped.size||state.relation)?'<div class="ad-member-tabs" role="group" aria-label="计划匹配方式">'+
      [['','全部',total],['direct','专业单列',total-grouped.size],['member','大类包含',grouped.size]].map(([key,title,n])=>
        '<button type="button" class="'+(state.relation===key?'ad-primary':'ad-secondary')+'" aria-pressed="'+(state.relation===key)+'" data-relation="'+key+'">'+title+' '+number(n)+'</button>').join('')+'</div>':'';
    const pageCount=Math.max(1,Math.ceil(filtered.length/pageSize)),page=Math.min(state.page,pageCount),start=(page-1)*pageSize,sources=sourceMap(manifest);
    const pages='<nav class="ad-pagination" aria-label="招生数据分页"><button class="ad-secondary" data-facts-page="'+(page-1)+'" type="button"'+(page===1?' disabled':'')+'>上一页</button><span>第 '+page+' / '+pageCount+' 页</span><button class="ad-secondary" data-facts-page="'+(page+1)+'" type="button"'+(page===pageCount?' disabled':'')+'>下一页</button></nav>';
    return '<section class="ad-facts-results"><div class="ad-section-heading"><h3>查询结果</h3><p class="ad-muted" role="status">共 '+number(filtered.length)+' 条'+(filtered.length?' · 显示 '+(start+1)+'–'+Math.min(start+pageSize,filtered.length)+' 条':'')+'</p></div>'+tabs+(filtered.length?'<div class="ad-facts-table-wrap"><table class="ad-facts-table"><caption class="ad-visually-hidden">'+esc(state.province)+'招生数据查询结果</caption><thead><tr><th scope="col">年份 / 科类</th><th scope="col">院校 / 对象</th><th scope="col">批次 / 轮次</th><th scope="col">数据 / 详情</th><th scope="col">原始来源</th></tr></thead><tbody>'+filtered.slice(start,start+pageSize).map(r=>recordRow(r,sources,grouped.has(r.id)?state.subject.name:'',state.major)).join('')+'</tbody></table></div>'+pages:'<div class="ad-empty"><h3>当前条件下没有已收录记录</h3><p>这不代表该院校或专业不招生。可切换年份、类型、科类或关键词，再查官方发布。</p><button class="ad-secondary" data-facts-reset type="button">清除筛选条件</button></div>')+'<p class="ad-source">“未提供”表示该条原始资料未提供该字段。投档最低分与最终录取最低分的口径可能不同，请打开来源核对。表内保留原始科类、批次及轮次名称。同一计划可能由不同来源重复发布，招生人数不能跨来源直接相加。</p></section>';
  }
  function coverageMarkup(manifest){
    const entries=new Map(manifest.provinces.map(p=>[p.province,p]));
    return '<details class="ad-panel ad-facts-national" data-facts-national><summary><span>全国 31 省份数据覆盖</span><span class="ad-muted">查看年份、记录量与缺项</span></summary><p class="ad-muted">有记录不等于完整覆盖。以下数字为已收录的数据条数；“未收录”不表示该省未公布数据。</p><div class="ad-coverage-scroll" role="region" aria-label="全国数据覆盖表，可横向滚动" tabindex="0"><table class="ad-coverage-table"><thead><tr><th scope="col">生源省份</th><th scope="col">已收录年份</th>'+Object.values(types).map(label=>'<th scope="col">'+label+'</th>').join('')+'<th scope="col">覆盖说明</th></tr></thead><tbody>'+provinces.map(province=>{
      const p=entries.get(province),missing=Object.entries(types).filter(([type])=>!Number(p?.counts?.[type])).map(([,label])=>label),has=missing.length<5;
      const note=(has?'部分收录。':'暂无已收录记录。')+(Number.isFinite(Number(p?.planCatalogueSchoolCount))?' 独立招生计划精确匹配 '+number(p.planCatalogueSchoolCount)+' 所目录院校。':'')+notesText(p?.notes)+(missing.length?' 尚未收录：'+missing.join('、')+'。':'');
      return '<tr><th scope="row"><a href="'+esc(linkFor({province}))+'">'+province+'</a></th><td>'+esc((p?.years||[]).join('、')||'未收录')+'</td>'+Object.keys(types).map(type=>'<td>'+((Number(p?.counts?.[type])||0)>0?number(p.counts[type]):'<span class="ad-muted">未收录</span>')+'</td>').join('')+'<td>'+esc(note)+'</td></tr>';
    }).join('')+'</tbody></table></div><p class="ad-source">整理日期 '+esc(updated(manifest))+' · '+esc(manifest.coverageNote||'各类型按公开来源逐步整理，具体范围以原始发布为准。')+'</p></details>';
  }
  function printedDirectory(target,state){
    const search=window.GaojiuMajorQuery?.printedPlans;
    if(!search||state.major||state.type&&state.type!=='plan')return;
    const related=state.school?search(state.school,true):[];
    const panel=document.createElement('details');
    panel.className='ad-panel';
    panel.setAttribute('data-printed-directory','');
    panel.innerHTML='<summary>按招生原名查计划'+(related.length?' · 相关原表 '+related.length+' 组':'（含历史前身、分校区等）')+'</summary>'+
      '<p>这里单独列出没有并入普通高校目录的招生记录。点击原名可切换生源地和年份，不修改高考信息。请核对原报名代码和办学地点。</p>'+
      '<label class="ad-facts-form">招生原名或相关院校<input type="search" placeholder="输入校名查找" maxlength="100"></label>'+
      '<p class="ad-muted" role="status"></p><div style="max-height:22rem;overflow:auto"></div>';
    const field=panel.querySelector('input'),list=panel.lastElementChild;
    const show=items=>{
      panel.querySelector('[role=status]').textContent=items.length?'找到 '+items.length+' 组省份与年份记录':'未找到相关原名，可清空输入查看全部。';
      list.innerHTML=items.map(({raw,scope,province,year,count})=>{
        const params=new URLSearchParams({school:raw,province,year,type:'plan',printed:'1'});
        return '<p><a class="ad-link" href="#admissions/data?'+esc(params)+'">'+esc(raw)+' · '+esc(province)+' · '+esc(year)+' 年 · '+number(count)+' 条</a> <small>'+esc(scope)+'</small></p>';
      }).join('');
    };
    field.value=related.length?state.school:state.q;
    let ready=false;
    // Keep predecessor records under their printed names. Surface direct links
    // for this origin and year without merging them into the present school.
    const historical=related.filter(item=>item.scope==='历史前身'&&item.related===state.school&&
      item.province===state.province&&(!state.year||String(item.year)===state.year));
    if(historical.length){
      show([...historical,...related.filter(item=>!historical.includes(item))]);
      ready=true;
      panel.open=true;
    }
    panel.addEventListener('toggle',()=>{
      if(panel.open&&!ready){show(related.length?related:search(field.value));ready=true;}
    });
    field.addEventListener('input',()=>{ready=true;show(search(field.value));});
    target.querySelector('[data-facts-form]').closest('section').after(panel);
  }
  function mount(root,profile={}){
    const target=root.querySelector('[data-facts-view]');if(!target)return;
    const hash=location.hash,current=()=>target.isConnected&&location.hash===hash;
    let state,manifest;
    const load=async()=>{
      try{
        manifest=await getManifest();if(!current())return;
        state=readQuery(profile,manifest);
        const entry=manifest.provinces.find(p=>p.province===state.province);
        target.innerHTML=filterMarkup(state,entry,[],true)+provinceNote(state,entry)+'<div data-facts-loaded aria-busy="true"><p class="ad-panel ad-muted" role="status">正在加载'+esc(state.province)+'数据…</p></div>'+coverageMarkup(manifest);
        const [records,entries]=await Promise.all([loadProvince(entry,manifest,state),otherPlans(state,manifest)]);if(!current())return;
        target.innerHTML=filterMarkup(state,entry,records,false)+majorMarkup(state,entries,profile)+filingMarkup(state)+resultsMarkup(records,state,manifest)+provinceNote(state,entry)+coverageMarkup(manifest);
        printedDirectory(target,state);
      }catch(error){if(current()){
        const loaded=target.querySelector('[data-facts-loaded]');
        if(loaded){loaded.removeAttribute('aria-busy');loaded.innerHTML=errorMarkup(error.message);}else target.innerHTML=errorMarkup(error.message);
      }}
    };
    target.addEventListener('submit',event=>{
      const form=event.target.closest('[data-facts-form]');if(!form||!state)return;
      event.preventDefault();event.stopPropagation();
      navigate(state,{...Object.fromEntries(new FormData(form)),page:1});
    });
    target.addEventListener('change',event=>{
      if(event.target.tagName==='SELECT'&&event.target.closest('[data-facts-form]')&&state){event.stopPropagation();navigate(state,{[event.target.name]:event.target.value,...(event.target.name==='province'?{year:state.major?state.year:'',category:'',type:state.type}:{}),...(event.target.name==='year'||event.target.name==='type'?{category:''}:{}),page:1});}
    });
    target.addEventListener('click',event=>{
      const button=event.target.closest('button'),coverage=event.target.closest('[data-facts-coverage]');
      if(coverage){event.preventDefault();const panel=target.querySelector('[data-facts-national]');if(panel){panel.open=true;panel.scrollIntoView({behavior:'smooth',block:'start'});}return;}
      if(!button)return;
      if(button.hasAttribute('data-facts-retry')){event.stopPropagation();target.innerHTML='<p class="ad-panel ad-muted" role="status">正在重新加载…</p>';load();}
      else if(state&&button.hasAttribute('data-clear-major')){event.stopPropagation();navigate(state,{major:'',page:1});}
      else if(state&&button.hasAttribute('data-relation')){event.stopPropagation();navigate(state,{relation:button.dataset.relation,page:1});}
      else if(state&&button.dataset.factsPage){event.stopPropagation();navigate(state,{page:Number(button.dataset.factsPage)});}
      else if(state&&button.hasAttribute('data-facts-reset')){event.stopPropagation();navigate(state,{year:'',category:'',type:'',q:'',school:'',major:'',page:1});}
      else if(state&&button.hasAttribute('data-facts-clear-school')){event.stopPropagation();navigate(state,{school:'',page:1});}
    });
    load();
  }
  async function rankFiles(province){
    const manifest=await simulationManifest();
    return manifest.provinces.find(entry=>entry.province===province)?.files?.filter(file=>file.type==='rank')||[];
  }
  async function recommendationData(province,year,typesToLoad=['plan','admission','rank']){
    const manifest=await simulationManifest();
    const entry=manifest.provinces.find(e=>e.province===province);
    const groups=await Promise.all(typesToLoad.map(type=>
      loadProvince(entry,manifest,{type,year:String(year)})));
    return {records:groups.flat().filter(row=>!row.queryOnly),version:manifest.version,sources:manifest.sources};
  }
  window.GaojiuAdmissionsFacts={rankFiles,recommendationData,shell,mount,summaryShell,mountSummary,linkFor};
})();
