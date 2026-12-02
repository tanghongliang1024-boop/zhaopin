(() => {
  'use strict';
  const storageKey='xiangqi:eligibility:1';
  const levels=['中专/中技','高中','大专','本科','硕士','博士'];
  const defaults={year:'',education:'',major:'',city:'',includeUnknown:true};
  const labels={year:'毕业届别',education:'学历',major:'专业',city:'意向工作地'};
  const provinces='北京 天津 河北 山西 内蒙古 辽宁 吉林 黑龙江 上海 江苏 浙江 安徽 福建 江西 山东 河南 湖北 湖南 广东 广西 海南 重庆 四川 贵州 云南 西藏 陕西 甘肃 青海 宁夏 新疆'.split(' ');
  const municipalities=['北京','上海','天津','重庆'];
  const legacyCities={
    湖南:'长沙 株洲 湘潭 衡阳 常德 郴州 岳阳 古丈 芷江',湖北:'武汉 荆州 黄石 宜昌 鄂州 孝感 襄阳 黄冈 随州 咸宁 仙桃 潜江 麻城 天门',
    江西:'南昌 新余 鹰潭 景德镇 上饶 贵溪 瑞昌 德兴',浙江:'杭州 舟山 嘉兴',河南:'郑州 周口 濮阳',福建:'福州 武夷山',
    江苏:'南京 盐城',广东:'广州 珠海',广西:'南宁',海南:'海口 三亚 陵水',云南:'昆明 文山 罗平',辽宁:'沈阳 大连',黑龙江:'哈尔滨',
    吉林:'长春',河北:'邯郸 邢台 张家口 石家庄 雄安',山东:'济南 青岛 烟台',甘肃:'兰州 庆阳',西藏:'拉萨 林芝',
    四川:'成都',新疆:'喀什 克拉玛依',宁夏:'中卫',贵州:'贵阳 遵义',内蒙古:'呼和浩特',陕西:'西安'
  };
  const cityProvince=new Map();
  let prefs={...defaults}, panel, onChange=()=>{}, cache=new WeakMap(), notices=new Map();
  const norm=value=>String(value??'').normalize('NFKC').trim();
  const trimCity=value=>norm(value).replace(/(?:特别行政区|自治区|省|市)$/,'');
  const result=(status,reason)=>({status,reason});
  const unknown=reason=>result('unknown',reason);
  function loadPreferences(){
    let stored;
    try { stored=JSON.parse(window.GaojiuChoices.getItem(storageKey)||'{}')||{}; } catch { stored={}; }
    return {
      year:/^20\d\d$/.test(stored.year)?String(stored.year):'',
      education:levels.includes(stored.education)?stored.education:'',
      major:norm(stored.major).slice(0,60),city:norm(stored.city).slice(0,40),
      includeUnknown:stored.includeUnknown!==false
    };
  }
  function active(){return Object.keys(labels).some(k=>Boolean(prefs[k]));}
  function summary(){return [prefs.year&&prefs.year+'届',prefs.education,prefs.major,prefs.city].filter(Boolean).join(' · ');}

  // A recruitment season or the year an advert went online is not a graduation cohort.
  function cohortYears(text){
    const years=new Set();
    const pattern=/(20\d{2}(?:年?(?:届)?\s*(?:[、,，/和或及至到~～—–-])\s*20\d{2})*)年?(?:届|应届(?:高校)?毕业生)/g;
    for(const m of text.matchAll(pattern)){
      const values=m[1].match(/20\d{2}/g)||[];
      for(const year of values)years.add(year);
      if(values.length===2&&/[至到~～—–-]/.test(m[1])&&Number(values[1])-Number(values[0])<=8){
        for(let y=Number(values[0])+1;y<Number(values[1]);y++)years.add(String(y));
      }
    }
    return years;
  }
  function yearCheck(role){
    const notice=notices.get(role.company)?.get(role.source)||notices.get(role.listedBy)?.get(role.source);
    const roleRule=norm(role.requirements);
    const direct=cohortYears(roleRule);
    const batchRule=[role.batch,role.title].filter(Boolean).join('。');
    const sourceRule=[notice?.title,notice?.summary].filter(Boolean).join('。');
    let years=direct.size?direct:cohortYears(batchRule);
    let evidence=roleRule+'。'+batchRule;
    if(!years.size&&sourceRule){years=cohortYears(sourceRule);evidence+='。'+sourceRule;}
    if(/届别不限|不限届别|毕业年份不限|应往届均可|应往届不限/.test(evidence))return result('unrestricted','原文说明应往届均可或毕业年份不限');
    if(!years.size)return unknown('现有岗位信息未明确适用的毕业届别');
    const stated=[...years].sort().join('、')+'届';
    if(/非20\d{2}届|20\d{2}届.{0,5}(?:除外|除开|不接受)|仅限.{0,10}以[前后]|20\d{2}届(?:及|或)?以[前后]/.test(evidence))return unknown('原文另有届别范围或例外，须核对');
    const conditional=/择业期|未就业|未落实|境外.{0,14}(?:另|毕业时间)|往届|放宽|亦可|也可/.test(evidence);
    if(years.has(prefs.year)){
      if(conditional)return unknown('列有'+stated+'，另有就业状态或适用范围等条件');
      return result('match','原文列有'+stated);
    }
    if(conditional||/毕业时间.{0,25}至|毕业时间.{0,25}到/.test(evidence))return unknown('原文列有'+stated+'，其他情形须核对');
    return result('mismatch','原文列明'+stated);
  }

  const degreeTerms=[/中专|中技|中职/,/高中/,/大专|专科|高职/,/本科|学士/,/硕士/,/博士/];
  const rank=i=>Math.max(1,i);
  function educationCheck(role){
    const text=norm(role.education);
    if(/^(?:不限|无学历要求|学历不限|不限学历)[。.]?$/.test(text))return result('unrestricted','原文写明学历不限');
    const indices=degreeTerms.map((pattern,i)=>pattern.test(text)?i:-1).filter(i=>i>=0);
    if(!indices.length&&/研究生/.test(text))indices.push(4,5);
    if(!indices.length)return unknown('现有信息未列出具体学历层次');
    const candidate=levels.indexOf(prefs.education), low=rank(Math.min(...indices)), high=rank(Math.max(...indices));
    if(/放宽|可考虑|初始学历|在读|在京单位|另有要求|优先/.test(text))return unknown('原文学历条件需细分：'+text);
    const ceiling=/及以下|或以下|不高于|最高学历限/.test(text);
    const minimum=/以上|不低于|至少/.test(text)&&!ceiling;
    if(!indices.includes(candidate)&&rank(candidate)===1&&low===1)return unknown('须核对高中和中职学历的适用范围：'+text);
    if(indices.includes(candidate)||(minimum&&rank(candidate)>=high)||(ceiling&&rank(candidate)<=high))return result('match','原文学历条件：'+text);
    if(rank(candidate)<low||/仅限|限招|以下|最高/.test(text))return result('mismatch','原文学历条件：'+text);
    return unknown('原文列为“'+text+'”，更高或其他学历能否报考需核对');
  }
  function majorCheck(role){
    const text=norm(role.major), target=norm(prefs.major).replace(/专业$/,'').toLowerCase();
    if(!text||!target||/见.*原文|详见|见岗位表|见职位描述/.test(text))return unknown('现有信息未列出可核对的专业名称');
    if(/^(?:专业不限|不限专业|不限|无专业要求)(?:$|[，,。；;（(])/.test(text))return result('unrestricted','原文写明专业不限');
    if(/不含|不包括|不接受|除外|不得|学位|优先|研究方向|原则上/.test(text))return unknown('专业另有方向、优先或限制条件，请核对原文');
    const parts=text.toLowerCase().split(/[、,，；;。或/\n]/).map(s=>s.trim()
      .replace(/^(?:专业要求[:：]?|专业方向为|限招|仅限|限|[a-z]?\d{4,8}[kKtT]?\s*)/,'')
      .replace(/[（(][a-z\d]{4,9}[)）]/ig,'')
      .replace(/(?:等|及)?(?:相关专业|专业|相关)$/,'').trim()).filter(Boolean);
    if(parts.includes(target))return result('match','原文列有“'+prefs.major+'”');
    if(/相关|相近|或同等|等|类|方向|含|\d{4}|要求|熟悉|具备/.test(text)||parts.some(p=>p.includes(target)||target.includes(p))){
      return unknown('原文使用专业大类、相关专业或其他表述，请核对专业目录');
    }
    if(parts.length&&parts.every(p=>/^[\u4e00-\u9fa5a-z]{2,22}$/.test(p)))return result('mismatch','所填专业未列入原文列举的专业');
    return unknown('专业名称需与原文核对');
  }

  function buildCityIndex(roles){
    cityProvince.clear();
    for(const [province,cities] of Object.entries(legacyCities))for(const city of cities.split(' '))cityProvince.set(city,province);
    for(const city of municipalities)cityProvince.set(city,city);
    for(const role of roles){
      for(const part of norm(role.location).split(/[、，,；;/]/)){
        const place=part.trim();
        const match=place.match(/^([^·]+)·([\u4e00-\u9fa5]{2,15})(?:-|$)/);
        if(match&&provinces.includes(match[1]))cityProvince.set(trimCity(match[2]),match[1]);
        const city=place.match(/^([\u4e00-\u9fa5]{2,15})-/);
        if(city&&role.workProvinces?.length===1&&!provinces.includes(trimCity(city[1]))&&!/海外|中国|全国|国内|公司|项目/.test(city[1]))cityProvince.set(trimCity(city[1]),role.workProvinces[0]);
      }
    }
  }
  function cityCheck(role){
    const text=norm(role.location), target=trimCity(prefs.city);
    if(!target||!text||/见原文|见岗位原文|通讯地址|总部地址|面试地点|宣讲地点/.test(text))return unknown('岗位工作地点未明确');
    // A named city/province is not a confirmed workplace when placement is conditional.
    if(/全国|中国$|国内|具体|项目|分配|服从|等地|待定|境内|详见|根据/.test(text))return unknown('存在统筹分配或未细分的工作地');
    const known=role.workProvinces||[];
    if(provinces.includes(target)&&known.includes(target))return result('match','岗位工作地列有'+target);
    const province=cityProvince.get(target);
    const parts=text.split(/[、,，；;/]/).map(s=>s.trim()).filter(Boolean);
    const found=parts.some(part=>{
      if(part===target||part.startsWith(target+'市')||part.startsWith(target+'-')||part.startsWith(target+'·'))return true;
      if(!province)return false;
      const stripped=part.replace(new RegExp('^'+province+'(?:省|壮族自治区|回族自治区|维吾尔自治区|自治区)?[·\\-\\s]*'),'');
      return stripped===target||stripped.startsWith(target);
    });
    if(found)return result('match','岗位工作地列有'+target);
    if(!province&&!provinces.includes(target))return unknown('无法从原文确认所填地点，工作地为'+text);
    if(province&&parts.some(p=>trimCity(p).replace(/省内.*$/,'')===province||p===province+'省内'))return unknown('原文仅列出'+province+'，具体城市需核对');
    if(known.length&&!known.includes(province||target))return result('mismatch','公布的工作地为'+text);
    if(parts.every(part=>[...cityProvince.keys()].some(city=>part===city||part.startsWith(city)||part.includes('·'+city)||part.includes('省'+city)||part.startsWith(cityProvince.get(city)+city))))return result('mismatch','公布的工作地为'+text);
    return unknown('现有地点信息不足，原文工作地为'+text);
  }

  const rules={year:yearCheck,education:educationCheck,major:majorCheck,city:cityCheck};
  const tags={match:'所选条件匹配',unknown:'部分条件待核实',mismatch:'与所选条件不符',none:''};
  function explain(role){
    if(cache.has(role))return cache.get(role);
    const items=Object.keys(labels).filter(k=>prefs[k]).map(k=>({field:k,label:labels[k],...rules[k](role)}));
    const status=!items.length?'none':items.some(i=>i.status==='mismatch')?'mismatch':items.some(i=>i.status==='unknown')?'unknown':'match';
    const value={status,label:tags[status],items};
    cache.set(role,value);
    return value;
  }
  function matches(role){
    const {status}=explain(role);
    return status!=='mismatch'&&(status!=='unknown'||prefs.includeUnknown);
  }

  function option(select,value,label=value){select.add(new Option(label,value));}
  function syncForm(){
    if(!panel)return;
    for(const name of Object.keys(labels))panel.querySelector('[name='+name+']').value=prefs[name];
    panel.querySelector('[name=includeUnknown]').checked=prefs.includeUnknown;
  }
  function commit(next){
    prefs=next;cache=new WeakMap();
    let local=true;
    try { window.GaojiuChoices.setItem(storageKey,JSON.stringify(prefs)); } catch {local=false;}
    syncForm();
    if(panel)panel.querySelector('[role=status]').textContent=active()?(local?'已应用并保存。':'已应用于本次浏览。'):'已清空我的条件。';
    onChange();
  }
  function clear(){commit({...defaults});}
  function init({roles=[],notices:sourceNotices=[],onChange:callback=()=>{}}={}){
    prefs=loadPreferences();cache=new WeakMap();onChange=callback;
    buildCityIndex(roles);notices=new Map();
    for(const n of sourceNotices){
      if(!n.company||!n.url||n.sourceIsDirectory)continue;
      if(!notices.has(n.company))notices.set(n.company,new Map());
      notices.get(n.company).set(n.url,n);
    }
    panel=document.getElementById('eligibilityPanel');
    if(!panel)return;
    panel.innerHTML='<form class="eligibility-form"><div class="eligibility-fields"><label>毕业届别<select name="year"></select></label><label>学历<select name="education"></select></label><label>专业<input name="major" maxlength="60" placeholder="如 计算机科学与技术" autocomplete="off"></label><label>意向工作地<input name="city" list="eligibilityCities" maxlength="40" placeholder="如 武汉" autocomplete="off"></label><datalist id="eligibilityCities"></datalist></div><label class="eligibility-unknown"><input type="checkbox" name="includeUnknown">同时显示条件待核实的岗位</label><div class="eligibility-actions"><button class="eligibility-apply" type="submit">应用条件</button><button type="button" class="textbtn" data-clear-eligibility>清空条件</button><span role="status" aria-live="polite"></span></div></form>';
    const form=panel.querySelector('form');
    const yearSelect=form.querySelector('[name=year]'), eduSelect=form.querySelector('[name=education]');
    option(yearSelect,'','不限届别');option(eduSelect,'','不限学历');
    const now=Number(new Intl.DateTimeFormat('en',{timeZone:'Asia/Shanghai',year:'numeric'}).format(new Date()));
    const years=new Set([prefs.year,...Array.from({length:12},(_,i)=>String(now-6+i))].filter(Boolean));
    for(const year of [...years].sort().reverse())option(yearSelect,year,year+'届');
    for(const level of levels)option(eduSelect,level);
    const suggestions=form.querySelector('datalist');
    for(const place of [...new Set([...cityProvince.keys(),...provinces])].sort((a,b)=>a.localeCompare(b,'zh-CN')))suggestions.append(new Option(place,place));
    syncForm();
    document.addEventListener('gaojiu:choices-changed', ({detail}) => {
      if (detail?.keys && !detail.ownerChanged && !detail.keys.includes(storageKey)) return;
      prefs=loadPreferences();cache=new WeakMap();
      if(prefs.year && ![...yearSelect.options].some(option=>option.value===prefs.year))option(yearSelect,prefs.year,prefs.year+'届');
      syncForm();
      panel.querySelector('[role=status]').textContent='';
      onChange();
    });
    form.onsubmit=e=>{
      e.preventDefault();
      const data=new FormData(form);
      const next=Object.fromEntries(Object.keys(labels).map(k=>[k,norm(data.get(k))]));
      commit({...next,includeUnknown:data.has('includeUnknown')});
    };
    form.querySelector('[data-clear-eligibility]').onclick=clear;
  }
  window.Eligibility={init,active,matches,explain,summary,clear,preference:field=>prefs[field]||''};
})();
