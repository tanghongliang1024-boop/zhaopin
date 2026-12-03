import type {Fact} from '../graduation';
import {createGrowthV2Repository, type GrowthAccountBridgeV2} from '../learning';

interface PickerAccount extends GrowthAccountBridgeV2 {
  graduateRpc(name: string, args: Record<string,unknown>): Promise<unknown>;
}
const names: Record<string,string> = {
  'software-development':'软件开发', 'software-testing':'软件测试', 'electrical-automation':'电气自动化'
};
const object = (x:unknown): x is Record<string,unknown> => Boolean(x) && typeof x === 'object' && !Array.isArray(x);
function rows(value: unknown): Record<string,unknown>[] {
  return Array.isArray(value) ? value.filter(object) : [];
}
function requireOwner(account:GrowthAccountBridgeV2) {
  const owner = account.user()?.id;
  if (!owner) throw new Error('请登录后读取自己的成长档案。');
  return owner;
}

export async function listGrowthChoices(account:PickerAccount) {
  const owner = requireOwner(account);
  const result = await account.graduateRpc('list_job_growth_choices_v3', {});
  if (account.user()?.id !== owner) throw new Error('账号已切换，请重新选择档案。');
  if (!Array.isArray(result)) throw new Error('未能读取成长版本清单。');
  return result.map((row:unknown) => {
    if (!object(row) || typeof row.revision !== 'number' || !Number.isSafeInteger(row.revision) ||
        row.revision < 1 || typeof row.careerId !== 'string') throw new Error('成长版本记录不完整。');
    return {revision:row.revision, careerId:row.careerId, label:`版本 ${row.revision} · ${names[row.careerId] ?? row.careerId}`};
  });
}

export async function readGrowthChoice(account:GrowthAccountBridgeV2, revision:number, careerId:string) {
  const snapshot = await createGrowthV2Repository(account).getSnapshot(revision);
  if (snapshot.revision !== revision || !object(snapshot.snapshot)) throw new Error('所选版本已失效。');
  const state = snapshot.schemaVersion === 2 ? snapshot.snapshot.workspace : snapshot.snapshot;
  if (!object(state) || !object(state.profile) || !rows(state.profile.goals).some(goal => goal.careerId === careerId)) {
    throw new Error('该版本未包含所选职业目标。');
  }
  const profile = state.profile;
  const facts: Record<string,Fact> = {};
  if (typeof profile.education === 'string' && ['college','bachelor','master','doctor'].includes(profile.education)) {
    facts.education = {value:profile.education, source:'self'};
  }
  if (typeof profile.major === 'string' && profile.major.trim()) facts.major = {value:profile.major.trim(),source:'self'};
  if (profile.shifts === 'yes' || profile.shifts === 'no') facts.shift = {value:profile.shifts === 'yes',source:'self'};
  if (typeof profile.expectedGraduationDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(profile.expectedGraduationDate)) {
    facts.cohort = {value:Number(profile.expectedGraduationDate.slice(0,4)),source:'self',detail:'本人填写的预计毕业日期'};
  }
  const assessment = object(state.assessment) ? state.assessment : {};
  const targetRequirements = new Set(rows(assessment.items).filter(i => i.careerId === careerId).map(i => i.requirementId));
  const linked = snapshot.schemaVersion === 2
    ? rows(state.evidence).filter(item => rows(item.links).some(link => link.careerId === careerId))
    : rows(profile.evidence).filter(item => targetRequirements.has(item.requirementId));
  const evidence = linked.map(item => item.title).filter((title): title is string => typeof title === 'string' && title.length > 0);
  const tasks = rows(assessment.suggestions).flatMap(item =>
    item.careerId === careerId && typeof item.templateKey === 'string' && typeof item.requirementId === 'string' && typeof item.title === 'string'
      ? [{key:item.templateKey,requirementId:item.requirementId,label:item.title}] : []);
  return {facts,evidence,tasks};
}

export async function confirmGrowthTask(account:GrowthAccountBridgeV2, revision:number, careerId:string, key:string, commandId:string) {
  const owner = requireOwner(account);
  const repository = createGrowthV2Repository(account);
  const current = await repository.read();
  if (current.revision !== revision || !current.profile?.goals.some(goal => goal.careerId === careerId)) {
    throw new Error('职业目标或档案版本已变更，请重新核对。');
  }
  const plan = current.plans.find(p => p.id === current.activePlanId && p.status === 'active');
  if (!plan) throw new Error('请先在成长规划中创建或选择当前学期计划。');
  const release = current.catalog;
  const template = release?.taskTemplates.find(t => t.id === key && t.careerId === careerId);
  if (release?.status !== 'published' || !template || !current.assessment?.suggestions.some(s =>
    s.careerId === careerId && s.templateKey === key && s.requirementId === template.requirementId)) {
    throw new Error('当前版本没有对应的已发布建议。');
  }
  if (account.user()?.id !== owner) throw new Error('账号已切换，请重新核对。');
  await repository.mutate({command:{type:'task.confirm',planId:plan.id,templateKey:key},
    expectedRevision:revision,commandId,privacyConsent:true});
}
