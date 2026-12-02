import {mkdir,writeFile,appendFile} from 'node:fs/promises';
import path from 'node:path';
import {runScheduledRefresh} from '../modules/job-refresh/application/run.ts';
import {GitRefreshRunner} from '../modules/job-refresh/adapters/git-runner.ts';

export async function main():Promise<void>{
  const codeRoot=process.cwd(),artifactsRoot=path.resolve(process.env['JOB_REFRESH_ARTIFACTS']??'.job-refresh-artifacts');
  await mkdir(artifactsRoot,{recursive:true});
  let result:unknown,failed=false;
  try{
    const repository=process.env['GITHUB_REPOSITORY'];
    if(!repository)throw new Error('GITHUB_REPOSITORY is required');
    const runner=new GitRefreshRunner({codeRoot,dataRoot:path.join(process.env['RUNNER_TEMP']??path.dirname(codeRoot),'highjob-job-data'),artifactsRoot,repository});
    const outcome=await runScheduledRefresh(runner);result=outcome;failed=outcome.status==='failed';
  }catch(error){failed=true;result={status:'failed',finishedAt:new Date().toISOString(),error:error instanceof Error?error.message:String(error)};}
  const output=JSON.stringify(result,null,2)+'\n';
  await writeFile(path.join(artifactsRoot,'outcome.json'),output);
  if(process.env['GITHUB_STEP_SUMMARY'])await appendFile(process.env['GITHUB_STEP_SUMMARY'],'### 岗位定时更新执行结果\n\n```json\n'+output+'```\n');
  console.log(output);
  if(failed)process.exitCode=1;
}
