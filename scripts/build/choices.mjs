import {build} from 'esbuild';
import {readFile,writeFile} from 'node:fs/promises';
const result=await build({
  entryPoints:['src/bootstrap/choices.js'],bundle:true,minify:true,format:'iife',charset:'utf8',target:'es2020',write:false,
  banner:{js:'// Generated from src/bootstrap/choices.js by scripts/build/choices.mjs.'}
});
for(const file of ['choices.js','dist/choices.js']){
  const source=result.outputFiles[0].text;
  if(process.argv.includes('--check')){
    if((await readFile(file,'utf8')).replaceAll('\r\n','\n')!==source)throw Error('Stale choices bundle: '+file);
  }else await writeFile(file,source);
}
