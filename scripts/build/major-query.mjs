// Run with node --import tsx. Regenerate on any admissions snapshot change.
import {build} from 'esbuild';
import {readFileSync,writeFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {majorPlanIndex} from '../../src/modules/admissions/domain/major-query.ts';
const context={window:{}};
runInNewContext(readFileSync('dist/admissions-data.js','utf8'),context,{timeout:5000});
const db=file=>JSON.parse(readFileSync('dist/admissions-db/'+file,'utf8'));
const manifest=db('manifest.json');
function* rows(){
  for(const p of manifest.provinces)for(const part of p.files)if(part.type==='plan'){
    if(!/^province-\d{2}-plan-\d{4}-\d+\.json$/.test(part.file))throw Error('Invalid plan shard');
    yield* db(part.file).records;
  }
}
const {byCode,unresolved}=majorPlanIndex(context.window.GaojiuAdmissionsData.majors,rows(),context.window.GaojiuAdmissionsData.schools);
writeFileSync('dist/major-coverage.json',JSON.stringify({version:manifest.version,byCode,unresolved})+'\n');
await build({entryPoints:['src/bootstrap/major-query.ts'],outfile:'dist/major-query.js',bundle:true,format:'iife',target:['es2022'],minify:true,legalComments:'none'});
console.log('Major plan index',manifest.version,Object.keys(byCode).length);
