import { getSchoolProfile, type SchoolProfileSchool, type SchoolRegistry } from '../domain/school-profile';
const escapeHtml=(value:string):string=>value.replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]!));

/** Returns escaped markup only. The existing admissions router owns insertion and lifecycle. */
export function renderSchoolProfile(school: SchoolProfileSchool, registry?: SchoolRegistry | null): string {
  const profile=getSchoolProfile(school,registry);
  const facts=profile.facts.map(({label,value})=>'<div><dt>'+escapeHtml(label)+'</dt><dd>'+escapeHtml(value)+'</dd></div>').join('');
  const designations=profile.designations.map(d=>'<div class="ad-school-designation" data-designation="'+d.key+'" data-status="'+d.status+'"><dt>'+escapeHtml(d.label)+'</dt><dd class="ad-school-designation-value">'+escapeHtml(d.statusLabel)+'</dd><dd class="ad-school-designation-scope">'+escapeHtml(d.scope)+'</dd></div>').join('');
  const focus=profile.confirmedTypes.length?profile.confirmedTypes.map(escapeHtml).join('、'):'暂无已核实的建设类型';
  const provincial=profile.provincialLabels.length?profile.provincialLabels.map(escapeHtml).join('、'):'待核实（省属重点、地方高水平等建设信息尚未补齐）';
  const sources=profile.sources.map(source=>'<li><a href="'+escapeHtml(source.url)+'" target="_blank" rel="noopener noreferrer">'+escapeHtml(source.title)+'</a><span> · '+source.year+' 年</span></li>').join('');
  return '<section class="ad-panel ad-school-profile" data-school-profile><h2>院校概况</h2>'+
    '<p class="ad-school-profile-summary">'+escapeHtml(profile.summary)+'</p><dl class="ad-school-profile-facts">'+facts+'</dl>'+
    '<h3>重点建设信息</h3><dl class="ad-school-focus"><div><dt>是否重点（建设项目口径）</dt><dd>'+(profile.priorityStatus==='yes'?'有已核实的重点建设类型':'待核实')+'</dd></div><div><dt>重点建设类型</dt><dd>'+focus+'</dd></div><div><dt>省属重点等地方建设类型</dt><dd>'+provincial+'</dd></div></dl>'+
    '<dl class="ad-school-designations">'+designations+'</dl>'+
    '<p class="ad-source">985、211为历史建设项目；双一流按所列轮次名单展示。未列入上述三类，不代表没有其他重点建设身份，也不是对办学质量的评级。</p>'+
    '<details class="ad-school-profile-sources"><summary>认定依据与核验日期</summary>'+(sources?'<ul>'+sources+'</ul>':'<p>官方认定来源待补充。</p>')+'<p>标识核验日期：'+escapeHtml(profile.verifiedAt||'待补充')+'</p></details></section>';
}
