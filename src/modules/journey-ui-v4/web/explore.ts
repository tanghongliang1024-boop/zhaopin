import type {Atlas,ViewState,Services} from '../contracts';
import {btn,esc,facts,field,grid,item,link,note,panel,save,select} from './html';
export const phaseNames:Readonly<Record<string,string>>={foundation:'基础学习',project:'项目实践',internship:'实习准备',job:'求职准备','job-search':'求职准备'};
export function careerOptions(atlas:Atlas):[string,string][]{return atlas.careers.map(c=>[c.id,c.name]);}
export function regionOptions(atlas:Atlas):[string,string][]{return (atlas.regions??atlas.cities).map(c=>[c.code,c.province+' · '+c.name]);}
export const educationOptions:[string,string][]=[['bachelor','普通本科'],['vocational-bachelor','职业本科'],['college','高职专科']];
export function explore(atlas:Atlas,s:ViewState,now:Date,market?:Services['market']){
  const c=atlas.careers.find(x=>x.id===s.careerId);
  const matches=atlas.majors.filter(m=>m.level===s.majorLevel&&s.majorText.length>0&&(m.code===s.majorText||m.name.includes(s.majorText)));
  const selected=atlas.majors.find(m=>m.level===s.majorLevel&&m.code===s.majorCode);
  const result=selected?atlas.exploreMajor(selected.level,selected.code):null;
  const publicSources=atlas.sources.filter(src=>src.careerId===c?.id);
  const skill=atlas.skills&&s.skillTerm?atlas.skills(s.skillTerm):[];
  const catalog=panel('职业与专业目录',grid(select('browse-career','选择职业',careerOptions(atlas),s.careerId)+select('browse-city','目标城市',[['','全国'],...regionOptions(atlas)],s.region))+
    '<form data-form="find-skill">'+field('skill-term','用课程、作品或实训技能找职业',s.skillTerm,'search',true)+save('查技能方向')+'</form>'+(s.skillTerm?skill.length?skill.map(x=>btn(x.name,'browse',x.id)).join(' '):note('暂未匹配这项技能，可继续浏览全部职业。'):'')+'<p class="meta">'+esc(atlas.version)+' · '+atlas.careers.length+' 个职业入口</p>'+
    '<form data-form="find-major">'+grid(select('major-level','专业目录层次',educationOptions,s.majorLevel)+field('major-text','专业名称或代码',s.majorText,'search',true))+save('查专业方向')+'</form>'+
    (s.majorText?matches.length?select('browse-major','匹配的专业',[['','请选择专业'],...matches.slice(0,100).map(m=>[m.code,m.name+' · '+m.code] as [string,string])],s.majorCode)+note('匹配 '+matches.length+' 项，最多列出 100 项，可用完整名称或代码缩小范围。'):note('未找到该名称或代码。可换用当前目录代码，或从职业列表继续。'):'')+
    (selected&&result?item(selected.name+' · '+selected.code,link(selected.sourceUrl,'专业目录原文')+note(({direct:'有经核对的直接对口方向',related:'仅有能力相近方向',pending:'方向待补，仍可浏览全部职业'} as Record<string,string>)[result.state]??'待核实')+result.matches.map(m=>'<p>'+btn(atlas.careers.find(c=>c.id===m.careerId)?.name??m.careerId,'browse',m.careerId)+' '+esc(m.kind==='direct'?'直接对口':m.kind==='related'?'能力相近':'核验依据')+' · '+esc(m.reason)+' '+link(m.sourceUrl,'映射依据')+'</p>').join('')):''));
  const jobSearch=new URLSearchParams({career:s.careerId,cohort:String(s.cohort)});
  if(s.region)jobSearch.set('region',s.region);
  function graduateLink(careerId:string,label:string){
    const query=new URLSearchParams(jobSearch);
    query.set('career',careerId);
    return '<a href="./graduate.html?'+esc(query.toString())+'">'+esc(label)+'</a>';
  }
  const career=c?panel('职业资料','<h3>'+esc(c.name)+'</h3>'+facts([['职业职责',c.duty],['可探索的职业方向',c.directions.map(d=>d.name).join('、')||'按实际公告核对'],['能力与入门要求',c.requirement],['可以准备的成果',c.evidence],['资格核验',c.qualification],['产业',c.industry],['AI 可辅助',c.aiSupport],['现场职责',c.onsite]])+link(c.sourceUrl,'查看职业依据')+' · '+graduateLink(c.id,'带入毕业选岗')+c.directions.filter(d=>d.href==='./graduate.html?career='+d.id).map(d=>' · '+graduateLink(d.id,'查看此方向岗位 · '+d.name)).join('')+(c.qualificationSources??[]).map(s=>'<p>'+link(s.url,s.title)+' · '+esc(s.scope)+' · 核验 '+esc(s.checkedAt)+'</p>').join('')+
    '<div class="cards">'+c.tasks.map(t=>item(phaseNames[t.phase]??t.phase,'<p>'+esc(t.action)+'</p>'+note('交付物　'+t.deliverable))).join('')+'</div>'+
    publicSources.map(x=>item(x.title,facts([['来源',x.publisher],['日期',x.publishedAt],['适用范围',x.scope],['状态',x.status==='historical'?'历史资料':'参考资料']])+note(x.excerpt)+link(x.sourceUrl,'查看资料原文'))).join('')):'';
  const cityCodes=[s.region,s.otherRegion].filter(Boolean),observations=market?.(s.careerId,s.cohort,now.toISOString(),cityCodes);
  const cityCard=(code:string)=>{
    if(!code)return '';
    const city=atlas.cities.find(x=>x.code===code),r=observations?.cities.find(x=>x.code===code);
    const name=(atlas.regions??atlas.cities).find(x=>x.code===code)?.name??code;
    const complete=r?.coverage==='complete'&&!!r.sourceUrls.length&&!!r.asOf;
    const scope=complete?'已完成盘点':r?.coverage==='partial'?'部分盘点':r?.coverage==='unreviewed'?'未盘点':
      r?.coverage==='unavailable'?'来源暂不可读':'盘点依据待核实';
    const count=complete?'本站已核验 '+r.observedOpen+' 条':r?.observedOpen?'至少 '+r.observedOpen+' 条':'盘点未完成，当前资料不足';
    return item(name,facts([['职业和届别',(c?.name??'')+' · '+s.cohort+'届'],['盘点范围',scope],['当前已核验开放职位',count],['最近核验',r?.asOf??'尚无核验日期'],['已核验来源数',r?.sourceUrls.length??'待核实'],['城市产业',city?.industry??'本地资料待补'],['近'+(observations?.windowDays??90)+'天可用税前月薪样本',r?.salaryN??'未知'],['排除薪资样本',r?.excludedSalary??'未知'],['覆盖单位',r?.employers??'未知'],['税前月薪中点 P25/P50/P75',r?.quartiles?.join(' / ')??'未达到可比样本门槛'],['近'+(observations?.windowDays??90)+'天核验的竞争样本',r?.competition?r.competition.period+' · '+r.competition.applications+'人 / '+r.competition.seats+'名额':'缺同批人数或名额'],['就业流向',city?.flow??'资料待补']])+note(r?.reason??'')+
      link(city?.sourceUrl,'城市资料来源')+' '+link(r?.searchUrl,'查找岗位原文')+(r?.sourceUrls.length?'<details><summary>核验来源</summary>'+r.sourceUrls.map((url,i)=>link(url,'来源 '+(i+1))).join(' · ')+'</details>':''));
  };
  const national=observations&&s.region?note('全国同职业、同届当前开放样本按职位和批次去重，'+
    (observations.uniqueOpen?'已观察到 '+observations.uniqueOpen+' 条。':'暂缺开放样本。')+'跨城岗位在各工作地分别显示，工作地未明确的开放岗位仅计入全国。统计截至 '+observations.asOf+'。'):'';
  const coverage=atlas.coverage?.(s.majorLevel);
  const directory=coverage?panel('专业目录覆盖',facts([['目录版本',coverage.version],['专业总数',coverage.total],['已有直接方向',coverage.direct.length],['仅有相近方向',coverage.related.length],['待补方向',coverage.pending.length]])+'<details><summary>查看未映射专业代码</summary><p>'+esc(coverage.pending.join('、')||'暂无')+'</p></details>'):'';

  return catalog+directory+career+panel('城市对照',field('market-cohort','对照毕业届别',s.cohort,'number')+select('other-city','对照城市',[['','选择另一城市'],...regionOptions(atlas).filter(x=>x[0]!==s.region)],s.otherRegion)+national+'<div class="cards">'+cityCard(s.region)+cityCard(s.otherRegion)+'</div>'+(s.region?'':note('先选择目标城市，再对照产业及有来源的岗位资料。')));
}
