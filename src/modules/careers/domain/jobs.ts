import { publicJobKey } from '../../../contracts/growth.ts';
import type { Profile, PublicJob, Region, JobComparison, DiagnosisState } from '../../../contracts/growth.ts';

export type DeadlinePort = (role: Record<string, unknown>, now: number) => { state: string };
export interface NormalizedLocation { state: 'certain' | 'choice' | 'uncertain' | 'outside'; regionCodes: string[] }
type Check = JobComparison['checks'][number];
const text = (value: string) => value.normalize('NFKC').trim();
const unknownLocation = (): NormalizedLocation => ({ state: 'uncertain', regionCodes: [] });
const check = (label: string, state: DiagnosisState, explanation: string): Check => ({ label, state, explanation });

/** Only interprets a published work-location field; company addresses are not evidence. */
export function normalizeLocation(raw: string, regions: readonly Region[]): NormalizedLocation {
  const value = text(raw);
  // A city in an employer's name is not a work site. 随州 is itself a city.
  if (!value || /随(?!州)|项目|分配|服从|统筹|待定|省内|全国|各地|详见|见.{0,5}原文|报名|考点|考场|考试|笔试|待确认|待核实|待安排|未确定|未明确|总部|公司|集团|企业名称|单位名称|通讯|面试|宣讲|联系地址|等地|出差/.test(value)) return unknownLocation();
  const parts = value.split(/[、，,；;\/\n]+/).map(p => p.trim()).filter(Boolean);
  const found = new Set<string>();
  const places = new Set<string>();
  // A small reviewed exclusion dictionary, not additional selectable destinations.
  // See official municipal sources in docs/data/V1数据来源与缺口.md.
  const outsideCities = [{name:'北京',province:'北京'},{name:'上海',province:'上海'},{name:'广州',province:'广东'},{name:'深圳',province:'广东'}];
  const tokens = [...regions.flatMap(region => [region.name, ...(region.aliases ?? [])]
    .map(name => ({ name, code: region.code as string | null, province: region.province, place: region.code }))),
  ...outsideCities.flatMap(city => [city.name, city.name+'市'].map(name => ({name,code:null,province:city.province,place:'outside:'+city.name})))]
    .sort((a, b) => b.name.length - a.name.length);
  for (const original of parts) {
    let part = original.replace(/^(?:工作地点|工作地址|工作地|就业地点|地点)\s*[:：]\s*/, '').replace(/\s+/g, '');
    const prefix = /^(湖南|湖北|江西|广东)(?:省)?[·\-]?/.exec(part);
    if (prefix) part = part.slice(prefix[0].length);
    // Match from the beginning and longest first: 沙市区 cannot match 长沙市区.
    const candidate = tokens.find(({ name }) => part.startsWith(name) &&
      (part.length === name.length || /^[市区县州镇乡·\-—（(\d]/.test(part.slice(name.length))));
    if (!candidate || (prefix && candidate.province.replace(/省$/, '') !== prefix[1])) return unknownLocation();
    places.add(candidate.place);
    if (candidate.code) found.add(candidate.code);
  }
  if (!places.size) return unknownLocation();
  if (!found.size) return {state:'outside',regionCodes:[]};
  return { state: places.size > 1 ? 'choice' : 'certain', regionCodes: [...found] };
}

function educationCheck(profile: Profile, job: PublicJob): Check {
  const original = text(job.education);
  if (profile.stage === 'high-school') return check('学历', 'not_applicable', '当前招聘学历仅供了解未来路径；本次不对高中阶段作可投资格结论。');
  if (profile.education === 'unknown' || !original) return check('学历', 'unknown', '本人学历或岗位学历要求未提供，须补充后核对。');
  const compact = original.replace(/\s+/g, '');
  const levels: Record<string, number> = { 大专: 1, 专科: 1, 本科: 2, 硕士: 3, 硕士研究生: 3, 博士: 4, 博士研究生: 4 };
  const own: Record<Profile['education'], number> = { unknown: 0, college: 1, bachelor: 2, master: 3, doctor: 4 };
  if (/^(?:学历不限|不限学历|不限)$/.test(compact)) return check('学历', 'met', '招聘原文写明学历不限；其他资格仍需核对。');
  const match = /^(大专|专科|本科|硕士研究生|硕士|博士研究生|博士)(?:学历|学位)?(及以上|以上|及以下|以下)?(?:学历|学位)?$/.exec(compact);
  if (!match) return check('学历', 'unknown', '原文学历存在多种路径、优先或例外条件，请核对：' + original);
  const required = levels[match[1]!]!, actual = own[profile.education];
  if (!match[2] && actual > required) return check('学历', 'unknown', '原文只标明' + original + '，未明确较高学历是否适用，请核对招聘说明。');
  const met = match[2]?.includes('以上') ? actual >= required : match[2]?.includes('以下') ? actual <= required : actual === required;
  return check('学历', met ? 'met' : 'gap', '按本人填写与明确原文对照：' + original + '。不代表全部报考条件已满足。');
}

function majorCheck(profile: Profile, job: PublicJob): Check {
  const actual = text(profile.major).replace(/专业$/, '');
  const original = text(job.major);
  if (profile.stage === 'high-school') return check('专业', 'not_applicable', '当前招聘专业用于了解未来路径，不把意向专业视为已取得专业。');
  if (!actual || !original) return check('专业', 'unknown', '本人专业或招聘专业未提供，不能视为满足。');
  if (/^(?:专业不限|不限专业|不限)$/.test(original)) return check('专业', 'met', '原文明确专业不限；不表示其他条件已满足。');
  // Compound requirements need an explicit parser. Do not reject “与”: it is
  // part of legitimate names such as 数学与应用数学 and 计算机科学与技术.
  if (/相关|类|等|优先|原则|见|方向|不含|除外|不限|学位|研究|且|并|或/.test(original)) return check('专业', 'unknown', '原文包含专业大类或条件说明，需按招聘目录核验：' + original);
  const listed = original.split(/[、，,；;\/]/).map(s => s.trim().replace(/专业$/, '')).filter(Boolean);
  if (!listed.length || listed.some(s => !/^[\u4e00-\u9fff]{4,30}$/.test(s))) return check('专业', 'unknown', '专业名称或代码映射尚未核验，请对照招聘原文。');
  return check('专业', listed.includes(actual) ? 'met' : 'gap', '仅按原文明列专业名称对照：' + original + '；同名方向、学历层次仍需核实。');
}

function workingCondition(profile: Profile, job: PublicJob, type: 'travel' | 'shifts'): Check {
  const label = type === 'travel' ? '出差' : '倒班';
  const pattern = type === 'travel' ? '出差' : '(?:倒班|轮班|夜班)';
  const raw = text(job.requirements);
  const arrangements = raw.split(/[。\n]/).filter(s => new RegExp(pattern).test(s));
  const clauses = arrangements.flatMap(s => s.split(/[,;](?!\s*或)/)).filter(s => new RegExp(pattern).test(s));
  // An alternative may qualify both preceding items, including across a semicolon.
  // An unrelated phrase such as 本科或硕士 does not qualify a later obligation.
  const alternative = /任选|[二三两]选一|任一|择一|至少.{0,6}一项|满足其一|其一|之一|(?:二者|两者|至少|任)选一/;
  if (clauses.some(s => /或/.test(s) || alternative.test(s)) ||
      arrangements.some(s => /出差/.test(s) && /倒班|轮班|夜班/.test(s) && alternative.test(s))) {
    return check(label, 'unknown', '工作安排存在多种选择，请按原文核实适用条件。原文为“'+job.requirements+'”');
  }
  if (new RegExp('(?:无需|不需要|不需|不涉及)(?:接受|进行|安排)?(?:长期|频繁)?' + pattern).test(raw)) return check(label, 'not_applicable', '原文明示无需该工作安排。');
  if (!clauses.length || clauses.some(s => /优先|可能|视情况|可选|自愿/.test(s))) return check(label, 'unknown', '未取得明确且适用于本岗位的工作安排，请核对原文。');
  const required = clauses.some(s => new RegExp('(?:需|须|要求|能够|能|接受|适应).{0,24}' + pattern).test(s));
  if (!required || profile[type] === 'unknown') return check(label, 'unknown', '本人偏好或岗位条件未明确，不能视为冲突或满足。');
  return check(label, profile[type] === 'yes' ? 'met' : 'gap', profile[type] === 'yes' ? '本人表示可接受，招聘原文存在对应安排。' : '本人不接受，招聘原文明确要求该安排；请先核实是否可调整。');
}

function status(job: PublicJob, now: Date, deadlineInfo?: DeadlinePort): JobComparison['status'] {
  if (!deadlineInfo || !Number.isFinite(now.getTime())) return 'unknown';
  try {
    // Reuse the shipped Beijing-time parser through an explicit port. No year inference here.
    const result = deadlineInfo({ deadline: job.deadline, ...job.timing }, now.getTime()).state;
    return result === 'open' || result === 'closed' || result === 'upcoming' ? result : 'unknown';
  } catch { return 'unknown'; }
}

export function compareJobs(profile: Profile, jobs: readonly PublicJob[], regions: readonly Region[], now: Date, deadlineInfo?: DeadlinePort): JobComparison[] {
  const unique = new Map<string, PublicJob>();
  for (const job of jobs) {
    const key = publicJobKey(job.id, job.batch);
    if (!unique.has(key)) unique.set(key, job);
  }
  const output: JobComparison[] = [];
  for (const job of unique.values()) {
    const goals = profile.goals.filter(goal => job.careerIds.includes(goal.careerId));
    if (!goals.length) continue;
    const location = normalizeLocation(job.location, regions);
    const requested = new Set(goals.flatMap(goal => goal.regionCodes));
    const matchedRegions = location.regionCodes.filter(code => requested.has(code));
    const regionState: JobComparison['regionState'] = location.state === 'uncertain' ? 'uncertain' : !matchedRegions.length ? 'outside' : location.state;
    output.push({ job, regionState, matchedRegions, status: status(job, now, deadlineInfo), checks: [
      educationCheck(profile, job), majorCheck(profile, job), workingCondition(profile, job, 'travel'), workingCondition(profile, job, 'shifts'),
      check('其他招聘条件', 'unknown', '届别、经验、资格证书、体检及其他要求尚需逐项核对原文；本页不构成可投资格承诺。'),
    ] });
  }
  const priority = { open: 0, upcoming: 1, unknown: 2, closed: 3 };
  return output.sort((a, b) => priority[a.status] - priority[b.status] || a.job.id.localeCompare(b.job.id));
}
