import { getSchoolProfile, type SchoolProfileSchool, type SchoolRegistry } from '../domain/school-profile';
const escapeHtml=(value:string):string=>value.replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]!));

/** Pure, escaped markup. Only confirmed attributes become visible badges. */
export function renderSchoolProfile(school: SchoolProfileSchool, registry?: SchoolRegistry | null): string {
  const profile=getSchoolProfile(school,registry);
  const basics=profile.basicTags.map(label=>'<span class="ad-school-basic">'+escapeHtml(label)+'</span>').join('');
  const badges=profile.featureTags.map(({key,label})=>'<span class="ad-school-badge" data-designation="'+escapeHtml(key)+'" data-status="yes">'+escapeHtml(label)+'</span>').join('');
  const sources=profile.sources.map(source=>'<li><a href="'+escapeHtml(source.url)+'" target="_blank" rel="noopener noreferrer">'+escapeHtml(source.title)+'</a></li>').join('');
  const regionalDate=profile.provincialVerifiedAt?'<p>省级院校称谓与建设项目核对日期：'+escapeHtml(profile.provincialVerifiedAt)+'</p>':'';
  return '<section class="ad-panel ad-school-profile" data-school-profile><h2>院校概况</h2>'+
    '<div class="ad-school-tagline" aria-label="院校属性">'+basics+(basics&&badges?'<span class="ad-school-tag-divider" aria-hidden="true">|</span>':'')+badges+'</div>'+
    (sources?'<details class="ad-school-profile-sources"><summary>资料来源</summary>'+regionalDate+'<ul>'+sources+'</ul></details>':'')+'</section>';
}
