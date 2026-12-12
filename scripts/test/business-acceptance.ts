import {appendFileSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {auditCoverage} from './business/coverage';
import {auditAdmissions} from './business/admissions';
import {auditJobs} from './business/jobs';
import {auditStudy} from './business/study';
import {auditTrace,releaseBlockers} from './business/trace';

const flags = process.argv.slice(2);
if (flags.some(f=>f!=='--full' && !f.startsWith('--at='))) throw Error('Use --full or --at=<ISO timestamp>');
const at = flags.find(x=>x.startsWith('--at='))?.slice(5) ?? new Date().toISOString();
const trace = auditTrace(readFileSync('docs/testing/全链路业务验收审计.md','utf8'));
const coverage = auditCoverage(), admissions = auditAdmissions(), study = auditStudy(), jobs = auditJobs(at);
const modules = {trace,coverage,admissions,study,jobs};
const issues = Object.values(modules).flatMap(m=>m.issues);
const warnings = [admissions,study,jobs].flatMap(m=>m.gaps);
const blocking = releaseBlockers(trace.blocking,jobs.metrics);
const fullBlocked = issues.length>0 || blocking.length>0;
const output = {
  at, issues, warnings, fullBlocked, blocking,
  ...Object.fromEntries(Object.entries(modules).map(([name,report])=>[name,report.metrics]))
};
const dir = '.test-artifacts/business';
mkdirSync(dir,{recursive:true});
writeFileSync(dir+'/report.json',JSON.stringify(output,null,2)+'\n');
const c = coverage.metrics, a = admissions.metrics, j = jobs.metrics;
const lines = [
  '## 高就业务验收 '+at,
  '追踪 '+trace.metrics.count+' 项。数据或追踪错误 '+issues.length+' 项。V4 全量验收'+
    (fullBlocked?'受阻 '+blocking.join('、'):'证据齐备，仍须通过发布套件')+'。',
  '院校 '+c.schools+' 所，有省级称谓或建设项目 '+c.labelled+' 所，未确认 '+c.unconfirmed+' 所。',
  '招生计划 '+a.plans+' 条，三年可分层 '+a.bandReady+' 条。'+c.roles+' 个职业，'+c.regions+' 个优先地区，部分盘点 '+c.partial+'/'+c.cells+'。',
  ...(j?['招聘列表 '+j.boardListed+' 条，标准职业可筛 '+j.boardClassifiedListed+' 条。'+j.cohort+' 届可投 '+j.graduateEligible+' 条，覆盖 '+j.graduateEligibleCareers+' 个职业。']:[]),
  ...[...issues,...warnings].map(s=>'- '+s),
  '明细见 .test-artifacts/business/report.json。缺少样本不能推断现实中没有机会。'
];
console.log(lines.join('\n'));
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY,lines.join('\n\n')+'\n');
if (issues.length || (flags.includes('--full') && fullBlocked)) process.exitCode = 1;
