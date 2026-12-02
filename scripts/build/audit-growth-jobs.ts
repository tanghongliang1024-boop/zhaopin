import {readFile,mkdir,writeFile} from 'node:fs/promises';
import vm from 'node:vm';
import {readPublicJobs} from '../../src/modules/careers/adapters/legacy-jobs';
import {jobQuality} from '../../src/modules/careers/domain/job-quality';
import {normalizeLocation} from '../../src/modules/careers/domain/jobs';
import {CATALOG} from '../../src/modules/careers/domain/catalog';
async function main(){
const at=process.argv[2];if(!at)throw new Error('Provide an explicit ISO evaluation timestamp');
const sandbox={window:{} as Record<string,unknown>};const context=vm.createContext(sandbox);
for(const file of ['jobs.js','positions.js','workbook.js'])vm.runInContext(await readFile('dist/'+file,'utf8'),context,{filename:file});
const jobs=readPublicJobs(sandbox.window);
const observations=jobs.map(job=>({id:job.id,careers:job.careerIds,quality:jobQuality(job,at),location:normalizeLocation(job.location,CATALOG.regions)}));
if(process.argv.includes('--samples'))console.log(JSON.stringify(jobs.filter(job=>['certain','choice'].includes(normalizeLocation(job.location,CATALOG.regions).state)).slice(0,5).map(job=>({id:job.id,title:job.title,location:job.location,source:job.sourceUrl,deadline:job.deadline}))));
const report={evaluatedAt:at,scope:'当前公开数据的静态质量盘点，包含历史岗位；不是实时招聘量或就业需求统计',total:jobs.length,
  careers:Object.fromEntries(CATALOG.careers.map(c=>[c.id,observations.filter(o=>o.careers.includes(c.id)).length])),
  freshness:Object.fromEntries(['current','stale','unknown'].map(state=>[state,observations.filter(o=>o.quality.freshness===state).length])),
  locations:Object.fromEntries(['certain','choice','uncertain','outside'].map(state=>[state,observations.filter(o=>o.location.state===state).length])),
  regions:CATALOG.regions.map(r=>({code:r.code,name:r.name,distinctCollectedJobs:observations.filter(o=>o.location.regionCodes.includes(r.code)).length})),
};
await mkdir('artifacts/data',{recursive:true});await writeFile('artifacts/data/v2-public-job-quality.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({total:report.total,careers:report.careers,freshness:report.freshness,locations:report.locations,regionsWithCollectedSamples:report.regions.filter(r=>r.distinctCollectedJobs>0).length}));
}
void main().catch(error=>{console.error(error);process.exitCode=1;});
