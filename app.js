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
const positions=window.POSITIONS.map((row,i)=>{
  const parent=companies.get(row.company);
  const identity=[row.company,row.unit,row.title,row.batch,row.code||'',row.location||'',row.major||''];
  if(parent.regional)identity.push(row.kind);
  return {...row,index:jobs.length+i,isPosition:true,name:parent.name,industry:parent.industry,
    ownership:parent.ownership,ownershipDetail:parent.ownershipDetail,province:parent.province,parent:parent.parent,edition:parent.edition,url:row.source,deadlineTime:row.time,
    bookmarkKey:JSON.stringify(identity)};
});
const entries=[...jobs,...positions];
const edition='20261130-national';
const sortRegions=values=>[...new Set(values.filter(Boolean))].sort((a,b)=>a.localeCompare(b,'zh-CN'));
const regions=sortRegions(jobs.map(j=>j.province));
const workplaces=sortRegions(positions.flatMap(p=>p.workProvinces||[]));
function regionCounts(list){
  const counts=new Map([['',list.length]]);
  for(const j of list)if(j.province)counts.set(j.province,(counts.get(j.province)||0)+1);
  return counts;
}
const allRegionCounts=regionCounts(jobs);
const newRegionCounts=regionCounts(jobs.filter(j=>j.edition===edition));
const newFeatured=regions.filter(r=>newRegionCounts.has(r)).sort((a,b)=>newRegionCounts.get(b)-newRegionCounts.get(a)).slice(0,3);
const positionsByCompany=new Map(jobs.map(j=>[j.company,[]]));
for(const p of positions)positionsByCompany.get(p.company).push(p);
function savedKey(j){return j.bookmarkKey||j.url}
function viewPool(){
  if(state.view==='saved')return entries.filter(j=>saved.has(savedKey(j)));
  return state.view==='positions'?positions:jobs;
}
function getStore(key){try {const v=JSON.parse(localStorage.getItem(key)||'[]');return new Set(Array.isArray(v)?v:[])}catch{return new Set()}}
function writeStore(key,set){try{localStorage.setItem(key,JSON.stringify([...set]))}catch{}}
const saved=getStore('xiangqi:bookmarks:1'), checks=getStore('xiangqi:checklist:1');
const state={own:'',kind:'',industry:'',company:'',province:'',place:'',newOnly:false,deadline:'',q:'',sort:'new',page:1,view:'board'};
const titles={positions:'招聘岗位',board:'招聘公告',companies:'企业名录',saved:'我的收藏',guide:'求职指南'};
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
const shanghaiDate=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'});
function timeLabel(j){
  if(j.closed)return '已截止';
  if(!j.deadline)return j.timingNote||'截止见原文';
  const localDay=shanghaiDate.format(new Date());
  const exact=j.deadlineAt||(j.deadlineTime?j.deadline+'T'+j.deadlineTime+':00+08:00':'');
  const past=j.deadline<localDay || (exact && Date.now()>=Date.parse(exact));
  if(past)return '已截止';
  if(j.deadline===localDay)return '今日截止';
  const displayDate=j.deadline.slice(0,4)===localDay.slice(0,4)?j.deadline.slice(5):j.deadline;
  return displayDate.replaceAll('-','.')+' 截止';
}
function chips(j){
  const subsidiary=j.ownership==='央企'&&(j.parent||j.ownershipDetail?.includes('子企'));
  const kinds=j.sourceIsDirectory?[...new Set(positionsByCompany.get(j.company).map(p=>p.kind))]:[j.kind];
  const kindChips=kinds.map(k=>'<span class="chip '+(k==='校园招聘'?'campus':'social')+'">'+esc(k)+'</span>').join('');
  return '<div class="chiprow"><span class="chip '+(j.ownership==='央企'?'central':'local')+'">'+esc(subsidiary?'央企所属':j.ownership)+'</span>'+kindChips+(j.sourceIsDirectory?'':'<span class="chip">'+esc(timeLabel(j))+'</span>')+'</div>';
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
    : '<p class="cardunit">该企业收录 '+roles.length+' 个岗位</p>';
  const date=j.sourceIsDirectory?'各岗位分别报名':j.published?j.published.replaceAll('-','.')+' 发布':j.opens?j.opens.slice(0,10).replaceAll('-','.')+' 开始报名':'发布日期见原文';
  const sourceType=j.sourceIsPosition?'代表岗位':j.sourceIsDirectory?'企业招聘主页':'招聘公告';
  return '<article class="card"><div class="titleline">'+companyLine(j)+saveButton(j)+'</div><button class="articlebtn" data-detail="'+j.index+'">'+esc(companyView?j.company:j.title)+'</button>'+preview+chips(j)+'<div class="metarow"><span>'+icon(companyView?'file':'calendar')+(companyView?sourceType:esc(date))+'</span><button class="detail-link" data-detail="'+j.index+'">'+(companyView?'查看招聘':j.isPosition?'岗位详情':'查看详情')+'</button></div></article>';
}
function inRegion(j){
  return (!state.newOnly||j.edition===edition)&&(!state.province||j.province===state.province)&&(!state.place||j.workProvinces?.includes(state.place));
}
function recruitmentMatches(j){
  if(state.kind&&j.kind!==state.kind)return false;
  if(!state.deadline)return true;
  const period=timeLabel(j)==='已截止'?'past':j.deadline?'future':'unknown';
  return period===state.deadline;
}
function matches(j){
  if(!inRegion(j)||(state.company&&j.company!==state.company)||(state.own&&j.ownership!==state.own)||(state.industry&&j.industry!==state.industry))return false;
  if(j.sourceIsDirectory?!positionsByCompany.get(j.company).some(recruitmentMatches):!recruitmentMatches(j))return false;
  if(!state.q.trim())return true;
  const query=[j.name,j.company,j.title,j.summary,j.industry,j.location,j.kind,j.ownership,j.major,j.unit,j.education,j.requirements,j.batch,j.parent,j.province,...(j.workProvinces||[])].join(' ').toLowerCase();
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
  choices('ownFilters','own','全部性质',['央企','地方国企']);
  choices('kindFilters','kind','全部类型',[...new Set(viewPool().flatMap(j=>j.sourceIsDirectory?positionsByCompany.get(j.company).map(p=>p.kind):[j.kind]))].sort());
  const select=$('companyFilter');
  select.replaceChildren(new Option('全部企业',''));
  for(const j of orderedCompanies.filter(j=>(!state.province||j.province===state.province)&&(!state.newOnly||j.edition===edition)))select.add(new Option(j.name,j.company));
  $('newOnly').checked=state.newOnly;
  select.value=state.company;$('placeFilter').value=state.place;$('industry').value=state.industry;$('deadlineFilter').value=state.deadline;$('search').value=state.q;$('sort').value=state.sort;
}
function listHash(view,province='',company='',place=''){
  const params=new URLSearchParams();
  if(state.newOnly&&view!=='guide')params.set('edition',edition);
  if(province)params.set('province',province);
  if(company)params.set('company',company);
  if(place)params.set('place',place);
  const query=params.toString();
  return '#'+view+(query?'?'+query:'');
}
function render(){
  const guide=state.view==='guide';
  $('workspace').hidden=guide;$('guideView').hidden=!guide;
  $('regionBar').hidden=guide;
  $('placeField').hidden=!['positions','saved'].includes(state.view);
  const counts=state.newOnly?newRegionCounts:allRegionCounts;
  const quick=state.newOnly?newFeatured:featuredRegions;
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
  const prompt=state.view==='positions'?'搜索岗位、单位、地点或专业':state.view==='companies'?'搜索企业、行业或地点':'搜索企业、标题或关键词';
  $('search').placeholder=prompt;$('search').setAttribute('aria-label',prompt);
  $('savedCount').textContent=saved.size?String(saved.size):'';
  if(guide){showGuide();return}
  const list=viewPool().filter(matches);
  list.sort((a,b)=>{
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
  $('empty').innerHTML=state.view==='saved'&&!saved.size?'还没有收藏的岗位或公告。<br><a class="textbtn" href="#positions">查看招聘岗位</a>':'没有匹配的结果。<button data-reset="1">清除筛选条件</button>';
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
let activeJob=null,focusReturn=null,parentDetail=null;
function detailContent(j){
  const clock=j.deadlineAt?j.deadlineAt.slice(11,19).replace(/:00$/,''):j.deadlineTime;
  const deadline=j.sourceIsDirectory?'各岗位分别列明':j.deadline?j.deadline+(clock?' '+clock+'（北京时间）':''):(j.timingNote||'日期见招聘原文');
  const fields=j.isPosition?[
    ['用人单位或部门',j.unit||j.company],['收录企业',j.unit&&j.unit!==j.company?j.company:null],['所属集团',j.parent],['企业所在地',j.province],['招聘批次',j.batch],['来源标识',j.code],
    ['工作地点',j.location||'请查看招聘原文'],['学历要求',j.education],['专业要求',j.major],
    ['招聘人数',j.count?j.count+'人':null],['发布日期',j.published],['报名开始',j.opens],['报名截止',deadline],
    ['岗位来源',j.sourceLabel]
  ]:[['企业全称',j.company],['所属集团',j.parent],['企业所在地',j.province],['工作地点',j.location],['发布日期',j.published],['报名截止',deadline],['公告来源',j.sourceLabel||sourceName(j.url)]];
  const facts=fields.filter(([,v])=>v!=null&&v!=='').map(([k,v])=>'<dt>'+k+'</dt><dd>'+esc(v)+'</dd>').join('');
  const companyRoles=positionsByCompany.get(j.company);
  const related=j.isPosition?'':'<section class="related"><h3>该企业收录岗位 <span class="count">'+companyRoles.length+'</span></h3>'+companyRoles.slice(0,4).map(p=>'<button data-detail="'+p.index+'"><strong>'+esc(p.title)+'</strong><span>'+esc([p.unit,p.batch].filter(Boolean).join(' · '))+'</span></button>').join('')+'<a class="companyroles" href="#positions?company='+encodeURIComponent(j.company)+'">查看该企业全部岗位</a></section>';
  const intro=j.isPosition?j.requirements:j.summary;
  const back=parentDetail&&j.isPosition?'<button class="textbtn" id="backDetail">返回企业公告</button>':'';
  const basis=!j.isPosition&&j.ownershipSource&&j.ownershipSource!==j.url?'<a class="modalbtn" href="'+esc(j.ownershipSource)+'" target="_blank" rel="noopener noreferrer">企业归属来源</a>':'';
  const attachments=(j.attachment?'<a class="modalbtn" href="'+esc(j.attachment)+'" target="_blank" rel="noopener noreferrer">原始岗位表</a>':'')+basis;
  const apply=j.applyUrl&&timeLabel(j)!=='已截止'?'<a class="modalbtn" href="'+esc(j.applyUrl)+'" target="_blank" rel="noopener noreferrer">前往报名平台</a>':'';
  $('detailBody').innerHTML=back+'<div class="modalhead">'+companyLine(j)+'<button class="close" id="closeDialog" aria-label="关闭详情">×</button></div><h2 class="modal-title" id="dialogTitle">'+esc(j.title)+'</h2>'+chips(j)+(intro?'<p class="summary">'+esc(intro)+'</p>':'')+'<dl class="facts">'+facts+'</dl><div class="modalactions"><a class="source-link" href="'+esc(j.url)+'" target="_blank" rel="noopener noreferrer">'+icon('external')+(j.isPosition?'查看岗位原文':'查看公告原文')+'</a>'+attachments+apply+'<button class="modalbtn" data-save="'+j.index+'">'+icon('bookmark')+(saved.has(savedKey(j))?'取消收藏':j.isPosition?'收藏岗位':'收藏公告')+'</button></div>'+related;
}
function openDetail(j){
  const dlg=$('detail');
  if(dlg.open){if(!activeJob.isPosition&&j.isPosition)parentDetail=activeJob}
  else{focusReturn=document.activeElement;parentDetail=null}
  activeJob=j;detailContent(j);dlg.setAttribute('aria-labelledby','dialogTitle');
  if(!dlg.open)dlg.showModal();
  dlg.scrollTop=0;$('closeDialog').focus({preventScroll:true});
}
function clearFilters(){Object.assign(state,{q:'',own:'',kind:'',industry:'',company:'',province:'',place:'',newOnly:false,deadline:'',page:1})}
function reset(){
  clearFilters();
  history.replaceState(null,'',listHash(state.view));
  filters();render();
}
function route(){
  const [key,params]=location.hash.slice(1).split('?');
  state.view=Object.hasOwn(titles,key)?key:'positions';
  if($('detail').open)$('detail').close();
  clearFilters();
  const query=new URLSearchParams(params), company=query.get('company'), province=query.get('province'), place=query.get('place');
  state.newOnly=state.view!=='guide'&&query.get('edition')===edition;
  if(regions.includes(province))state.province=province;
  if(['positions','saved'].includes(state.view)&&workplaces.includes(place))state.place=place;
  if(companies.has(company)&&(!state.province||companies.get(company).province===state.province)&&(!state.newOnly||companies.get(company).edition===edition))state.company=company;
  filters();render();
}
const guides=[
  {name:'选定求职方向',icon:'book',desc:'读一份目标单位的招聘公告，逐项核对个人条件。',tasks:['记录目标单位和招聘主体','核对毕业届别、学历和专业','写下报名入口与截止时间']},
  {name:'准备申请材料',icon:'file',desc:'把与目标岗位相关的项目经历写进简历，并核对附件。',tasks:['选出两段最相关的经历','用行动和结果改写简历','按公告要求核对材料清单']},
  {name:'练习笔试与面试',icon:'talk',desc:'按公告中的选拔安排准备，用自己的案例练习表达。',tasks:['核对笔试科目与时间','练习两分钟项目介绍','模拟面试后记录改进点']}
];
function showGuide(){
  $('guideView').innerHTML='<div class="resulthead"><div><h2>求职准备清单</h2><span class="count">'+checks.size+' / 9</span></div></div><div class="guidelayout">'+guides.map((g,i)=>'<article class="guidecard"><span>'+icon(g.icon)+'</span><h3>'+g.name+'</h3><p>'+g.desc+'</p>'+g.tasks.map((t,k)=>'<label><input type="checkbox" data-check="'+i+'-'+k+'" '+(checks.has(i+'-'+k)?'checked':'')+'>'+t+'</label>').join('')+'</article>').join('')+'</div><p class="guidefoot">准备进度保存在当前浏览器。</p>';
}
$('metrics').innerHTML='<span><b>'+companies.size+'</b> 家企业</span><span><b>'+positions.length+'</b> 条岗位信息</span>';
for(const name of [...new Set(jobs.map(j=>j.industry))].sort((a,b)=>a.localeCompare(b,'zh-CN')))$('industry').add(new Option(name,name));
const orderedCompanies=[...jobs].sort((a,b)=>a.name.localeCompare(b.name,'zh-CN'));
for(const place of workplaces)$('placeFilter').add(new Option(place,place));
$('provinceFilter').addEventListener('change',e=>{location.hash=listHash(state.view,e.target.value)});
$('newOnly').addEventListener('change',e=>{
  state.newOnly=e.target.checked;
  if(state.newOnly&&state.company&&companies.get(state.company).edition!==edition)state.company='';
  history.replaceState(null,'',listHash(state.view,state.province,state.company,state.place));
  state.page=1;filters();render();
});
$('companyFilter').addEventListener('change',e=>{
  state.company=e.target.value;state.page=1;
  history.replaceState(null,'',listHash(state.view,state.province,state.company,state.place));
  render();
});
$('placeFilter').addEventListener('change',e=>{
  state.place=e.target.value;state.page=1;
  history.replaceState(null,'',listHash(state.view,state.province,state.company,state.place));
  filters();render();
});
$('search').addEventListener('input',e=>{state.q=e.target.value;state.page=1;render()});
$('sort').addEventListener('change',e=>{state.sort=e.target.value;state.page=1;render()});
$('industry').addEventListener('change',e=>{state.industry=e.target.value;state.page=1;render()});
$('deadlineFilter').addEventListener('change',e=>{state.deadline=e.target.value;state.page=1;render()});
$('reset').addEventListener('click',reset);
document.addEventListener('change',e=>{
  const el=e.target;if(el.dataset.field){state[el.dataset.field]=el.value;state.page=1;render()}
  if(el.dataset.check){el.checked?checks.add(el.dataset.check):checks.delete(el.dataset.check);writeStore('xiangqi:checklist:1',checks);$('guideView').querySelector('.count').textContent=checks.size+' / 9'}
});
document.addEventListener('click',e=>{
  const el=e.target.closest('button');if(!el)return;
  if(el.dataset.detail!==undefined)openDetail(entries[Number(el.dataset.detail)]);
  else if(el.dataset.save!==undefined){
    const j=entries[Number(el.dataset.save)],key=savedKey(j);saved.has(key)?saved.delete(key):saved.add(key);writeStore('xiangqi:bookmarks:1',saved);filters();render();
    if($('detail').open){detailContent(j);$('detail').querySelector('[data-save]').focus()}else{document.querySelector('[data-save="'+j.index+'"]')?.focus()}
  } else if(el.dataset.reset)reset();
  else if(el.dataset.page){state.page=Number(el.dataset.page);render();$('results').scrollIntoView({block:'start'});}
  else if(el.id==='backDetail'&&parentDetail){const previous=activeJob;openDetail(parentDetail);parentDetail=null;$('detailBody').querySelector('[data-detail="'+previous.index+'"]')?.focus()}
  else if(el.id==='closeDialog')$('detail').close();
});
$('detail').addEventListener('click',e=>{if(e.target===$('detail')){const b=$('detail').getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)$('detail').close()}});
$('detail').addEventListener('close',()=>{if(focusReturn?.isConnected)focusReturn.focus();else if(activeJob)document.querySelector('[data-detail="'+(parentDetail||activeJob).index+'"]')?.focus();activeJob=null;parentDetail=null});
window.addEventListener('hashchange',route);route();
