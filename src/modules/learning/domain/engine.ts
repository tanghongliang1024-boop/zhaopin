import type { Assessment, Catalog, CareerId, DiagnosisItem, GrowthTask, Profile } from '../../../contracts/growth';
export function taskId(p: Profile, career: CareerId, requirement: string, version: string): string { return `${version}|${p.term}|${career}|${requirement}`; }
const invalid = (message: string): never => { throw Object.assign(new Error(message),{code:'validation'}); };
function object(v: unknown, fields: string[], label: string): asserts v is Record<string, unknown> {
  if (!v || typeof v !== 'object' || Array.isArray(v) || Object.keys(v).some(k=>!fields.includes(k)) || fields.some(k=>!Object.hasOwn(v,k))) invalid(`${label}字段不完整或包含未支持字段`);
}
function text(v: unknown, max: number, label: string, min=0): asserts v is string {
  if (typeof v !== 'string' || [...v].length > max || [...v.trim()].length < min || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v)) invalid(`${label}长度或格式不正确`);
}
export function validateProfile(input: unknown, catalog: Catalog, today: string): Profile {
  object(input,['stage','education','major','term','goals','travel','shifts','evidence','taskStates','taskNotes'],'档案');
  if (typeof input.stage!=='string' || !['high-school','university','graduate'].includes(input.stage)) invalid('请选择当前阶段');
  if (typeof input.education!=='string' || !['unknown','college','bachelor','master','doctor'].includes(input.education)) invalid('学历选项不正确');
  text(input.major,100,'专业'); text(input.term,32,'学期',1);
  if (input.term.includes('|')) invalid('学期不能包含竖线');
  for (const field of ['travel','shifts']) if (typeof input[field]!=='string' || !['unknown','yes','no'].includes(input[field])) invalid('工作偏好不正确');
  if (!Array.isArray(input.goals) || input.goals.length < 1 || input.goals.length > 3) invalid('请选择1—3个职业目标');
  const goals = input.goals as unknown[];
  const careerSet = new Set<string>();
  for (const goal of goals) {
    object(goal,['careerId','regionCodes'],'目标');
    if (!catalog.careers.some(c=>c.id===goal.careerId) || careerSet.has(String(goal.careerId))) invalid('职业不存在或重复');
    careerSet.add(String(goal.careerId));
    if (!Array.isArray(goal.regionCodes) || !goal.regionCodes.length || goal.regionCodes.length > 42 || new Set(goal.regionCodes).size !== goal.regionCodes.length || goal.regionCodes.some(code=>!catalog.regions.some(r=>r.code===code))) invalid('请选择有效且不重复的就业地区');
  }
  if (!Array.isArray(input.evidence) || input.evidence.length > 30) invalid('成果格式不正确');
  const requirements = catalog.careers.flatMap(c=>c.requirements);
  const evidenceIds=new Set<string>();
  for (const e of input.evidence as unknown[]) {
    object(e,['requirementId','state','title','note','url','date'],'成果');
    if (!requirements.some(r=>r.id===e.requirementId) || evidenceIds.has(String(e.requirementId))) invalid('能力关联不存在或重复');
    evidenceIds.add(String(e.requirementId));
    if (typeof e.state!=='string' || !['has','lacks','unknown','not_applicable'].includes(e.state)) invalid('能力自报状态不正确');
    text(e.title,100,'成果标题'); text(e.note,2000,'成果说明'); text(e.url,2000,'成果链接');text(e.date,10,'成果日期');
    if(e.state==='has' && (!e.title.trim() || !e.note.trim())) invalid('请填写成果标题和说明');
    if(e.url) { try { const u=new URL(e.url);if(!['http:','https:'].includes(u.protocol) || u.username || u.password) invalid('只接受不含账号口令的HTTP(S)链接'); } catch { invalid('成果链接格式不正确'); } }
    if(e.date && (!/^\d{4}-\d{2}-\d{2}$/.test(e.date) || !Number.isFinite(Date.parse(e.date)) || new Date(e.date).toISOString().slice(0,10)!==e.date || e.date>today.slice(0,10))) invalid('成果日期应为有效的过去或今天日期');
  }
  for(const field of ['taskStates','taskNotes'] as const) {
    const entries=input[field];if(!entries || typeof entries!=='object' || Array.isArray(entries) || Object.keys(entries).length>500) invalid('任务记录格式不正确');
    for(const [key,value] of Object.entries(entries as Record<string,unknown>)) {
      const parts=key.split('|');
      if(parts.length!==4 || parts[0]!==catalog.version || !parts[1] || [...parts[1]].length>32 || !catalog.careers.some(c=>c.id===parts[2] && c.requirements.some(r=>r.id===parts[3]))) invalid('任务与职业、能力或版本不一致');
      if(field==='taskStates' && (typeof value!=='string' || !['todo','doing','done','dismissed'].includes(value))) invalid('任务状态不正确');
      if(field==='taskNotes') text(value,1000,'任务备注');
    }
  }
  return structuredClone(input) as unknown as Profile;
}
export function assess(p: Profile, catalog: Catalog, now: string): Assessment {
  const items: DiagnosisItem[]=[]; const candidates: (GrowthTask & {priority: number})[]=[];
  for(const goal of p.goals) {
    const career=catalog.careers.find(c=>c.id===goal.careerId);
    if(!career) throw Object.assign(new Error('职业模板不可用，请刷新目录'),{code:'validation'});
    for(const r of career.requirements) {
      const e=p.evidence.find(x=>x.requirementId===r.id);
      let state: DiagnosisItem['state']='unknown', explanation='尚未提供足够资料，请补充本人经历或成果说明。';
      if(r.appliesTo && !r.appliesTo.includes(p.stage)) {state='not_applicable';explanation='当前阶段仅作路径了解，本阶段不评价此项工程实践。';}
      else if(e?.state==='lacks') {state='gap';explanation='你明确自报尚无相关经验，可按建议逐步实践。';}
      else if(e?.state==='has' && e.title.trim() && [...e.note.trim()].length>=20) {state='met';explanation='已提供本人自报成果说明；仅表示本条成长材料已齐备，未经第三方认证。';}
      items.push({careerId:goal.careerId,requirementId:r.id,title:r.title,state,explanation,source:r.source});
      if(state==='unknown' || state==='gap') {
        const id=taskId(p,goal.careerId,r.id,catalog.version);
        candidates.push({id,careerId:goal.careerId,requirementId:r.id,title:state==='unknown'?`补充资料：${r.title}`:`实践：${r.title}`,reason:state==='unknown'?'补充已有经历；若尚无经验，请明确选择，再形成练习建议。':r.description,status:p.taskStates[id]??'todo',kind:state==='unknown'?'clarify':'practice',source:r.source,priority:r.priority});
      }
    }
  }
  const tasks=candidates.sort((a,b)=>a.priority-b.priority || a.id.localeCompare(b.id)).slice(0,5).map(({priority:_priority,...task})=>task);
  return {catalogVersion:catalog.version,engineVersion:'growth-rules-1.0.0',items,tasks,evaluatedAt:now};
}
