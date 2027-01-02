import {createHash} from 'node:crypto';
import {readFileSync, readdirSync} from 'node:fs';
import {resolve, join} from 'node:path';
import {runInNewContext} from 'node:vm';
import {createPlanScreen, type PlanRow} from './admissions-screening';
import {officialChecks} from './admissions-references';
import {inspectSzuSources} from './szu-sources';
import {makeAdmissionOptions, type AdmissionRecord, type AdmissionSource} from '../../../src/modules/journey-match-v4/domain/admissions';

interface Shard {file:string; type:string; year:number; records:number}
interface Manifest {
  version:string;
  sources:AdmissionSource[];
  provinces:{province:string; files:Shard[]}[];
  totals:Record<string,number>;
}
const year=2026;
const expectedProvinces='北京 天津 河北 山西 内蒙古 辽宁 吉林 黑龙江 上海 江苏 浙江 安徽 福建 江西 山东 河南 湖北 湖南 广东 广西 海南 重庆 四川 贵州 云南 西藏 陕西 甘肃 青海 宁夏 新疆'.split(' ');
// Source reconciliation and exclusions: docs/testing/全国分省原件补录复验.md and 全国招生扩充及查重复验.md
// Sorted filename + NUL + raw SHA256 of its LF-normalized UTF-8 contents, including manifest.
// Reconcile source corrections and update the inventory together with their new version.
// 旧版见 docs/testing/Android-4.1.15.md，本次增量见 docs/testing/六生源地2024-2025招生补录.md。
// 4.1.30 adds Hubei 2024–26 and Jiangxi 2024–25 ranks, see score-metrics-430.md.
// Official public grade tables, see docs/testing/official-scores-20270102.md.
const snapshot={version:'20270102-hnjxhb-scores1101',sha256:'71089a3f1a7b45e7a3d92b56ebf23d4a5cd12785877394a7819807555e9d6089'};

export function inspectShard(province:string, file:Shard, rows:AdmissionRecord[], sources:Set<string>, ids:Set<string>):string[]{
  const issues:string[]=[];
  if(rows.length!==file.records) issues.push(`${file.file} 条数 ${rows.length}，清单 ${file.records}`);
  for(const row of rows){
    if(!row?.id){issues.push(`${file.file} 缺少记录 ID`);continue;}
    if(ids.has(row.id)) issues.push(`${row.id} 重复`);
    ids.add(row.id);
    if(row.type!==file.type||row.year!==file.year||row.province!==province)
      issues.push(`${file.file} 记录 ${row.id} 归属 ${row.province}/${row.year}/${row.type}`);
    if(!sources.has(row.sourceId)) issues.push(`${row.id} 来源未登记 ${row.sourceId}`);
  }
  return issues;
}

interface ProvinceCoverage {
  province:string; plans:number; exactSchools:number; bandReady:number; withHistory:number; catalogMapped:number;
  years:Record<number,{plan:number; admission:number; rank:number}>;
}

export function verifySnapshot(version:string,hash:string) {
  if (version!==snapshot.version) return '未核验的招生版本 '+version+'，请先核对新来源和分片清单';
  return hash!==snapshot.sha256?'冻结版本的分片或清单内容已改变':'';
}

export function auditAdmissions(){
  const dist=resolve('dist'), db=join(dist,'admissions-db');
  const issues:string[]=[], gaps:string[]=[];
  const metrics={year,version:'',records:0,plans:0,bandReady:0,catalogMapped:0,withHistory:0,
    rowsByType:{} as Record<string,number>,provinces:[] as ProvinceCoverage[]};
  let screening:ReturnType<ReturnType<typeof createPlanScreen>['finish']>|undefined;
  try {
    const manifest:Manifest=JSON.parse(readFileSync(join(db,'manifest.json'),'utf8'));
    metrics.version=manifest.version;
    const entries=manifest.provinces;
    const provinces=new Set(entries.map(e=>e.province));
    if(provinces.size!==entries.length||expectedProvinces.some(p=>!provinces.has(p))||provinces.size!==expectedProvinces.length)
      issues.push('省份名单与31个生源地不一致');
    const sourceIds=new Set(manifest.sources.map(s=>s.id));
    const szuRows:AdmissionRecord[]=[];
    if(sourceIds.size!==manifest.sources.length||manifest.sources.some(s=>!s.id||!/^https?:\/\//.test(s.url))) issues.push('来源注册缺失、重复或地址无效');
    const context={window:{} as {GaojiuAdmissionsData?:{schools:{name:string;code:string;ownership?:string}[]}}};
    runInNewContext(readFileSync(join(dist,'admissions-data.js'),'utf8'),context,{timeout:5000});
    const directory=context.window.GaojiuAdmissionsData!.schools;
    const schools=new Set(directory.map(s=>s.name));
    const screen=createPlanScreen(directory,expectedProvinces,[2024,2025,2026],officialChecks);
    const ids=new Set<string>(), files=new Set<string>(), digests=new Map<string,Buffer>();
    const sha=(input:string)=>createHash('sha256').update(input.replace(/\r\n/g,'\n')).digest();
    digests.set('manifest.json',sha(readFileSync(join(db,'manifest.json'),'utf8')));
    for(const entry of entries){
      const forScreen:PlanRow[]=[];
      const result:ProvinceCoverage={province:entry.province,plans:0,exactSchools:0,bandReady:0,withHistory:0,catalogMapped:0,years:{}};
      const exact=new Set<string>(),groups=new Map<string,AdmissionRecord[]>();
      for(const file of entry.files){
        if(!/^province-\d{2}-(plan|admission|rank|cutoff|rule)-\d{4}-\d+\.json$/.test(file.file)||files.has(file.file)){
          issues.push(`无效或重复分片 ${file.file}`);continue;
        }
        files.add(file.file);
        const raw=readFileSync(join(db,file.file),'utf8');
        digests.set(file.file,sha(raw));
        const {records}=JSON.parse(raw) as {records:AdmissionRecord[]};
        if(!Array.isArray(records)){issues.push(`${file.file} 缺少记录数组`);continue;}
        issues.push(...inspectShard(entry.province,file,records,sourceIds,ids));
        // Include previous plans and current results even when the ranking model excludes them.
        if(entry.province==='广东'||entry.province==='湖南')
          for(const row of records)if(row.schoolName==='深圳大学')szuRows.push(row);
        metrics.records+=records.length;
        metrics.rowsByType[file.type]=(metrics.rowsByType[file.type]??0)+records.length;
        const counts=result.years[file.year]??={plan:0,admission:0,rank:0};
        if(file.type==='rank'||file.type==='admission'||file.type==='plan')counts[file.type]+=records.length;
        if(file.type==='plan'||file.type==='admission')for(const row of records)forScreen.push(row);
        // Match the production adapter's five prior years and target-year plans.
        const useShard=file.type==='plan'?file.year===year:
          (file.type==='admission'||file.type==='rank')&&file.year<year&&file.year>=year-5;
        if(!useShard)continue;
        for(const row of records){
          if(row.type==='plan'){
            result.plans++;
            if(row.schoolName&&schools.has(row.schoolName))exact.add(row.schoolName);
            if(!row.category||!row.schoolName)issues.push(`${row.id} 缺少科类或学校`);
          }
          if(!row.category)continue;
          const group=groups.get(row.category)??[];group.push(row);groups.set(row.category,group);
        }
      }
      screen.province(entry.province,forScreen);
      for(const [subjectGroup,rows] of groups){
        // Supply all applicable prior ranks so missing user inputs cannot manufacture a data gap.
        const options=makeAdmissionOptions({province:entry.province,year,subjectGroup,majorQuery:'',studentRank:10000,
          rankByYear:{2021:10000,2022:10000,2023:10000,2024:10000,2025:10000}},rows,manifest.sources);
        for(const option of options){
          if(option.history.length)result.withHistory++;
          if(option.band.hits!==null){
            result.bandReady++;
            if(new Set(option.band.years).size!==3||option.band.years.some(y=>y>=year))
              issues.push(`${option.id} 缺三个历史年度却已分层`);
          }
          if(option.catalogMajorCode)result.catalogMapped++;
        }
      }
      result.exactSchools=exact.size;metrics.provinces.push(result);
      metrics.plans+=result.plans;metrics.bandReady+=result.bandReady;metrics.withHistory+=result.withHistory;metrics.catalogMapped+=result.catalogMapped;
    }
    screening=screen.finish();
    issues.push(...inspectSzuSources(szuRows,manifest.sources));
    for(const key of ['plan','admission','rank','cutoff','rule']){
      if((metrics.rowsByType[key]??0)!==manifest.totals[key])issues.push(`${key} 总数与清单不符`);
    }
    if(metrics.records!==manifest.totals.records||sourceIds.size!==manifest.totals.sources||entries.length!==manifest.totals.provinces)
      issues.push('总条数、来源数或省份数与清单不符');
    if(readdirSync(db).some(f=>f.endsWith('.json')&&!digests.has(f)))issues.push('存在未登记的发布分片');
    const h=createHash('sha256');
    for(const f of [...digests.keys()].sort())h.update(f+'\0').update(digests.get(f)!);
    const deviation=verifySnapshot(manifest.version,h.digest('hex'));
    if(deviation)issues.push(deviation);
    if(!metrics.plans)issues.push(`${year} 没有可核验的计划行`);
    if(metrics.bandReady<metrics.plans)gaps.push(`${year}年三年可比分层 ${metrics.bandReady}/${metrics.plans} 条计划，至少关联过一年历史资料的有 ${metrics.withHistory} 条`);
    if(metrics.catalogMapped<metrics.plans)gaps.push(`${year}年已关联国家目录专业代码 ${metrics.catalogMapped}/${metrics.plans} 条计划`);
  } catch(error){issues.push(`发布数据无法审计：${error instanceof Error?error.message:String(error)}`);}
  return {issues,gaps,metrics,screening};
}
