// Run with node --import tsx. Regenerate on any admissions snapshot change.
import {build} from 'esbuild';
import {readFileSync,writeFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {majorPlanIndex} from '../../src/modules/admissions/domain/major-query.ts';
const context={window:{}};
runInNewContext(readFileSync('dist/admissions-data.js','utf8'),context,{timeout:5000});
const db=file=>JSON.parse(readFileSync('dist/admissions-db/'+file,'utf8'));
const manifest=db('manifest.json');
const reviewed=JSON.parse(readFileSync('src/modules/admissions/reviewed-member-rows.json','utf8'));
const sources=new Map(manifest.sources.map(s=>[s.id,s]));
const named=JSON.parse(readFileSync('src/modules/admissions/named-members.json','utf8'));
const namedSources=JSON.parse(readFileSync('scripts/build/named-member-sources.json','utf8'));
for(const [id,[url,sha,asset]] of Object.entries(namedSources)){
  const s=sources.get(id);
  if(!s||s.url!==url||(s.sha256??'')!==sha||(s.assetUrl??'')!==asset)
    throw Error('Recheck member reference '+id);
}
for(const [id,expected] of Object.entries(reviewed)){
  const source=sources.get(id);
  if(!source||source.sha256!==expected.sha256||source.province!==expected.province||!source.years.includes(expected.year))
    throw Error('Recheck school table '+id);
}
function* rows(){
  for(const p of manifest.provinces)for(const part of p.files)if(part.type==='plan'){
    if(!/^province-\d{2}-plan-\d{4}-\d+\.json$/.test(part.file))throw Error('Invalid plan shard');
    for(const row of db(part.file).records){
      yield row;
    }
  }
}
const {byCode,byMember,unresolved}=majorPlanIndex(context.window.GaojiuAdmissionsData.majors,rows(),context.window.GaojiuAdmissionsData.schools);
const accepted=Object.values(reviewed).flatMap(t=>Object.values(t.rows));
const count=Object.values(byMember).flat().reduce((sum,r)=>sum+r[2],0);
const namedCount=Object.values(named).reduce((sum,[,codes])=>sum+codes.split(' ').length,0);
if(!accepted.length||!namedCount||count!==namedCount+accepted.reduce((n,t)=>n+t[6].split(';').length,0))
  throw Error('Recheck member rows against source and catalogue');
writeFileSync('dist/major-coverage.json',JSON.stringify({version:manifest.version,byCode,byMember,unresolved})+'\n');
await build({entryPoints:['src/bootstrap/major-query.ts'],outfile:'dist/major-query.js',bundle:true,format:'iife',target:['es2022'],minify:true,charset:'utf8',legalComments:'none'});
console.log('Major plan index',manifest.version,Object.keys(byCode).length);
