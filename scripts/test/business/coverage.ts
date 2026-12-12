import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import registry from '../../../src/modules/admissions/adapters/school-designations.json';
import {getSchoolProfile,type SchoolRegistry} from '../../../src/modules/admissions';
import {careers,cities,coverageCells,educationCoverage,majors,priorityRegions} from '../../../src/modules/career-atlas-v4';
import national from '../../../tests/fixtures/sources/school-designations/mapping-audit.json';

interface School {name:string; code:string; province:string}
const read = (path:string) => readFileSync(path,'utf8');
const digest = (rows:string[][]) => createHash('sha256').update(JSON.stringify(rows.sort())).digest('hex');

// Source register under human review, kept separate from the application registry.
function schoolsReport(input:SchoolRegistry, issues:string[]) {
  const context = {window:{} as {GaojiuAdmissionsData:{schools:School[]}}};
  runInNewContext(read('dist/admissions-data.js'),context);
  const {schools} = context.window.GaojiuAdmissionsData;
  const byName = new Map(schools.map(s=>[s.name,s]));
  const expected = new Map<string,Map<string,string>>();
  const sections = new Set<string>();
  let province = '';
  for (const line of read('docs/data/省级重点及整校建设院校核查.md').split(/\r?\n/)) {
    if (line.startsWith('### ')) { province = line.slice(4).trim(); sections.add(province); }
    const row = /^\| (.+?) \| (.+?) \| \[.+?\]\(<(https?:\/\/.+?)>\) \|$/.exec(line);
    if (!row) continue;
    for (const name of row[2]!.split('、')) {
      if (byName.get(name)?.province !== province) issues.push(province+' 名单无法定位 '+name);
      const labels = expected.get(name) ?? new Map<string,string>();
      if (labels.has(row[1]!)) issues.push(name+' 重复称谓 '+row[1]);
      labels.set(row[1]!,row[3]!);
      expected.set(name,labels);
    }
  }
  const rosters = (['project985','project211','doubleFirstClass'] as const).map(key=>({
    key, codes:new Map(national[key].mapping.map(row=>[row.schoolCode,row.catalogueName]))
  }));
  for (const list of rosters) for (const [code,name] of list.codes)
    if (byName.get(name)?.code !== code) issues.push(list.key+' 名单错配 '+name);
  let labelled = 0, claims = 0;
  for (const s of schools) {
    const p = getSchoolProfile(s,input);
    for (const {key,codes} of rosters) {
      const status = p.designations.find(d=>d.key===key)?.status;
      if (status !== (codes.has(s.code)?'yes':'no')) issues.push(s.name+' '+key+' 与原表不符');
    }
    const labels = expected.get(s.name);
    if (p.provincialStatus==='yes') labelled++;
    if ((labels?'yes':'unknown')!==p.provincialStatus || p.provincialLabels.length!==(labels?.size??0))
      issues.push(s.name+' 省级称谓数量或状态不符');
    for (const [label,url] of labels??[]) {
      claims++;
      if (!p.provincialLabels.includes(label) || !p.featureTags.some(t=>t.label===label))
        issues.push(s.name+' 缺少 '+label);
      if (!p.sources.some(source=>source.url===url)) issues.push(s.name+' 缺少依据 '+url);
    }
  }
  if (sections.size!==31 || expected.size<319 || claims<345 || labelled!==expected.size)
    issues.push('31 地核查台账丢失学校或称谓，请复核来源与批次');
  return {schools:schools.length,labelled,claims,unconfirmed:schools.length-labelled};
}

export function auditCoverage(input:SchoolRegistry=registry, roles=careers, cells=coverageCells) {
  const issues:string[] = [], gaps:string[] = [];
  const schoolMetrics = schoolsReport(input,issues);
  const prd = read('docs/PRD-志愿学业与毕业选岗全链路-V4.md');
  const expectedRoles = new Map<string,string>();
  const groups = new Map([['V3 沿用','v3'],['V4 原定新增','planned'],['V4 本轮增补','added']]);
  for (const row of prd.matchAll(/^\| (V[34] [^|]+?) \| [^|]+ \| [^|]+ \| (.+?) \|$/gm)) {
    for (const name of row[2]!.split('、')) expectedRoles.set(name,groups.get(row[1]!)??'');
  }
  for (const [name,batch] of expectedRoles) {
    if (!roles.some(c=>c.name===name && c.batch===batch)) issues.push('V4 附录 A 缺少或批次错误 '+name);
  }
  // The hash pins stable ID assignments from 3e0aa06. The PRD separately defines membership.
  if (expectedRoles.size!==80 || digest(roles.map(c=>[c.id,c.name]))!=='70ab40a21e83946f0a53e0102706e5022062b1b819645c51c602e9340a7ae409')
    issues.push('职业 ID 或名称变更，请对照历史快照检查迁移');
  const scope = read('docs/首版执行范围与湘鄂赣城市清单.md');
  const regions = [...scope.matchAll(/^\| (湖南|湖北|江西) \| \d+ \| (.+?) \|$|^- (湖南|湖北)：(.+?)。$/gm)]
    .flatMap(m=>(m[2]??m[4]!).split('、').map(name=>({name,province:m[1]??m[3]})));
  if (regions.length!==42 || priorityRegions.length!==42 || cities.length!==42)
    issues.push('地区清单或档案缺失');
  const pairs = new Set(cells.map(c=>c.careerId+'/'+c.regionCode));
  for (const {name,province} of regions) {
    const code = priorityRegions.find(r=>r.name===name && r.province===province)?.code;
    if (!code || !cities.some(c=>c.code===code && c.name===name && c.sourceUrl && c.asOf))
      issues.push('缺少地区或来源 '+name);
    for (const role of roles) if (!pairs.has(role.id+'/'+code))
      issues.push('缺少盘点单元 '+role.id+'/'+code);
  }
  if (pairs.size!==3360 || cells.length!==3360) issues.push('盘点单元重复或不全');
  const paths = (['bachelor','college','vocational-bachelor'] as const).map(level=>{
    const {total,direct,related,pending} = educationCoverage(level);
    const codes = new Set([...direct,...related,...pending]);
    if (codes.size!==total || direct.length+related.length+pending.length!==total ||
      majors.some(m=>m.level===level&&!codes.has(m.code))) issues.push(level+' 关联状态无法按专业对账');
    return {level,total,direct:direct.length,related:related.length,pending:pending.length,pendingCodes:pending};
  });
  return {issues,gaps,metrics:{...schoolMetrics,roles:roles.length,regions:regions.length,cells:cells.length,
    partial:cells.filter(c=>c.state==='partial').length,unreviewed:cells.filter(c=>c.state==='unreviewed').length,paths}};
}
