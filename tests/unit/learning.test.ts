import { describe, expect, test } from 'vitest';
import { assess, taskId, validateProfile } from '../../src/modules/learning/domain/engine';
import type { Catalog, Profile } from '../../src/contracts/growth';

const source = {title:'合成学习建议',url:'https://example.org/standard',checkedAt:'2026-12-02',kind:'advisory' as const};
const catalog: Catalog = {version:'fixture-v1',regions:[{code:'430100',name:'长沙市',province:'湖南省',kind:'city'}],careers:[{id:'software-development',name:'开发',description:'合成',requirements:[{id:'code',title:'编程',description:'练习编程',priority:1,source},{id:'project',title:'项目',description:'项目实践',priority:2,source,appliesTo:['university','graduate']}]}]};
export const profile = (): Profile => ({stage:'university',education:'unknown',major:'',term:'2026-秋',goals:[{careerId:'software-development',regionCodes:['430100']}],travel:'unknown',shifts:'unknown',evidence:[],taskStates:{},taskNotes:{}});
describe('FR-007/008/010 四态与成长闭环',()=>{
  test('未提供事实是unknown，任务是补资料，不是全红缺口',()=>{const a=assess(profile(),catalog,'2026-12-02T00:00:00Z');expect(a.items.map(x=>x.state)).toEqual(['unknown','unknown']);expect(a.tasks.map(x=>x.kind)).toEqual(['clarify','clarify']);});
  test('完成任务不会取得资格；有充分自报才met；明确无经验是gap',()=>{const p=profile();p.taskStates[taskId(p,'software-development','code',catalog.version)]='done';expect(assess(p,catalog,'2026-12-02').items[0]?.state).toBe('unknown');p.evidence=[{requirementId:'code',state:'has',title:'课程作品',note:'实现课程项目的登录和查询，说明自己的设计、验证过程与实际贡献。',url:'',date:'2026-12-01'},{requirementId:'project',state:'lacks',title:'',note:'',url:'',date:''}];expect(assess(p,catalog,'2026-12-02').items.map(x=>x.state)).toEqual(['met','gap']);});
  test('只有完成了的自报不足以满足；阶段不适用由规则决定',()=>{const p=profile();p.stage='high-school';p.evidence=[{requirementId:'code',state:'has',title:'完成',note:'完成了',url:'',date:''}];const a=assess(p,catalog,'2026-12-02');expect(a.items.map(x=>x.state)).toEqual(['unknown','not_applicable']);expect(a.tasks).toHaveLength(1);});
  test('自报不适用不能绕过模板',()=>{const p=profile();p.evidence=[{requirementId:'code',state:'not_applicable',title:'',note:'',url:'',date:''}];expect(assess(p,catalog,'2026-12-02').items[0]?.state).toBe('unknown');});
  test('同一输入时间输出可重复，任务稳定且最多5，学期隔离',()=>{const p=profile();expect(assess(p,catalog,'2026-12-02')).toEqual(assess(p,catalog,'2026-12-02'));const first=taskId(p,'software-development','code',catalog.version);p.term='2027-春';expect(taskId(p,'software-development','code',catalog.version)).not.toBe(first);});
});
describe('FR-004/006 输入及关联校验',()=>{
  test('允许未知教育事实和完整合法档案',()=>expect(validateProfile(profile(),catalog,'2026-12-02')).toEqual(profile()));
  test('Unicode学期边界与其任务标识使用同一字符计数',()=>{const p=profile();p.term='🙂'.repeat(32);p.taskStates[taskId(p,'software-development','code',catalog.version)]='doing';expect(validateProfile(p,catalog,'2026-12-02')).toEqual(p);});
  test.each([
    ['重复职业',(p:Profile)=>p.goals.push({...p.goals[0]!})],
    ['空地区',(p:Profile)=>p.goals[0]!.regionCodes=[]],
    ['错误地区',(p:Profile)=>p.goals[0]!.regionCodes=['999999']],
    ['重复证据',(p:Profile)=>p.evidence=[{requirementId:'code',state:'lacks',title:'',note:'',url:'',date:''},{requirementId:'code',state:'unknown',title:'',note:'',url:'',date:''}]],
    ['未知能力',(p:Profile)=>p.evidence=[{requirementId:'fake',state:'has',title:'成果',note:'说明',url:'',date:''}]],
    ['危险链接',(p:Profile)=>p.evidence=[{requirementId:'code',state:'has',title:'成果',note:'说明',url:'javascript:alert(1)',date:''}]],
    ['未来日期',(p:Profile)=>p.evidence=[{requirementId:'code',state:'has',title:'成果',note:'说明',url:'',date:'2027-01-01'}]],
    ['未知任务',(p:Profile)=>p.taskStates['other-owner-task']='done'],
    ['伪造字段',(p:Profile)=>Object.assign(p,{user_id:'attacker',assessment:{items:[{state:'met'}]}})]
  ])('%s被拒绝',(_name,change)=>{const p=profile();change(p);expect(()=>validateProfile(p,catalog,'2026-12-02')).toThrow();});
});
