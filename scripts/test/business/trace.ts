import {existsSync, readFileSync, statSync} from 'node:fs';

// Word §§2–6, V4 §8. Do not infer scope from paths, test counts or implemented features.
const groups = {B:5,H:6,U:7,G:5,O:5,P:4,K:5,M:4,A:8};
export function releaseBlockers(trace:readonly string[], jobs:{statusDifferences:readonly unknown[]; editorialKeywords:number}|null) {
  const blocked = [...trace];
  if (!jobs) blocked.push('招聘审计未执行');
  if (jobs?.statusDifferences.length) blocked.push('跨端报名状态冲突');
  if (jobs?.editorialKeywords) blocked.push('编辑提示进入公告原文');
  return blocked;
}
const required = Object.entries(groups).flatMap(([prefix,size]) =>
  Array.from({length:size},(_,index)=>prefix+String(index+1).padStart(2,'0')));

export function auditTrace(markdown:string) {
  const issues:string[] = [], gaps:string[] = [], blocking:string[] = [];
  const seen = new Set<string>();
  const rows = [];
  for (const line of markdown.split(/\r?\n/)) {
    if (!/^\| [A-Z]\d{2} \|/.test(line)) continue;
    const [_,id,requirement,status,path,finding,end] = line.split('|').map(x=>x.trim());
    if (!id || !requirement || !status || !path || !finding || end!=='' ||
        !['已核验','部分','待验证'].includes(status) || !required.includes(id)) {
      issues.push('无法识别验收记录 '+line);
      continue;
    }
    if (seen.has(id)) issues.push(id+' 重复');
    seen.add(id);
    const valid = /^(tests|scripts|src|docs|dist)\//.test(path) && !path.includes('..') &&
      existsSync(path) && statSync(path).isFile() && statSync(path).size>0;
    if (!valid) issues.push(id+' 缺少证据 '+path);
    const release = /^[MA]/.test(id);
    if (status!=='已核验') {
      gaps.push(id+' '+requirement+' '+status);
      if (release) blocking.push(id);
    } else if (release && (!valid || !path.startsWith('docs/testing/') ||
         !readFileSync(path,'utf8').includes(id+' 验收通过'))) {
      issues.push(id+' 升级为通过前须提供对应的实测验收记录');
    }
    rows.push({id,requirement,status,path,finding});
  }
  for (const id of required) if (!seen.has(id)) issues.push('缺少 '+id);
  return {issues,gaps,blocking,metrics:{count:seen.size,rows}};
}
