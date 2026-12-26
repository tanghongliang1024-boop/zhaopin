const $ = id => document.getElementById(id);
const paths = {
  bookmark:'<path d="M6 4h12v17l-6-4-6 4z"/>',
  search:'<circle cx="10" cy="10" r="6.8"/><path d="m15 15 6 6"/>',
  filter:'<path d="M3 6h7m4 0h7M3 12h2m4 0h12M3 18h10m4 0h4"/><circle cx="12" cy="6" r="2"/><circle cx="7" cy="12" r="2"/><circle cx="15" cy="18" r="2"/>',
  sort:'<path d="M4 6h15M4 12h11M4 18h7"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18"/>',
  external:'<path d="M13 4h7v7m-1-6-9 9m-2-9H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
  shield:'<path d="m12 2 8 3v6c0 5-3.1 8.4-8 11-4.9-2.6-8-6-8-11V5z"/><path d="m8.5 11.8 2.3 2.3 4.7-5"/>',
  building:'<path d="m2 20 20 .1M4 20V8l6-3v15m1 0V3l8 4v13M6 10v1m0 3v1m8-8v2m3 0v2m-3 1v2m3 0v2"/>',
  power:'<path d="m14 2-10 12h7l-1 8 10-13h-7z"/>',
  geo:'<path d="m2 17 7-11 4 6 2-3 7 10H2zm4-5 3 1 2-2M4 22h16"/>',
  flight:'<path d="m3 13 8-1 7-8c1.7-1.9 4-.9 2.7 1.5L16 14l3 5-1.6 1.1-4.5-3.5-5.2 3.2-1.2-1.2 3.4-4.5-6.5.5z"/>',
  chip:'<rect x="5" y="5" width="14" height="14" rx="2"/><rect x="9" y="9" width="6" height="6" rx="1"/><path d="M8 2v3m4-3v3m4-3v3M8 19v3m4-3v3m4-3v3M2 8h3m-3 4h3m-3 4h3m14-8h3m-3 4h3m-3 4h3"/>',
  transport:'<path d="M3 17V8l2-3h10v12m0-9h3l4 5v4h-3m-11 0h6M2 12h8"/><circle cx="6" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
  leaf:'<path d="M20 3C10 2 3 7 4 14c1 6 8 8 12 3 3-4 3-9 4-14zM4 22l10-12"/>',
  book:'<path d="M3 4c4-.5 7 0 9 2 2-2 5-2.5 9-2v15c-4-.5-7 0-9 2-2-2-5-2.5-9-2zM12 6v15"/>',
  file:'<path d="M5 2h9l5 5v15H5zM14 2v6h5M8 12h8m-8 4h7"/>',
  talk:'<path d="M3 4h18v13H9l-6 4zM7 9h10m-10 4h6"/>'
};
function icon(name){return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+paths[name]+'</svg>'}
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));
const esc = v => String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Mapped by legal entity so changing display order never breaks the name or a bookmark.
const aliases = {'国家电网有限公司':'国家电网','中国南方电网有限责任公司':'南方电网','中国农业发展集团有限公司':'中国农发集团','中国煤炭地质总局':'中国煤炭地质总局','中国移动通信集团有限公司':'中国移动','中国电信集团有限公司':'中国电信','中国融通资产管理集团有限公司':'中国融通','中国长江三峡集团有限公司':'三峡集团','中国航空器材集团有限公司':'中国航材','中国物流集团有限公司':'中国物流','中国南方航空集团有限公司':'南方航空','中国建筑集团有限公司':'中国建筑','国家数据集团有限公司':'国家数据集团','中国海洋石油集团有限公司':'中国海油','山东省国有资产投资控股有限公司':'山东国投','重庆市地质矿产勘查开发集团有限公司':'重庆地勘集团','上海机场（集团）有限公司':'上海机场','北京汽车集团有限公司':'北汽集团','浙江省交通投资集团有限公司':'浙江交通集团','陕西煤业化工集团有限责任公司':'陕煤集团'};
const featuredRegions=['湖南','湖北','江西'];
const jobs=window.RECRUITMENT.map((row,i)=>({...row,index:i,name:row.name||aliases[row.company]||row.company,
  bookmarkKey:row.regional?'notice:'+row.company+'|'+row.url:row.url}));
const companies=new Map(jobs.map(j=>[j.company,j]));
const careerOptions=window.GaojiuJobSnapshots.careerOptions;
const careerValues=new Set(['unclassified',...careerOptions.map(career=>career.id)]);
const boardReadAt=Date.now();
const positions=window.POSITIONS.map((rawRow,i)=>{
  const row=window.GaojiuJobSnapshots.applyBoardTimingReview(rawRow,boardReadAt);
  const publisher=companies.get(row.company);
  // Group notices can name a subsidiary and then its department. Only an
  // exact legal name in the employer directory establishes its location.
  const unitName=(row.unit||'').split(' · ')[0].trim();
  const employer=companies.get(unitName)||publisher;
  const listedBy=employer!==publisher?row.company:'';
  const alsoCompanies=listedBy?[...new Set([listedBy,...(row.alsoCompanies||[])])].filter(name=>name!==employer.company):row.alsoCompanies;
  const classification=window.GaojiuJobSnapshots.boardClassification(row);
  const identity=[row.company,row.unit,row.title,row.batch,row.code||'',row.location||'',row.major||''];
  if(publisher.regional)identity.push(row.kind);
  return {...row,careerIds:classification.careerIds,careerBasis:classification.basis,index:jobs.length+i,isPosition:true,company:employer.company,listedBy,alsoCompanies,name:employer.name,industry:employer.industry,
    ownership:employer.ownership,ownershipDetail:employer.ownershipDetail,province:employer.province,companyCity:employer.companyCity,companyLocationSource:employer.companyLocationSource,
    parent:employer.parent,edition:employer.edition,url:row.source,deadlineTime:row.deadlineTime||row.time,
    bookmarkKey:row.legacyBookmarkKey||JSON.stringify(identity)};
});
const entries=[...jobs,...positions];
const editions=['20261130-workbook','20261130-national'];
const sortRegions=values=>[...new Set(values.filter(Boolean))].sort((a,b)=>a.localeCompare(b,'zh-CN'));
const regions=sortRegions(jobs.map(j=>j.province));
const workplaces=sortRegions(positions.flatMap(p=>p.workProvinces||[]));
function regionCounts(list){
  const counts=new Map([['',list.length]]);
  for(const j of list)if(j.province)counts.set(j.province,(counts.get(j.province)||0)+1);
  return counts;
}
const allRegionCounts=regionCounts(jobs);
const editionCounts=new Map(editions.map(key=>[key,regionCounts(jobs.filter(j=>j.edition===key))]));
const positionsByCompany=new Map(jobs.map(j=>[j.company,[]]));
let listedPositions=[], listedCompanies=[], nextBoundary=0, evaluatedAt=0, boundaryTimer;
function updateAvailability(now){
  if(now>=evaluatedAt&&now<nextBoundary)return;
  evaluatedAt=now;
  // Midnight also changes the today/week filters, including on days without a deadline.
  const day=86400000, offset=8*3600000;
  nextBoundary=(Math.floor((now+offset)/day)+1)*day-offset;
  for(const roles of positionsByCompany.values())roles.length=0;
  listedPositions=[];
  const counts={open:0,rolling:0,unknown:0};
  for(const entry of entries){
    const period=Deadlines.info(entry,now);
    for(const boundary of [period.cutoff,period.startsAt]){
      if(boundary>now&&boundary<nextBoundary)nextBoundary=boundary;
    }
    if(!entry.isPosition||!period.listed)continue;
    listedPositions.push(entry);
    counts[period.state]++;
    for(const company of [entry.company,...(entry.alsoCompanies||[])])positionsByCompany.get(company)?.push(entry);
  }
  listedCompanies=jobs.filter(j=>positionsByCompany.get(j.company).length);
  $('metrics').innerHTML='<span><b>'+companies.size+'</b> 家企业</span><span><b>'+counts.open+'</b> 个报名期内岗位</span>'+
    '<span><b>'+counts.rolling+'</b> 个招满即止</span><span><b>'+counts.unknown+'</b> 个期限待核实</span>';
  clearTimeout(boundaryTimer);
  boundaryTimer=setTimeout(refreshTime,Math.max(1,nextBoundary-Date.now()));
}
const missingJobs=new Map();
function refreshMissing(){
  missingJobs.clear();
  for(const [i,role] of Tracker.missing(positions).entries()){
    role.index=-i-1;
    role.name=role.name||role.company;
    missingJobs.set(role.index,role);
  }
}
const entryAt=id=>id<0?missingJobs.get(id):entries[id];
function savedKey(j){return j.bookmarkKey||j.url}
function viewPool(){
  if(state.view==='saved')return entries.filter(j=>saved.has(savedKey(j)));
  if(state.view==='tracking')return [...positions.filter(p=>Tracker.has(p)),...missingJobs.values()];
  return state.view==='positions'?listedPositions:jobs;
}
function getStore(key){try {const v=JSON.parse(window.GaojiuChoices.getItem(key)||'[]');return new Set(Array.isArray(v)?v:[])}catch{return new Set()}}
function writeStore(key,set){try{window.GaojiuChoices.setItem(key,JSON.stringify([...set]))}catch{}}
let saved=getStore('xiangqi:bookmarks:1'), checks=getStore('xiangqi:checklist:1');
const state={own:'',kind:'',industry:'',company:'',province:'',place:'',edition:'',deadline:'',stage:'',q:'',majorExplore:'',sort:'priority',page:1,view:'board'};
const filterKey='xiangqi:filters:1';
const filterDefaults={own:'',kind:'',industry:'',company:'',province:'',place:'',edition:'',deadline:'',stage:'',career:'',sort:'priority'};
function readFilterViews(){
  try {
    const stored=JSON.parse(window.GaojiuChoices.getItem(filterKey));
    return stored && typeof stored==='object' && !Array.isArray(stored) ? stored : {};
  }catch{return {}}
}
function rememberFilters(){
  if(state.view==='guide')return;
  const views=readFilterViews();
  views[state.view]=Object.fromEntries(Object.keys(filterDefaults).map(key=>[key,state[key]]));
  try{window.GaojiuChoices.setItem(filterKey,JSON.stringify(views))}catch{}
}
function restoreFilters(){
  Object.assign(state,filterDefaults);
  const values=readFilterViews()[state.view];
  if(!values)return;
  for(const key of Object.keys(filterDefaults)){
    if(typeof values[key]==='string')state[key]=values[key];
  }
  const optionExists=(id,value)=>[...$(id).options].some(option=>option.value===value);
  if(!optionExists('sort',state.sort))state.sort='priority';
  if(!optionExists('deadlineFilter',state.deadline))state.deadline='';
  if(!optionExists('industry',state.industry))state.industry='';
  if(state.view!=='positions'||!careerValues.has(state.career))state.career='';
  if(!regions.includes(state.province))state.province='';
  if(!workplaces.includes(state.place))state.place='';
  if(!editions.includes(state.edition))state.edition='';
  const company=companies.get(state.company);
  if(!company || (state.edition&&state.edition!==company.edition) || (state.province&&state.province!==company.province))state.company='';
  if(!Tracker.stages.includes(state.stage))state.stage='';
  if(state.own&&!jobs.some(job=>job.ownership===state.own))state.own='';
  if(state.kind&&!entries.some(job=>job.kind===state.kind))state.kind='';
}
const titles={positions:'招聘岗位',board:'招聘公告',companies:'企业名录',saved:'我的收藏',tracking:'我的投递',guide:'求职指南'};
let renderTime=Date.now();
const fitSortFields={'fit-education':'education','fit-major':'major','fit-city':'city'};
const fitFieldLabels={education:'学历',major:'专业',city:'意向工作地'};
const fitRank={match:0,unrestricted:1,unknown:2,mismatch:3};
const fitStatusLabels={match:'匹配',unrestricted:'不限',unknown:'待核实',mismatch:'不符'};
function preferredCondition(role,field){
  return Eligibility.explain(role).items.find(item=>item.field===field);
}
const tracks=[
  {r:/电力|能源|石油|化工/,ic:'power',color:'#14816c',bg:'#e4f4ee'},
  {r:/矿|勘探/,ic:'geo',color:'#af6329',bg:'#fff0df'},
  {r:/航空|民航/,ic:'flight',color:'#276db5',bg:'#e4f2fd'},
  {r:/数字|通信/,ic:'chip',color:'#6654ae',bg:'#efebfc'},
  {r:/物流|交通|汽车/,ic:'transport',color:'#346783',bg:'#e5f1f6'},
  {r:/农业/,ic:'leaf',color:'#368053',bg:'#eaf6e9'},
  {r:/投资/,ic:'building',color:'#a9672b',bg:'#fff0db'}
];
function companyLine(j){
  const t=tracks.find(t=>t.r.test(j.industry))||{ic:'building',color:'#345fa6',bg:'#e8effd'};
  return '<div class="companyline"><span class="emblem" style="--tone:'+t.color+';--tint:'+t.bg+'">'+icon(t.ic)+'</span><div class="companytext"><strong>'+esc(j.name)+'</strong><small>'+esc([j.industry,j.province?j.province+'企业':''].filter(Boolean).join(' · '))+'</small></div></div>';
}
function deadlineBadge(j){
  if(j.archived)return '<span class="chip">已移出当前岗位库</span>';
  const d=Deadlines.info(j,renderTime);
  const short=d.day&&Number(d.day.slice(5,7))+'月'+Number(d.day.slice(8))+'日'+(d.clock?' '+d.clock:'');
  const verified=j.verifiedAt?.slice(0,10);
  const text=j.sourceStatus?.includes('下线')?'岗位原文已下线':d.state==='rolling'&&verified?'招满即止 · '+verified+' 核验':d.day?(d.state==='open'?d.today?'今天截止 · ':'':d.label+' · ')+short+(d.state==='open'&&!d.today?' 截止':''):d.label;
  return '<span class="chip deadline-badge '+(d.week?'soon':d.state)+'">'+esc(text)+'</span>';
}
function chips(j){
  const subsidiary=j.ownership==='央企'&&(j.parent||j.ownershipDetail?.includes('子企'));
  const kinds=j.sourceIsDirectory?[...new Set(positionsByCompany.get(j.company).map(p=>p.kind))]:[j.kind];
  const kindChips=kinds.map(k=>'<span class="chip '+(k==='校园招聘'?'campus':'social')+'">'+esc(k)+'</span>').join('');
  return '<div class="chiprow"><span class="chip '+(j.ownership==='央企'?'central':j.ownership==='地方国企'?'local':'')+'">'+esc(subsidiary?'央企所属':j.ownership)+'</span>'+kindChips+(j.sourceIsDirectory?'':deadlineBadge(j))+'</div>';
}
function saveButton(j){
  const on=saved.has(savedKey(j));return '<button type="button" class="savebtn '+(on?'on':'')+'" data-save="'+j.index+'" aria-pressed="'+on+'" aria-label="'+(on?'取消收藏':'收藏')+esc(j.isPosition?j.title:j.name+'公告')+'">'+icon('bookmark')+'</button>';
}
function card(j){
  const companyView=state.view==='companies';
  const roles=positionsByCompany.get(j.company);
  const facts=[j.location,j.education,j.count?j.count+'人':null].filter(Boolean);
  const preview=j.isPosition
    ? '<p class="cardunit">'+esc(j.unit||j.company)+'</p>'+(facts.length?'<p class="cardfacts">'+facts.map(esc).join(' · ')+'</p>':'')
    : '<p class="cardunit">该企业有 '+roles.length+' 个可查看岗位</p>';
  const date=j.sourceIsDirectory?'各岗位分别报名':j.published?j.published.replaceAll('-','.')+' 发布':j.opens?j.opens.slice(0,10).replaceAll('-','.')+' 开始报名':'发布日期见原文';
  const sourceType=j.sourceIsPosition?'代表岗位':j.sourceIsDirectory?'企业招聘主页':'招聘公告';
  const record=j.isPosition&&Tracker.get(j);
  const when=record&&(record.stage==='笔试'?record.writtenAt:record.stage==='面试'?record.interviewAt:'');
  const progress=record?'<p class="progressline">'+esc(record.stage)+(when?' · '+esc(when.replace('T',' ')):'')+'</p>':'';
  const eligibility=j.isPosition&&state.view==='positions'&&!state.majorExplore&&Eligibility.active()?Eligibility.explain(j):null;
  const condition=eligibility&&preferredCondition(j,fitSortFields[state.sort]);
  const otherUnknown=condition&&eligibility.items.some(item=>item.field!==condition.field&&item.status==='unknown');
  const fitText=condition?condition.label+fitStatusLabels[condition.status]+(otherUnknown?' · 其他条件待核实':''):eligibility?.label;
  const match=eligibility?'<p class="fitline '+esc(eligibility.status)+'">'+esc(fitText)+'</p>':'';
  const compare=j.isPosition&&!j.archived?JobCompare.buttons(j):'';
  const prep=j.isPosition&&state.view==='tracking'?'<button type="button" class="detail-link" data-exam-prep="'+j.index+'">准备笔试</button>':'';
  return '<article class="card"><div class="titleline">'+companyLine(j)+(j.archived?'':saveButton(j))+'</div><button class="articlebtn" data-detail="'+j.index+'">'+esc(companyView?j.company:j.title)+'</button>'+preview+match+progress+chips(j)+'<div class="metarow"><span>'+icon(companyView?'file':'calendar')+(companyView?sourceType:esc(date))+'</span><div class="card-actions">'+compare+prep+'<button class="detail-link" data-detail="'+j.index+'">'+(companyView?'查看招聘':state.view==='tracking'?'管理进度':j.isPosition?'岗位详情':'查看详情')+'</button></div></div></article>';
}
function inRegion(j){
  if(j.listedBy&&state.province&&j.province!==state.province)return false;
  if(state.place&&!j.workProvinces?.includes(state.place))return false;
  if(!state.edition&&!state.province&&!state.company)return true;
  const fits=c=>c&&(!state.edition||c.edition===state.edition)&&(!state.province||c.province===state.province)&&(!state.company||c.company===state.company);
  return fits(j)||j.alsoCompanies?.some(name=>fits(companies.get(name)));
}
function recruitmentMatches(j){
  if(state.kind&&j.kind!==state.kind)return false;
  return Deadlines.matches(j,state.deadline,renderTime);
}
function matches(j){
  if(state.view==='positions'&&state.career){
    if(state.career==='unclassified'?j.careerIds.length>0:!j.careerIds.includes(state.career))return false;
  }
  if(!inRegion(j)||(state.own&&j.ownership!==state.own)||(state.industry&&j.industry!==state.industry))return false;
  if(state.view==='tracking'&&state.stage&&Tracker.get(j)?.stage!==state.stage)return false;
  if(state.view==='positions'&&!state.majorExplore&&Eligibility.active()&&!Eligibility.matches(j))return false;
  if(j.sourceIsDirectory){
    if((state.kind||state.deadline)&&!positionsByCompany.get(j.company).some(recruitmentMatches))return false;
  }else if(!recruitmentMatches(j))return false;
  if(!state.q.trim())return true;
  const query=[j.name,j.company,j.listedBy,j.title,j.summary,j.industry,j.location,j.kind,j.ownership,j.major,j.unit,j.education,j.requirements,j.batch,j.parent,j.province,j.companyCity,...(j.workProvinces||[])].join(' ').toLowerCase();
  return state.q.trim().toLowerCase().split(/\s+/).every(k=>query.includes(k));
}
function choices(target,field,label,values){
  const pool=viewPool().filter(inRegion);
  const totals=new Map([['',pool.length]]);
  for(const j of pool){
    const keys=field==='own'?[j.ownership]:j.sourceIsDirectory?new Set(positionsByCompany.get(j.company).map(p=>p.kind)):[j.kind];
    for(const key of keys)totals.set(key,(totals.get(key)||0)+1);
  }
  $(target).innerHTML=['',...values].map(v=>'<label class="choice"><input type="radio" name="'+field+'" data-field="'+field+'" value="'+esc(v)+'" '+(state[field]===v?'checked':'')+'><span>'+esc(v||label)+'</span><small>'+(totals.get(v)||0)+'</small></label>').join('');
}
function filters(){
  updateAvailability(Date.now());
  choices('ownFilters','own','全部性质',[...new Set(jobs.map(j=>j.ownership))]);
  choices('kindFilters','kind','全部类型',[...new Set(viewPool().flatMap(j=>j.sourceIsDirectory?positionsByCompany.get(j.company).map(p=>p.kind):[j.kind]))].sort());
  const select=$('companyFilter');
  const scope=state.edition+'|'+state.province;
  if(select.dataset.scope!==scope){
    const options=document.createDocumentFragment();
    options.append(new Option('全部企业',''));
    for(const j of orderedCompanies.filter(j=>(!state.province||j.province===state.province)&&(!state.edition||j.edition===state.edition)))options.append(new Option(j.name,j.company));
    select.replaceChildren(options);select.dataset.scope=scope;
  }
  $('editionFilter').value=state.edition;
  $('careerFilter').value=state.career;
  select.value=state.company;$('placeFilter').value=state.place;$('industry').value=state.industry;$('deadlineFilter').value=state.deadline;$('search').value=state.q;$('sort').value=state.sort;
}
function listHash(view,province='',company='',place=''){
  const params=new URLSearchParams();
  if(state.edition&&!['guide','tracking','saved'].includes(view))params.set('edition',state.edition);
  if(province)params.set('province',province);
  if(company)params.set('company',company);
  if(place)params.set('place',place);
  if(view==='positions'&&state.career)params.set('career',state.career);
  if(view==='positions'&&state.majorExplore)params.set('major',state.majorExplore);
  else if(view==='positions'&&state.q)params.set('search',state.q);
  const query=params.toString();
  return '#'+view+(query?'?'+query:view==='positions'?'?find=1':'');
}
function render(){
  renderTime=Date.now();
  updateAvailability(renderTime);
  const guide=state.view==='guide',tracking=state.view==='tracking';
  $('workspace').hidden=guide;$('guideView').hidden=!guide;
  $('workspace').classList.toggle('personal',tracking);
  $('filterBox').hidden=tracking;$('regionBar').hidden=guide||tracking;
  $('eligibilityBox').hidden=state.view!=='positions';
  $('eligibilitySummary').textContent=Eligibility.summary()||'选择毕业届别、学历、专业和意向工作地';
  const majorHint=$('majorExploreHint');
  majorHint.hidden=!state.majorExplore||state.view!=='positions';
  if(!majorHint.hidden)majorHint.innerHTML='正在探索「'+esc(state.majorExplore)+'」相关岗位。本次按关键词查看，个人求职条件未应用。岗位专业要求请逐项核对。<button type="button" data-end-major-explore>返回按我的条件找岗位</button>';
  $('trackingTools').hidden=!tracking;$('trackerStage').value=state.stage;
  $('deadlineQuick').hidden=state.view!=='positions';
  for(const btn of $('deadlineQuick').querySelectorAll('button'))btn.setAttribute('aria-pressed',String(btn.dataset.period===state.deadline));
  $('sort').closest('label').hidden=tracking;
  const jobView=state.view==='positions';
  $('careerField').hidden=!jobView;
  for(const option of $('sort').options){
    if(fitSortFields[option.value])option.hidden=option.disabled=!jobView;
  }
  const field=jobView&&fitSortFields[state.sort];
  const savedPreference=field&&Eligibility.preference(field);
  const sortMode=fitSortFields[state.sort]?'priority':state.sort;
  $('sort').value=field?state.sort:sortMode;
  const hint=$('sortHint');
  hint.hidden=!field;
  if(field){
    const label=fitFieldLabels[field];
    hint.innerHTML=savedPreference?'按'+label+'「'+esc(savedPreference)+'」的匹配程度排序，同等匹配时按报名优先级排列。':
      '设置'+label+'后即可优先排列匹配岗位。当前按报名优先级排列。 <button type="button" class="textbtn" data-edit-prefs="'+field+'">设置'+label+'</button>';
  }
  $('placeField').hidden=!['positions','saved'].includes(state.view);
  for(const option of $('deadlineFilter').options){
    option.hidden=state.view==='positions'&&['past','upcoming'].includes(option.value);
  }
  const counts=state.view==='positions'?regionCounts(state.edition?listedCompanies.filter(j=>j.edition===state.edition):listedCompanies):editionCounts.get(state.edition)||allRegionCounts;
  const quick=state.edition?regions.filter(r=>counts.has(r)).sort((a,b)=>counts.get(b)-counts.get(a)).slice(0,3):featuredRegions;
  $('provinceFilter').replaceChildren(new Option('更多省区市',''));
  for(const region of regions.filter(r=>!quick.includes(r))){
    const n=counts.get(region)||0;
    if(n||region===state.province)$('provinceFilter').add(new Option(region+' · '+n+'家',region));
  }
  $('provinceFilter').value=quick.includes(state.province)?'':state.province;
  $('regionLinks').innerHTML=['',...quick].map(region=>{
    const total=counts.get(region)||0;
    const active=state.province===region;
    return '<a href="'+esc(listHash(state.view,region))+'" '+(active?'aria-current="true"':'')+'>'+esc(region||'全国')+'<small>'+total+'家</small></a>';
  }).join('');
  const navView=state.view==='positions'?'board':state.view;
  document.querySelectorAll('[data-nav]').forEach(el=>{el.classList.toggle('active',el.dataset.nav===navView);if(el.dataset.nav===navView)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current')});
  $('boardTabs').hidden=!['positions','board'].includes(state.view);
  for(const a of $('boardTabs').children){
    const view=a.hash.slice(1).split('?')[0];
    a.href=listHash(view,state.province);
    if(view===state.view)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
  }
  for(const a of document.querySelectorAll('nav a[data-nav]'))a.href=listHash(a.dataset.nav==='board'?'positions':a.dataset.nav,a.dataset.nav==='guide'?'':state.province);
  const prompt=tracking?'搜索我的投递记录':state.view==='positions'?'搜索岗位、单位、地点或专业':state.view==='companies'?'搜索企业、行业或地点':'搜索企业、标题或关键词';
  $('search').placeholder=prompt;$('search').setAttribute('aria-label',prompt);
  $('savedCount').textContent=saved.size?String(saved.size):'';
  $('trackCount').textContent=Tracker.count()?String(Tracker.count()):'';
  if(guide){showGuide();return}
  const list=viewPool().filter(matches);
  list.sort((a,b)=>{
    if(tracking)return Tracker.get(b).updatedAt-Tracker.get(a).updatedAt;
    if(savedPreference){
      const rank=fitRank[preferredCondition(a,field).status]-fitRank[preferredCondition(b,field).status];
      if(rank)return rank;
    }
    if(sortMode==='priority'||sortMode==='deadline'){
      if(jobView&&sortMode==='priority'&&Eligibility.active()){
        const open=(Deadlines.info(b,renderTime).state==='open')-(Deadlines.info(a,renderTime).state==='open');
        const fit=(Eligibility.explain(b).status==='match')-(Eligibility.explain(a).status==='match');
        if(open||fit)return open||fit;
      }
      return Deadlines.compare(a,b,sortMode,renderTime);
    }
    if(state.sort==='company')return a.name.localeCompare(b.name,'zh-CN');
    const da=a.published||a.opens,db=b.published||b.opens;
    if(!da||!db)return Number(Boolean(db))-Number(Boolean(da));
    return state.sort==='old'?da.localeCompare(db):db.localeCompare(da);
  });
  const pages=Math.max(1,Math.ceil(list.length/8));
  state.page=Math.min(pages,state.page);
  $('viewTitle').textContent=titles[state.view];$('resultCount').textContent=list.length;
  $('cards').innerHTML=list.slice((state.page-1)*8,state.page*8).map(card).join('');
  $('empty').hidden=!!list.length;
  $('empty').innerHTML=tracking&&!Tracker.count()?'还没有投递记录。打开岗位详情，选择“加入待投递”或“标记已投递”。<br><a class="textbtn" href="#positions?find=1">查看招聘岗位</a>':state.view==='saved'&&!saved.size?'还没有收藏的岗位或公告。<br><a class="textbtn" href="#positions?find=1">查看招聘岗位</a>':'没有匹配的结果。<button data-reset="1">清除筛选条件</button>'+(state.view==='positions'&&Eligibility.active()?'<button data-edit-prefs>调整我的条件</button>':'');
  const visiblePages=[...new Set([1,state.page-1,state.page,state.page+1,pages])].filter(n=>n>0&&n<=pages).sort((a,b)=>a-b);
  const numbers=visiblePages.map((n,i)=>(i&&n-visiblePages[i-1]>1?'<span aria-hidden="true">…</span>':'')+'<button data-page="'+n+'" '+(n===state.page?'aria-current="page"':'')+'>'+n+'</button>').join('');
  $('pager').innerHTML=pages<2?'':'<button data-page="'+(state.page-1)+'" '+(state.page===1?'disabled':'')+'>上一页</button>'+numbers+'<button data-page="'+(state.page+1)+'" '+(state.page===pages?'disabled':'')+'>下一页</button>';
}
function sourceName(url){
  const host=new URL(url).hostname;
  if(host.endsWith('sasac.gov.cn'))return '国务院国资委';
  if(host.endsWith('nwsuaf.edu.cn'))return '西北农林科技大学就业信息';
  if(host.endsWith('sh.gov.cn'))return '上海市国资委';
  if(host.endsWith('cq.gov.cn'))return '重庆人社公共服务平台';
  if(host.endsWith('jinan.gov.cn'))return '济南市人力资源和社会保障局';
  return '企业官方渠道';
}
let activeJob=null,focusReturn=null,parentDetail=null,visitedSource='';
function submissionPrompt(){
  const prompt=$('submissionPrompt');
  if(prompt)prompt.hidden=!activeJob||!Deadlines.info(activeJob).listed||visitedSource!==activeJob.bookmarkKey||!!(Tracker.get(activeJob)&&Tracker.get(activeJob).stage!=='待投递');
}
function relatedRoles(j){
  const roles=positionsByCompany.get(j.company);
  return '<section class="related"><h3>该企业可查看岗位 <span class="count">'+roles.length+'</span></h3>'+roles.slice(0,4).map(p=>'<button data-detail="'+p.index+'"><strong>'+esc(p.title)+'</strong><span>'+esc([p.unit,p.batch,Deadlines.info(p).label].filter(Boolean).join(' · '))+'</span></button>').join('')+(roles.length?'<a class="companyroles" href="#positions?company='+encodeURIComponent(j.company)+'">查看该企业全部可查看岗位</a>':'')+'</section>';
}
function detailContent(j){
  const period=Deadlines.info(j),deadline=j.archived?'请在原文核对最新状态':period.display;
  const fields=j.isPosition?[
    ['职业归类',({reviewed:'本次已核对岗位职责',historical:'历史职业归类',pending:'职责待核实',unreviewed:'待归类'})[j.careerBasis]],
    ['用人单位或部门',j.unit||j.company],['招聘企业',j.unit&&j.unit!==j.company?j.company:null],['公告收录企业',j.listedBy&&j.listedBy!==j.parent?j.listedBy:null],['所属集团',j.parent],['企业所在地',[j.province,j.companyCity].filter(Boolean).join(' · ')],['招聘批次',j.batch],['来源标识',j.code],
    ['工作地点',j.location||'请查看招聘原文'],['学历要求',j.education],['专业要求',j.major],
    ['招聘人数',j.count?j.count+'人':null],['发布日期',j.published],['报名开始',j.opens],['报名截止',deadline],
    ['原文状态',({open:'招聘中',closed:'已下架',pending:'待核验'})[j.sourceStatus]||j.sourceStatus],['最近核验',j.verifiedAt],['岗位来源',j.sourceLabel]
  ]:[['企业全称',j.company],['所属集团',j.parent],['企业所在地',[j.province,j.companyCity].filter(Boolean).join(' · ')],['工作地点',j.location],['发布日期',j.published],['报名截止',deadline],['公告来源',j.sourceLabel||sourceName(j.url)]];
  const facts=fields.filter(([,v])=>v!=null&&v!=='').map(([k,v])=>'<dt>'+k+'</dt><dd>'+esc(v)+'</dd>').join('');
  const related=j.isPosition?'':relatedRoles(j);
  const intro=j.isPosition?j.requirements:j.summary;
  const back=parentDetail&&j.isPosition?'<button class="textbtn" id="backDetail">返回企业公告</button>':'';
  const basis=!j.isPosition&&j.ownershipSource&&j.ownershipSource!==j.url?'<a class="modalbtn" href="'+esc(j.ownershipSource)+'" target="_blank" rel="noopener noreferrer">企业归属来源</a>':'';
  const locationSource=j.companyLocationSource?'<a class="modalbtn" href="'+esc(j.companyLocationSource)+'" target="_blank" rel="noopener noreferrer">企业所在地依据</a>':'';
  const careerLinks=careerOptions.filter(career=>j.careerIds?.includes(career.id)).map(career=>
    '<a class="modalbtn" href="./graduate.html?career='+encodeURIComponent(career.id)+'">毕业选岗 · '+esc(career.name)+'</a>').join('');
  const attachments=(j.attachment?'<a class="modalbtn" href="'+esc(j.attachment)+'" target="_blank" rel="noopener noreferrer">原始岗位表</a>':'')+basis+locationSource+careerLinks;
  const apply=j.applyUrl?'<a class="modalbtn" data-apply '+(period.listed?'':'hidden ')+'href="'+esc(j.applyUrl)+'" target="_blank" rel="noopener noreferrer">前往报名平台</a>':'';
  const source=j.url?'<a class="source-link" href="'+esc(j.url)+'" target="_blank" rel="noopener noreferrer">'+icon('external')+(j.isPosition?'查看岗位原文':j.sourceIsDirectory?'查看企业招聘主页':'查看招聘原文')+'</a>':'';
  const save=j.archived?'':'<button class="modalbtn" data-save="'+j.index+'">'+icon('bookmark')+(saved.has(savedKey(j))?'取消收藏':j.isPosition?'收藏岗位':'收藏公告')+'</button>';
  const calendar=j.isPosition&&period.canCalendar&&!j.archived?'<button type="button" class="modalbtn" data-calendar="'+j.index+'">'+icon('calendar')+'添加日历提醒</button>':'';
  const fit=j.isPosition&&!j.archived&&Eligibility.active()?Eligibility.explain(j):null;
  const fitDetails=fit?'<section class="fit-details"><h3>'+esc(fit.label)+'</h3><ul>'+fit.items.map(item=>'<li><b>'+esc(item.label)+'</b> '+esc(item.reason)+'</li>').join('')+'</ul></section>':'';
  const compare=j.isPosition&&!j.archived?JobCompare.buttons(j,{share:true}):'';
  const progressPanel=j.isPosition?'<p id="submissionPrompt" hidden>已在招聘平台提交申请？确认提交后，点下方“标记已投递”。</p><section id="trackerPanel" class="tracker-panel" aria-label="投递进度"></section>':'';
  const guidance=j.isPosition&&!j.archived?'<section id="roleGuidance" aria-label="岗位求职指导"></section>':'';
  $('detailBody').innerHTML=back+'<div class="modalhead">'+companyLine(j)+'<button class="close" id="closeDialog" aria-label="关闭详情">×</button></div><h2 class="modal-title" id="dialogTitle">'+esc(j.title)+'</h2>'+chips(j)+'<div class="modalactions">'+source+apply+calendar+save+compare+attachments+'</div><p id="calendarStatus" role="status" hidden></p>'+progressPanel+fitDetails+(intro?'<p class="summary">'+esc(intro)+'</p>':'')+'<dl class="facts">'+facts+'</dl>'+guidance+related;
  if(j.isPosition){
    Tracker.mount($('trackerPanel'),j);submissionPrompt();
    JobGuidance.mount($('roleGuidance'),j,Tracker.get(j)?.stage,companies.get(j.listedBy||j.company));
  }
}
function openDetail(j){
  const dlg=$('detail');
  if(dlg.open){if(!activeJob.isPosition&&j.isPosition)parentDetail=activeJob}
  else{focusReturn=document.activeElement;parentDetail=null}
  activeJob=j;detailContent(j);dlg.setAttribute('aria-labelledby','dialogTitle');
  if(!dlg.open)dlg.showModal();
  dlg.scrollTop=0;$('closeDialog').focus({preventScroll:true});
}
function clearFilters(){Object.assign(state,{q:'',majorExplore:'',own:'',kind:'',industry:'',company:'',province:'',place:'',edition:'',deadline:'',stage:'',career:'',page:1})}
function reset(){
  clearFilters();rememberFilters();
  history.replaceState({gaojiuFilters:true},'',listHash(state.view));
  filters();render();
}
function applyLinkedScope(params){
  // A shared employer or region URL must open the scope the sender selected.
  if(!params)return;
  const query=new URLSearchParams(params), company=query.get('company'), province=query.get('province'), place=query.get('place');
  // Links that only reveal the list or preferences keep the visitor's filters.
  if(state.view==='positions'&&[...query.keys()].every(key=>key==='find'||key==='preferences'))return;
  const applySearch=()=>{
    if(state.view!=='positions')return;
    const major=(query.get('major')||'').trim().slice(0,80), search=(query.get('search')||'').trim().slice(0,80);
    if(major){state.majorExplore=major;state.q=major;if(!history.state?.gaojiuFilters)state.sort='priority';}
    else if(search)state.q=search;
  };
  if(history.state?.gaojiuFilters)Object.assign(state,{province:'',company:'',place:'',edition:'',q:'',majorExplore:'',career:''});
  else clearFilters();
  if(state.view==='positions'&&careerValues.has(query.get('career')))state.career=query.get('career');
  if(editions.includes(query.get('edition'))&&!['guide','tracking','saved'].includes(state.view))state.edition=query.get('edition');
  if(regions.includes(province))state.province=province;
  if(['positions','saved'].includes(state.view)&&workplaces.includes(place))state.place=place;
  if(companies.has(company)&&(!state.province||companies.get(company).province===state.province)&&(!state.edition||companies.get(company).edition===state.edition))state.company=company;
  applySearch();
}
function route(){
  const [key,params]=location.hash.slice(1).split('?');
  if(!key||['home','my','admissions','growth'].includes(key)||key.startsWith('admissions/')||key.startsWith('growth/')){
    if($('detail').open)$('detail').close();
    return;
  }
  state.view=Object.hasOwn(titles,key)?key:'positions';
  const shared=key==='job'?JobCompare.resolve(new URLSearchParams(params).get('id')):null;
  if($('detail').open&&!shared)$('detail').close();
  $('unavailableJob').hidden=key!=='job'||!!shared;
  clearFilters();restoreFilters();
  applyLinkedScope(params);
  filters();render();
  if(shared)openDetail(shared);
}
const guides=[
  {name:'选定求职方向',icon:'book',desc:'读一份目标单位的招聘公告，逐项核对个人条件。',tasks:['记录目标单位和招聘主体','核对毕业届别、学历和专业','写下报名入口与截止时间']},
  {name:'准备申请材料',icon:'file',desc:'把与目标岗位相关的项目经历写进简历，并核对附件。',tasks:['选出两段最相关的经历','用行动和结果改写简历','按公告要求核对材料清单']},
  {name:'练习笔试与面试',icon:'talk',desc:'按公告中的选拔安排准备，用自己的案例练习表达。',tasks:['核对笔试科目与时间','练习两分钟项目介绍','模拟面试后记录改进点']}
];
function showGuide(){
  $('guideView').innerHTML='<div class="resulthead"><div><h2>求职准备清单</h2><span class="count">'+checks.size+' / 9</span></div></div><div class="guidelayout">'+guides.map((g,i)=>'<article class="guidecard"><span>'+icon(g.icon)+'</span><h3>'+g.name+'</h3><p>'+g.desc+'</p>'+g.tasks.map((t,k)=>'<label><input type="checkbox" data-check="'+i+'-'+k+'" '+(checks.has(i+'-'+k)?'checked':'')+'>'+t+'</label>').join('')+'</article>').join('')+'</div><p class="guidefoot">登录后可在其他设备查看准备进度。</p>';
}
for(const name of [...new Set(jobs.map(j=>j.industry))].sort((a,b)=>a.localeCompare(b,'zh-CN')))$('industry').add(new Option(name,name));
const orderedCompanies=[...jobs].sort((a,b)=>a.name.localeCompare(b.name,'zh-CN'));
for(const career of careerOptions)$('careerFilter').add(new Option(career.name,career.id));
for(const place of workplaces)$('placeFilter').add(new Option(place,place));
function chooseRegion(province){
  state.province=province;state.company='';state.place='';state.page=1;
  rememberFilters();
  history.pushState({gaojiuFilters:true},'',listHash(state.view,province));
  filters();render();
}
$('provinceFilter').addEventListener('change',e=>chooseRegion(e.target.value));
$('careerFilter').addEventListener('change',e=>{
  state.career=e.target.value;state.page=1;rememberFilters();
  history.replaceState({gaojiuFilters:true},'',listHash(state.view,state.province,state.company,state.place));
  render();
});
$('regionLinks').addEventListener('click',e=>{
  const link=e.target.closest('a');
  if(!link||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
  e.preventDefault();
  chooseRegion(new URLSearchParams(link.hash.split('?')[1]).get('province')||'');
});
$('editionFilter').addEventListener('change',e=>{
  state.edition=e.target.value;
  if(state.edition&&state.company&&companies.get(state.company).edition!==state.edition)state.company='';
  rememberFilters();
  history.replaceState({gaojiuFilters:true},'',listHash(state.view,state.province,state.company,state.place));
  state.page=1;filters();render();
});
$('companyFilter').addEventListener('change',e=>{
  state.company=e.target.value;state.page=1;
  rememberFilters();
  history.replaceState({gaojiuFilters:true},'',listHash(state.view,state.province,state.company,state.place));
  render();
});
$('placeFilter').addEventListener('change',e=>{
  state.place=e.target.value;state.page=1;
  rememberFilters();
  history.replaceState({gaojiuFilters:true},'',listHash(state.view,state.province,state.company,state.place));
  filters();render();
});
$('search').addEventListener('input',e=>{
  state.q=e.target.value;state.page=1;
  if(state.majorExplore){
    state.majorExplore=state.q.trim();
    history.replaceState({gaojiuFilters:true},'',listHash(state.view,state.province,state.company,state.place));
  }
  render();
});
$('sort').addEventListener('change',e=>{state.sort=e.target.value;rememberFilters();state.page=1;render()});
$('industry').addEventListener('change',e=>{state.industry=e.target.value;rememberFilters();state.page=1;render()});
$('deadlineFilter').addEventListener('change',e=>{state.deadline=e.target.value;rememberFilters();state.page=1;render()});
$('deadlineQuick').addEventListener('click',e=>{
  const btn=e.target.closest('button[data-period]');
  if(btn){state.deadline=btn.dataset.period;rememberFilters();$('deadlineFilter').value=state.deadline;state.page=1;render()}
});
$('trackerStage').addEventListener('change',e=>{state.stage=e.target.value;rememberFilters();state.page=1;render()});
$('expandFilters').addEventListener('click',e=>{
  const open=$('filterBox').classList.toggle('expanded');
  e.currentTarget.setAttribute('aria-expanded',String(open));e.currentTarget.textContent=open?'收起筛选':'展开筛选';
});
$('reset').addEventListener('click',reset);
document.addEventListener('change',e=>{
  const el=e.target;if(el.dataset.field){state[el.dataset.field]=el.value;rememberFilters();state.page=1;render()}
  if(el.dataset.check){el.checked?checks.add(el.dataset.check):checks.delete(el.dataset.check);writeStore('xiangqi:checklist:1',checks);$('guideView').querySelector('.count').textContent=checks.size+' / 9'}
});
document.addEventListener('click',e=>{
  if(e.target.closest('#detail [data-apply]')&&activeJob&&!Deadlines.info(activeJob).listed){e.preventDefault();refreshTime();return}
  if(activeJob?.isPosition&&Deadlines.info(activeJob).listed&&e.target.closest('#detail .source-link,#detail [data-apply]')){
    visitedSource=activeJob.bookmarkKey;submissionPrompt();
  }
  const el=e.target.closest('button');if(!el)return;
  if(el.dataset.detail!==undefined){const item=entryAt(Number(el.dataset.detail));if(item)openDetail(item)}
  else if(el.dataset.examPrep!==undefined){const item=entryAt(Number(el.dataset.examPrep));if(item)window.ExamPrep?.open(item)}
  else if(el.dataset.calendar!==undefined){
    const job=entryAt(Number(el.dataset.calendar));
    if(job&&Deadlines.download(job)){
      $('calendarStatus').textContent='已生成日历文件。打开后添加到你的日历，即可启用提醒。';$('calendarStatus').hidden=false;
    }
  }
  else if(el.hasAttribute('data-edit-prefs')){
    $('eligibilityBox').open=true;$('eligibilityBox').scrollIntoView({block:'center'});
    const fields=$('eligibilityPanel').querySelector('form').elements;
    (fields.namedItem(el.dataset.editPrefs)||fields.namedItem('year')).focus({preventScroll:true});
  }
  else if(el.dataset.save!==undefined){
    const j=entries[Number(el.dataset.save)],key=savedKey(j);saved.has(key)?saved.delete(key):saved.add(key);writeStore('xiangqi:bookmarks:1',saved);filters();render();
    if($('detail').open){detailContent(j);$('detail').querySelector('[data-save]').focus()}else{document.querySelector('[data-save="'+j.index+'"]')?.focus()}
  } else if(el.dataset.reset)reset();
  else if(el.dataset.page){state.page=Number(el.dataset.page);render();$('results').scrollIntoView({block:'start'});}
  else if(el.id==='backDetail'&&parentDetail){const previous=activeJob;openDetail(parentDetail);parentDetail=null;$('detailBody').querySelector('[data-detail="'+previous.index+'"]')?.focus()}
  else if(el.id==='closeDialog')$('detail').close();
});
$('detail').addEventListener('click',e=>{if(e.target===$('detail')){const b=$('detail').getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)$('detail').close()}});
$('detail').addEventListener('close',()=>{
  if($('detail').open)return;
  if(location.hash.startsWith('#job?'))history.replaceState(null,'','#positions?find=1');
  if(focusReturn?.isConnected)focusReturn.focus();else if(activeJob)document.querySelector('[data-detail="'+(parentDetail||activeJob).index+'"]')?.focus();
  activeJob=null;parentDetail=null;
});
for(const stage of Tracker.stages)$('trackerStage').add(new Option(stage,stage));
Tracker.init({onChange:()=>{
  refreshMissing();render();submissionPrompt();
  if(activeJob&&Tracker.get(activeJob)?.stage==='面试'&&$('roleGuidance'))$('roleGuidance').querySelector('.tutor-practice').open=true;
}});
refreshMissing();
Eligibility.init({roles:positions,notices:jobs,onChange:()=>{state.page=1;render()}});
$('eligibilityPanel').addEventListener('submit',()=>{
  if(state.majorExplore)location.hash='positions?find=1';
});
JobCompare.init({roles:positions,onChange:()=>{
  render();
  if(activeJob){
    const button=$('detailBody').querySelector('[data-compare-toggle]');
    if(button){const on=JobCompare.has(activeJob);button.setAttribute('aria-pressed',String(on));button.textContent=on?'移出对比':'加入对比';}
  }
},onOpenJob:openDetail});
document.addEventListener('gaojiu:choices-changed',({detail})=>{
  const changed=key=>!detail?.keys || detail.ownerChanged || detail.keys.includes(key);
  const bookmarks=changed('xiangqi:bookmarks:1'), checklist=changed('xiangqi:checklist:1');
  const filterChanged=changed(filterKey), fitChanged=changed('xiangqi:eligibility:1');
  if(bookmarks)saved=getStore('xiangqi:bookmarks:1');
  if(checklist)checks=getStore('xiangqi:checklist:1');
  if(filterChanged){
    restoreFilters();state.page=1;
    if(detail?.ownerChanged){state.q='';visitedSource=null;}
    if(!location.hash.startsWith('#job?') && !location.hash.startsWith('#admissions') && !location.hash.startsWith('#growth') && location.hash.includes('?')){
      if(history.state?.gaojiuFilters)history.replaceState({gaojiuFilters:true},'',listHash(state.view,state.province,state.company,state.place));
      else applyLinkedScope(location.hash.split('?')[1]);
    }
  }
  if(filterChanged||bookmarks||checklist){filters();render();}
  if(activeJob && $('detail').open){
    if(activeJob.archived && !Tracker.has(activeJob)){
      $('detail').close();
      $('detailBody').replaceChildren();
    }else if(detail?.ownerChanged||fitChanged){
      detailContent(activeJob);
    }else if(bookmarks){
      const button=$('detailBody').querySelector('[data-save]');
      if(button)button.innerHTML=icon('bookmark')+(saved.has(savedKey(activeJob))?'取消收藏':activeJob.isPosition?'收藏岗位':'收藏公告');
    }
  }
});
window.addEventListener('hashchange',route);route();
updateAvailability(Date.now());
// Growth can now mount before the board and listens on window.
document.dispatchEvent(new Event('gaojiu:recruitment-ready',{bubbles:true}));
$('majorExploreHint').addEventListener('click',event=>{
  if(!event.target.closest('[data-end-major-explore]'))return;
  location.hash='positions?find=1';
});
function refreshTime(){
  if(document.hidden)return;
  filters();render();
  if(activeJob&&$('detail').open){
    const body=$('detailBody'), period=Deadlines.info(activeJob,renderTime);
    body.querySelector('.chiprow').outerHTML=chips(activeJob);
    const apply=body.querySelector('[data-apply]');
    if(apply)apply.hidden=!period.listed;
    const reminder=body.querySelector('[data-calendar]');
    if(reminder)reminder.hidden=!period.canCalendar;
    if(!activeJob.isPosition)body.querySelector('.related').outerHTML=relatedRoles(activeJob);
    submissionPrompt();
  }
  JobCompare.refresh();
}
document.addEventListener('visibilitychange',refreshTime);
window.addEventListener('pageshow',event=>{if(event.persisted)refreshTime()});

document.addEventListener('visibilitychange',window.checkJobUpdates);
setInterval(window.checkJobUpdates,5*60000);
window.checkJobUpdates();
