import { describe, expect, it } from 'vitest';
import type { Profile, PublicJob } from '../../src/contracts/growth.ts';
import { compareJobs, normalizeLocation } from '../../src/modules/careers/domain/jobs.ts';
import { regions } from '../../src/modules/regions/domain/catalog.ts';
import { loadLegacy } from '../characterization/legacy-harness.ts';

const now = new Date('2026-12-02T12:00:00+08:00');
const profile = (): Profile => ({ stage:'university',education:'unknown',major:'',term:'2026-秋',goals:[{careerId:'software-development',regionCodes:['430100']}],travel:'unknown',shifts:'unknown',evidence:[],taskStates:{},taskNotes:{} });
const job = (changes: Partial<PublicJob> = {}): PublicJob => ({id:'fixture-1',title:'软件开发工程师',company:'公开测试单位',location:'长沙市',education:'本科及以上',major:'计算机科学与技术、软件工程',requirements:'',deadline:'2026-12-02',sourceUrl:'https://example.org/public-job/1',publishedAt:'2026-11-01',careerIds:['software-development'],...changes});
const deadlineInfo = loadLegacy('deadlines.js').Deadlines.info;

describe('FR-012/013 location classification', () => {
  it.each(['长沙市（报名地点）','长沙（考点）','武汉市（考试地点）','长沙市（工作地待确认）','长沙市某某科技有限公司','武汉市某某集团','工作地点：宜春市某某股份公司','长沙、武汉市某某公司','南昌市某某分公司'])(
    'does not certify an employer name as a workplace: %s', raw => {
      expect(normalizeLocation(raw,regions)).toEqual({state:'uncertain',regionCodes:[]});
    });

  it('can still identify Suizhou without treating a project allocation as a city', () => {
    expect(normalizeLocation('湖北省随州市',regions)).toEqual({state:'certain',regionCodes:['421300']});
    expect(normalizeLocation('随州市，随项目分配',regions).state).toBe('uncertain');
  });
  it.each([
    ['湖南省浏阳市','certain',['430100']],
    ['长沙市区','certain',['430100']],
    ['湖南省古丈县','certain',['433100']],
    ['湖北省仙桃市','certain',['429004']],
    ['湖北省神农架林区','certain',['429021']],
    ['武汉、长沙','choice',['420100','430100']],
    ['长沙，随项目地点而定','uncertain',[]],
    ['湖南省内统筹分配','uncertain',[]],
    ['总部地址：长沙，工作地点待定','uncertain',[]],
    ['面试地点：武汉市','uncertain',[]],
    ['某开发区','uncertain',[]],
    ['','uncertain',[]],
    ['抚州市','certain',['361000']],
    ['郴州市','certain',['431000']],
    ['荆州区','certain',['421000']],
    ['宜春市','certain',['360900']],
    ['宜昌市','certain',['420500']],
  ])('%s retains location semantics', (raw, state, codes) => {
    const actual = normalizeLocation(raw, regions);
    expect(actual.state).toBe(state);
    expect([...actual.regionCodes].sort()).toEqual([...(codes as string[])].sort());
  });

  it('does not turn an unknown or partially unresolved location into certainty', () => {
    expect(normalizeLocation('长沙、某项目现场', regions).state).toBe('uncertain');
    expect(normalizeLocation('武汉、未核验城市', regions).state).toBe('uncertain');
    expect(normalizeLocation('湖北省长沙市', regions).state).toBe('uncertain');
  });
  it('recognizes a small verified outside-city set without adding selectable regions', () => {
    for(const raw of ['北京','上海市','广州市-花都区','广东省深圳市']) {
      expect(normalizeLocation(raw,regions)).toEqual({state:'outside',regionCodes:[]});
    }
    expect(normalizeLocation('武汉-蔡甸区、广州-花都区',regions)).toEqual({state:'choice',regionCodes:['420100']});
    expect(normalizeLocation('武汉、北京',regions)).toEqual({state:'choice',regionCodes:['420100']});
    expect(normalizeLocation('武汉、广州，随项目分配',regions).state).toBe('uncertain');
    expect(normalizeLocation('湖北省广州市',regions).state).toBe('uncertain');
    expect(regions).toHaveLength(42);
  });
});

describe('FR-012 explicit job comparison', () => {
  it('keeps independent mandatory clauses even when degrees have alternatives',()=>{
    const result=compareJobs({...profile(),travel:'no',shifts:'yes'},[job({requirements:'本科或硕士，须出差，无需倒班'})],regions,now,deadlineInfo);
    expect(result[0]!.checks.slice(2,4).map(c=>c.state)).toEqual(['gap','not_applicable']);
  });
  it('retains distinct batches of a stable position and collapses only repeated occurrences',()=>{
    const inputs=['2027','2028','2027'].map(batch=>job({batch}));
    expect(compareJobs(profile(),inputs,regions,now).map(c=>c.job.batch)).toEqual(['2027','2028']);
  });
  it.each(['需接受出差，或倒班','需接受出差；或者轮班','需接受出差、倒班，二者选一','需接受出差和夜班，至少选一','需接受出差、倒班；两者任选其一','需接受出差或倒班，二者任选其一','要求接受轮班或者出差','出差、夜班至少满足一项','接受出差或无需倒班'])(
    'retains alternative arrangements without deciding the two separately: %s', requirements=>{
      const student: Profile={...profile(),travel:'no',shifts:'yes'};
      const [result]=compareJobs(student,[job({requirements})],regions,now,deadlineInfo);
      expect(result!.job.requirements).toBe(requirements);
      const conditions=result!.checks.filter(c=>['出差','倒班'].includes(c.label));
      expect(conditions.map(c=>c.state)).toEqual(['unknown','unknown']);
      expect(conditions.every(c=>c.explanation.includes(requirements))).toBe(true);
    });
  it('preserves separate obligations outside the alternative clause',()=>{
    const student: Profile={...profile(),travel:'no',shifts:'yes'};
    const [result]=compareJobs(student,[job({requirements:'本科或硕士。须出差；无需倒班。'})],regions,now,deadlineInfo);
    expect(result!.checks.find(c=>c.label==='出差')?.state).toBe('gap');
    expect(result!.checks.find(c=>c.label==='倒班')?.state).toBe('not_applicable');
  });
  it('never turns missing education or major into met', () => {
    const [result] = compareJobs(profile(),[job()],regions,now,deadlineInfo);
    expect(result?.checks.find(c=>c.label==='学历')?.state).toBe('unknown');
    expect(result?.checks.find(c=>c.label==='专业')?.state).toBe('unknown');
    expect(result?.regionState).toBe('certain');
  });
  it('evaluates clear minima, exact majors and mandatory working constraints conservatively', () => {
    const p=profile();p.education='bachelor';p.major='软件工程';p.travel='no';p.shifts='no';
    const [result]=compareJobs(p,[job({requirements:'须接受长期出差及夜班倒班。'})],regions,now,deadlineInfo);
    expect(result?.checks.find(c=>c.label==='学历')?.state).toBe('met');
    expect(result?.checks.find(c=>c.label==='专业')?.state).toBe('met');
    expect(result?.checks.find(c=>c.label==='出差')?.state).toBe('gap');
    expect(result?.checks.find(c=>c.label==='倒班')?.state).toBe('gap');
    const ambiguous=compareJobs(p,[job({education:'硕士优先，优秀本科可考虑',major:'计算机类及相关专业'})],regions,now,deadlineInfo)[0]!;
    expect(ambiguous.checks.find(c=>c.label==='学历')?.state).toBe('unknown');
    expect(ambiguous.checks.find(c=>c.label==='专业')?.state).toBe('unknown');
  });
  it('does not mistake negative or optional working constraints for mandatory travel', () => {
    const p=profile();p.travel='no';p.shifts='no';
    const result=compareJobs(p,[job({requirements:'无需出差；不需要倒班。'})],regions,now,deadlineInfo)[0]!;
    expect(result.checks.find(c=>c.label==='出差')?.state).not.toBe('gap');
    expect(result.checks.find(c=>c.label==='倒班')?.state).not.toBe('gap');
  });
  it('does not turn negated acceptance into a mandatory work arrangement', () => {
    const p=profile();p.travel='no';p.shifts='no';
    const result=compareJobs(p,[job({requirements:'不需要接受倒班；无需进行长期出差。'})],regions,now,deadlineInfo)[0]!;
    expect(result.checks.find(c=>c.label==='出差')?.state).toBe('not_applicable');
    expect(result.checks.find(c=>c.label==='倒班')?.state).toBe('not_applicable');
  });
  it('does not invent an upper degree limit from a bare bachelor label', () => {
    const p=profile();p.education='master';
    const result=compareJobs(p,[job({education:'本科'})],regions,now,deadlineInfo)[0]!;
    expect(result.checks.find(c=>c.label==='学历')?.state).toBe('unknown');
  });
  it('preserves 与 inside legitimate exact major names', () => {
    for (const major of ['数学与应用数学', '计算机科学与技术']) {
      const p=profile();p.major=major;
      const result=compareJobs(p,[job({major})],regions,now,deadlineInfo)[0]!;
      expect(result.checks.find(c=>c.label==='专业')?.state).toBe('met');
    }
  });
  it('keeps unknown, open, closed and upcoming separate using the existing deadline port', () => {
    const fixtures=[job(),job({id:'old',deadline:'2026-12-01'}),job({id:'later',deadline:'2026-12-10',timing:{opens:'2026-12-03'}}),job({id:'yearless',deadline:'12月10日'}),job({id:'pending',deadline:'2026-12-10',timing:{sourceStatus:'pending'}})];
    const results=compareJobs(profile(),fixtures,regions,now,deadlineInfo);
    expect(Object.fromEntries(results.map(r=>[r.job.id,r.status]))).toEqual({'fixture-1':'open',old:'closed',later:'upcoming',yearless:'unknown',pending:'unknown'});
    expect(compareJobs(profile(),[job()],regions,now)[0]?.status).toBe('unknown');
  });
  it('uses injected Beijing deadline boundaries, including 24:00, without guessing the year', () => {
    const candidate=job({timing:{deadlineAt:'2026-12-02 24:00'}});
    expect(compareJobs(profile(),[candidate],regions,new Date('2026-12-02T23:59:59+08:00'),deadlineInfo)[0]?.status).toBe('open');
    expect(compareJobs(profile(),[candidate],regions,new Date('2026-12-03T00:00:00+08:00'),deadlineInfo)[0]?.status).toBe('closed');
  });
  it('does not mix target cities across different careers and counts a shared posting once', () => {
    const p=profile();p.goals.push({careerId:'software-testing',regionCodes:['420100']});
    const a=job({location:'武汉'}),b=job({id:'qa',title:'软件测试',careerIds:['software-testing'],location:'武汉'});
    const result=compareJobs(p,[a,b,b],regions,now,deadlineInfo);
    expect(result).toHaveLength(2);
    expect(result.find(r=>r.job.id===a.id)?.regionState).toBe('outside');
    expect(result.find(r=>r.job.id===b.id)?.regionState).toBe('certain');
    expect(compareJobs(p,[job({careerIds:['electrical-automation']})],regions,now,deadlineInfo)).toEqual([]);
  });
  it('keeps high-school job qualification comparison separate from career aptitude', () => {
    const p=profile();p.stage='high-school';
    const result=compareJobs(p,[job()],regions,now,deadlineInfo)[0]!;
    expect(result.checks.find(c=>c.label==='学历')?.state).toBe('not_applicable');
    expect(result.checks.find(c=>c.label==='学历')?.explanation).toContain('当前招聘');
  });
});
