import { expect, it } from 'vitest';
import { assessRequirements, queryJobs } from '../../src/modules/graduation';

const filter = { careerId: 'ai-forward-deployed-engineer', cohort: 2027, at: '2026-12-03T12:00:00+08:00' };
const ztc = 'https://www.ztccloud.com.cn/careers/campus-forward-deployed-engineer.html';
const zeroOne = 'https://01ai.jobs.feishu.cn/index/position/7704250882510522634/detail';

it('finds the Changsha FDE campus opening through the employer deadline', () => {
  const local = { ...filter, kind: 'graduate' as const, regionCode: '430100', openOnly: true };
  const row = queryJobs({ ...local, at: '2026-12-31T23:59:59+08:00' }).items.find(r => r.job.sourceUrl === ztc);
  expect(row?.job.title).toContain('FDE');
  expect(row?.job.regionCodes.slice().sort()).toEqual(['110000','220100','310000','430100','440100','510100','610100']);
  expect(queryJobs({ ...local, at: '2027-01-01T00:00:00+08:00' }).items.some(r => r.job.sourceUrl === ztc)).toBe(false);
  expect(queryJobs({ ...local, cohort: 2026 }).items.some(r => r.job.sourceUrl === ztc)).toBe(false);
});

it('preserves the Beijing and Hangzhou AI engineering role and its unannounced deadline', () => {
  const find = (regionCode: string) => queryJobs({ ...filter, regionCode }).items.find(r => r.job.sourceUrl === zeroOne);
  const row = find('330100');
  expect(row?.job.regionCodes.slice().sort()).toEqual(['110000','330100']);
  expect(find('430100')).toBeUndefined();
  expect(row?.job.opensAt).toBeUndefined();
  expect(row?.job.closesAt).toBeUndefined();
  expect(row?.job.requirements.some(r => r.priority === 'hard' && /Agent|RAG/.test(r.quote))).toBe(true);
  expect(assessRequirements(row!.job.requirements, {
    education: { source: 'self', value: 'bachelor' }, cohort: { source: 'self', value: 2027 }
  }).summary).toBe('需要核实');
});

it('keeps the Wuhan AI delivery position in experienced hiring and preserves its ToB threshold', () => {
  const city = { ...filter, regionCode: '420100' };
  const source = 'https://careers.tencent.com/jobdesc.html?postId=2041772169679241216';
  const row = queryJobs({ ...city, kind: 'experienced' }).items.find(r => r.job.sourceUrl === source);
  expect(row?.job.regionCodes).toEqual(['420100']);
  expect(row?.job.cohorts).toEqual([]);
  expect(row?.eligible).toBe(false);
  expect(row?.job.requirements.some(r => r.priority === 'hard' && r.conditions.some(c =>
    c.key === 'experienceMonths:ToB技术交付或支撑' && c.operator === 'atLeast' && c.value === 36))).toBe(true);
  const assessed = assessRequirements(row!.job.requirements, {
    'employerWaiver:腾讯武汉FDE · ToB年限': {source:'self', value:true},
    'experienceMonths:LLM或Agent深度应用': {source:'self', value:6},
    education: {source:'self', value:'college'}
  });
  expect(assessed.items.find(i => i.requirement.id === 'tob-years')?.label).toBe('有材料支持');
  expect(assessed.items.find(i => i.requirement.id === 'llm-years')?.label).toBe('待核实');
  expect(assessed.items.find(i => i.requirement.id === 'education')?.label).toBe('明确缺口');
  expect(queryJobs({ ...city, openOnly: true }).items.some(r => r.job.sourceUrl === source)).toBe(false);
});

it('uses a verified online signal only for the day observed when no closing date was published', () => {
  const beijing = { ...filter, regionCode: '110000', openOnly: true };
  const includesCampusFde = (at: string) =>
    queryJobs({ ...beijing, at }).items.some(row => row.job.sourceUrl === zeroOne);
  expect(includesCampusFde('2026-12-03T23:59:59+08:00')).toBe(true);
  expect(includesCampusFde('2026-12-04T00:00:00+08:00')).toBe(false);
});
