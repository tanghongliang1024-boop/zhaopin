import {build} from 'esbuild';
import {execFileSync} from 'node:child_process';
import {copyFile,cp,mkdir,readFile,readdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../../',import.meta.url));
const target=process.argv[2]&&path.resolve(process.argv[2]);
if(!target||target===path.parse(target).root||!path.isAbsolute(process.argv[2]))throw Error('Supply the absolute dedicated Sites source checkout path.');
const relative=path.relative(root,target);
if(!relative||!relative.startsWith('..')&&!path.isAbsolute(relative))throw Error('The service checkout must be separate from the release project.');
const manifest='hosting/journey-api/.openai/hosting.json';
const expected=JSON.parse(await readFile(path.join(root,manifest),'utf8'));
const entries=await readdir(target);
if(entries.some(name=>name!=='.git')){
  const previous=JSON.parse(await readFile(path.join(target,'.openai/hosting.json'),'utf8'));
  if(previous.project_id!==expected.project_id)throw Error('The destination belongs to a different Site.');
}
const entry='hosting/journey-api/worker.ts';
const opts={absWorkingDir:root,entryPoints:[entry],bundle:true,format:'esm',platform:'browser',target:'es2022',minify:true,legalComments:'none',write:false,metafile:true};
const result=await build(opts);
const inputs=Object.keys(result.metafile.inputs);
for(const name of inputs)if(path.isAbsolute(name)||name.startsWith('..')||name.includes('node_modules'))throw Error('Unexpected server build dependency: '+name);
const relevant=[...inputs,manifest,'hosting/journey-api/drizzle','package-lock.json'];
execFileSync('git',['diff','--quiet','HEAD','--',...relevant],{cwd:root});
const tested=await readFile(path.join(root,'hosting/journey-api/dist/server/index.js'));
if(!tested.equals(Buffer.from(result.outputFiles[0].contents)))throw Error('The release build changed; rebuild and recheck the service before packaging.');
for(const name of inputs){
  await mkdir(path.dirname(path.join(target,name)),{recursive:true});
  await copyFile(path.join(root,name),path.join(target,name));
}
await mkdir(path.join(target,'.openai'),{recursive:true});
await copyFile(path.join(root,manifest),path.join(target,'.openai/hosting.json'));
await cp(path.join(root,'hosting/journey-api/drizzle'),path.join(target,'drizzle'),{recursive:true});
await mkdir(path.join(target,'dist/server'),{recursive:true});
await writeFile(path.join(target,'dist/server/index.js'),tested);
const lock=JSON.parse(await readFile(path.join(root,'package-lock.json'),'utf8'));
const cfg={name:'gaojiu-journey-service',version:'1.0.0',private:true,type:'module',scripts:{build:'esbuild '+entry+' --bundle --format=esm --platform=browser --target=es2022 --minify --legal-comments=none --outfile=dist/server/index.js'},devDependencies:{esbuild:lock.packages['node_modules/esbuild'].version}};
const packages=Object.fromEntries(Object.entries(lock.packages).filter(([name])=>name==='node_modules/esbuild'||name.startsWith('node_modules/@esbuild/')));
packages['']={name:cfg.name,version:cfg.version,devDependencies:cfg.devDependencies};
await writeFile(path.join(target,'package.json'),JSON.stringify(cfg,null,2)+'\n');
await writeFile(path.join(target,'package-lock.json'),JSON.stringify({name:cfg.name,version:cfg.version,lockfileVersion:3,requires:true,packages},null,2)+'\n');
await writeFile(path.join(target,'.gitattributes'),'* text=auto eol=lf\n');
await writeFile(path.join(target,'.gitignore'),'node_modules/\n');
const rev=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
await writeFile(path.join(target,'.openai/release-source.json'),JSON.stringify({repository:'tanghongliang1024-boop/zhaopin',revision:rev},null,2)+'\n');
console.log('Dedicated service source materialized from '+rev+' with '+inputs.length+' build inputs.');
