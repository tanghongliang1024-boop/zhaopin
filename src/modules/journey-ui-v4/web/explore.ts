import type {Atlas,ViewState} from '../contracts';
import {btn,esc,facts,field,grid,item,link,note,panel,save,select} from './html';
export const phaseNames:Readonly<Record<string,string>>={foundation:'基础学习',project:'项目实践',internship:'实习准备',job:'求职准备','job-search':'求职准备'};
export function careerOptions(atlas:Atlas):[string,string][]{return atlas.careers.map(c=>[c.id,c.name]);}
export function regionOptions(atlas:Atlas):[string,string][]{return (atlas.regions??atlas.cities).map(c=>[c.code,c.province+' · '+c.name]);}
export const educationOptions:[string,string][]=[['bachelor','普通本科'],['vocational-bachelor','职业本科'],['college','高职专科']];
export function explore(atlas:Atlas,s:ViewState){
  const c=atlas.careers.find(x=>x.id===s.careerId);
  const matches=atlas.majors.filter(m=>m.level===s.majorLevel&&s.majorText.length>0&&(m.code===s.majorText||m.name.includes(s.majorText)));
  const selected=atlas.majors.find(m=>m.level===s.majorLevel&&m.code===s.majorCode);
  const result=selected?atlas.exploreMajor(selected.level,selected.code):null;
  const publicSources=atlas.sources.filter(src=>src.careerId===c?.id);
  const catalog=panel('职业与专业目录',grid(select('browse-career','选择职业',careerOptions(atlas),s.careerId)+select('browse-city','目标城市',[['','全国'],...regionOptions(atlas)],s.region))+
    '<p class="meta">'+esc(atlas.version)+' · '+atlas.careers.length+' 个职业入口</p>'+
    '<form data-form="find-major">'+grid(select('major-level','专业目录层次',educationOptions,s.majorLevel)+field('major-text','专业名称或代码',s.majorText,'search',true))+save('查专业方向')+'</form>'+
    (s.majorText?matches.length?select('browse-major','匹配的专业',[['','请选择专业'],...matches.slice(0,100).map(m=>[m.code,m.name+' · '+m.code] as [string,string])],s.majorCode)+note('匹配 '+matches.length+' 项，最多列出 100 项，可用完整名称或代码缩小范围。'):note('未找到该名称或代码。可换用当前目录代码，或从职业列表继续。'):'')+
    (selected&&result?item(selected.name+' · '+selected.code,link(selected.sourceUrl,'专业目录原文')+note(({direct:'有经核对的直接对口方向',related:'仅有能力相近方向',pending:'方向待补，仍可浏览全部职业'} as Record<string,string>)[result.state]??'待核实')+result.matches.map(m=>'<p>'+btn(atlas.careers.find(c=>c.id===m.careerId)?.name??m.careerId,'browse',m.careerId)+' '+esc(m.reason)+' '+link(m.sourceUrl,'映射依据')+'</p>').join('')):''));
  const career=c?panel('职业资料','<h3>'+esc(c.name)+'</h3>'+facts([['职业职责',c.duty],['能力与入门要求',c.requirement],['可以准备的成果',c.evidence],['资格核验',c.qualification],['产业',c.industry],['AI 可辅助',c.aiSupport],['现场职责',c.onsite]])+link(c.sourceUrl,'查看职业依据')+
    '<div class="cards">'+c.tasks.map(t=>item(phaseNames[t.phase]??t.phase,'<p>'+esc(t.action)+'</p>'+note('交付物　'+t.deliverable))).join('')+'</div>'+
    publicSources.map(x=>item(x.title,facts([['来源',x.publisher],['日期',x.publishedAt],['适用范围',x.scope],['状态',x.status==='historical'?'历史资料':'参考资料']])+note(x.excerpt)+link(x.sourceUrl,'查看资料原文'))).join('')):'';
  const cityCard=(code:string)=>{const city=atlas.cities.find(x=>x.code===code);return city?item(city.name,facts([['资料截至',city.asOf],['产业',city.industry],['岗位供给',city.supply],['薪资',city.salary],['竞争',city.competition],['就业流向',city.flow]])+link(city.sourceUrl,'城市资料来源')):'';};
  return catalog+career+panel('城市对照',select('other-city','对照城市',[['','选择另一城市'],...regionOptions(atlas).filter(x=>x[0]!==s.region)],s.otherRegion)+'<div class="cards">'+cityCard(s.region)+cityCard(s.otherRegion)+'</div>'+(s.region?'':note('先选择目标城市，再对照产业及有来源的岗位资料。')));
}
