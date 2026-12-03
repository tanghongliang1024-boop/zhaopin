import type {Assessment, Condition, Fact, Facts, Requirement} from './types';

const education = ['college', 'bachelor', 'master', 'doctor'];
type Match = 'met' | 'gap' | 'unknown';

function match(condition:Condition, fact:Fact|undefined):Match {
  if (!fact || !['self','verified'].includes(fact.source) || fact.value === '' || fact.value === 'unknown') return 'unknown';
  const actual = fact.value;
  const expected = condition.value;
  if (condition.operator === 'oneOf' && Array.isArray(expected) && typeof actual === 'string') {
    if (expected.includes(actual.trim())) return 'met';
    return condition.openList ? 'unknown' : 'gap';
  }
  if (condition.key === 'education') {
    if (typeof actual !== 'string' || typeof expected !== 'string') return 'unknown';
    const level=education.indexOf(actual), minimum=education.indexOf(expected);
    if (level < 0 || minimum < 0) return 'unknown';
    if (condition.operator === 'atLeast') return level >= minimum ? 'met' : 'gap';
  }
  if (condition.operator === 'atLeast') {
    if (typeof actual !== 'number' || typeof expected !== 'number' || !Number.isFinite(actual) || actual < 0) return 'unknown';
    return actual >= expected ? 'met' : 'gap';
  }
  if (typeof actual !== typeof expected || condition.operator !== 'equals') return 'unknown';
  return actual === expected ? 'met' : 'gap';
}

function combine(matches:Match[], mode:Requirement['mode']):Match {
  if (!matches.length) return 'unknown';
  if (mode === 'any' && matches.includes('met')) return 'met';
  if (mode === 'all' && matches.includes('gap')) return 'gap';
  if (matches.includes('unknown')) return 'unknown';
  return mode === 'all' ? 'met' : 'gap';
}
export function assessRequirements(requirements:Requirement[], facts:Facts):Assessment {
  const items = requirements.map(requirement=>{
    const matches = requirement.conditions.map(c => match(c, Object.hasOwn(facts,c.key) ? facts[c.key] : undefined));
    const state = combine(matches, requirement.mode);
    const descriptions = requirement.conditions.map((c,i)=>{
      const fact = Object.hasOwn(facts,c.key) ? facts[c.key] : undefined;
      if (!fact || matches[i] === 'unknown') return '待核实';
      const value = typeof fact.value === 'boolean' ? (fact.value?'是':'否') : fact.value;
      return (fact.source === 'verified' ? '已核验' : '本人填写') + '：' + (fact.detail || String(value));
    });
    let label = state === 'met' ? '有材料支持' : state === 'gap' ? '明确缺口' : '待核实';
    if (state !== 'met' && requirement.when === 'onboarding') label = '入职前待补';
    return {requirement,label,detail:[...new Set(descriptions)].join('、') || '请对照原文核实'};
  });
  const hard = items.filter(i=>i.requirement.priority === 'hard');
  let summary = '已列条件均有材料支持';
  if (!hard.length) summary = '公告未列明';
  else if (hard.some(i=>i.label === '明确缺口')) summary = '有明确缺口';
  else if (hard.some(i=>i.label !== '有材料支持')) summary = '需要核实';
  return {summary,items};
}
