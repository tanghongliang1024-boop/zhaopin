import type { Fields, Value } from '../contracts';
import { esc, facts, link, note } from './html';

function object(value: Value | undefined): Fields {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function cells(value: Value | undefined): Value[] {
  return Array.isArray(value) ? value : [];
}

export function decisionHistory(data: Fields): string {
  const scheme = object(data.scheme);
  const band = object(scheme.band);
  const scores = object(data.scores);
  const weights = object(data.weights);
  const evidence = object(scheme.evidence);
  const factorNames = { P: '职业', C: '城市', S: '院校专业', R: '风险' };
  const sources = cells(data.sources).filter((v): v is string => typeof v === 'string');
  const summary = facts([
    ['本人理由', data.reason], ['当时意向城市', data.region], ['目录版本', data.catalogVersion],
    ['匹配规则', data.scoreVersion], ['采用的权重版本', data.rulesVersion]
  ]);
  const grouped = Object.entries(factorNames).map(([key,name]) => {
    const items = cells(evidence[key]).map(v => {
      const e = object(v);
      return '<p>' + esc(e.label) + '　' + esc(e.points ?? '待核实') + ' ' + link(String(e.source || ''), '核对分项原文') + '</p>';
    });
    return facts([[name+'分项',scores[key]], [name+'权重', typeof weights[key] === 'number' ? weights[key]+'%' : null]]) + items.join('');
  });
  const historical = cells(scheme.history).map(v => {
    const h = object(v);
    return facts([['历史年份', h.year], ['招生单元', h.unit], ['位次参考', h.referenceRank], ['本人可比位次', h.studentRank]]) + link(String(h.source || ''),'核对当年资料');
  });
  const qualification = ({eligible:'可核对报名',unknown:'待核实',ineligible:'明确不符'} as Record<string,string>)[String(scheme.qualification)];
  return summary + '<details><summary>回看当时的分项与来源</summary>' + facts([
    ['院校与专业',[scheme.school,scheme.major].filter(Boolean).join(' · ') || null],['就业适配总分',scores.total ?? '资料不足'],['资格状态',qualification],['历史分层',band.label],
    ['可比年份',cells(band.years).join('、') || '无法核对'],['命中年份',typeof band.hits === 'number' ? cells(band.hitYears).join('、') || (band.hits === 0 ? '无' : '待核实') : '无法核对']
  ]) + grouped.join('') + historical.join('') + cells(scheme.gaps).map(v => note(String(v))).join('') + sources.map(v=>link(v,'核对当时的资料来源')).join(' ') + '</details>';
}
