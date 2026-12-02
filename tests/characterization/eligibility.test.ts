import { describe, expect, it } from 'vitest';
import { loadLegacy } from './legacy-harness';

function checker(preferences: Record<string, unknown>, roles: Record<string, unknown>[] = []) {
  const window = new EventTarget() as EventTarget & Record<string, any>;
  window.GaojiuChoices = {getItem: () => JSON.stringify(preferences)};
  loadLegacy('eligibility.js', {window});
  window.Eligibility.init({roles});
  return window.Eligibility;
}

describe('legacy eligibility: selected-condition filtering, not a qualification guarantee', () => {
  it.each([
    ['长沙，随项目地点而定', '长沙', ['湖南']],
    ['长沙/全国项目分配', '长沙', ['湖南']],
    ['湖南/全国项目分配', '湖南', ['湖南']],
  ])('keeps uncertain location %s unknown before city/province text matching', (location, city, workProvinces) => {
    const role = {location, workProvinces};
    const api = checker({city, includeUnknown: false}, [role]);
    expect(api.explain(role).items).toEqual([expect.objectContaining({field: 'city', status: 'unknown'})]);
    expect(api.matches(role)).toBe(false);
  });

  it.each(['长沙，总部地址', '长沙面试地点', '宣讲地点：长沙'])('does not accept non-work address %s', location => {
    const role = {location, workProvinces: ['湖南']};
    expect(checker({city: '长沙'}, [role]).explain(role).status).toBe('unknown');
  });

  it('keeps a confirmed city and explicitly matching education/major usable', () => {
    const role = {location: '湖南·长沙', workProvinces: ['湖南'], education: '本科及以上', major: '计算机科学与技术、软件工程'};
    const api = checker({city: '长沙', education: '本科', major: '计算机科学与技术'}, [role]);
    expect(api.explain(role).status).toBe('match');
    expect(api.matches(role)).toBe(true);
  });

  it.each([
    [{education: '本科'}, {education: ''}, 'education'],
    [{education: '本科'}, {education: '详见原文'}, 'education'],
    [{major: '计算机科学与技术'}, {major: ''}, 'major'],
    [{major: '计算机科学与技术'}, {major: '计算机相关专业'}, 'major'],
  ])('does not accept an unknown published requirement', (preferences, role, field) => {
    const api = checker({...preferences, includeUnknown: false});
    expect(api.explain(role).items).toEqual([expect.objectContaining({field, status: 'unknown'})]);
    expect(api.matches(role)).toBe(false);
  });

  it('keeps an explicit hard mismatch even if the city matches', () => {
    const role = {education: '仅限硕士', location: '长沙', workProvinces: ['湖南']};
    const api = checker({education: '本科', city: '长沙'}, [role]);
    expect(api.explain(role).status).toBe('mismatch');
    expect(api.matches(role)).toBe(false);
  });

  it('does not invent a graduation cohort from a recruitment season', () => {
    const role = {title: '2027年春季招聘', requirements: '软件开发'};
    expect(checker({year: '2027'}).explain(role).status).toBe('unknown');
  });

  it('allows browsing without selected filters without labelling it a qualification match', () => {
    const api = checker({});
    expect(api.explain({}).status).toBe('none');
    expect(api.explain({}).label).toBe('');
    expect(api.matches({})).toBe(true);
  });
});
