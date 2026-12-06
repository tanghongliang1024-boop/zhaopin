import {build} from 'esbuild';
import {readFile} from 'node:fs/promises';
const paths=JSON.parse(await readFile(new URL('../../src/modules/career-atlas-v4/data/paths.json',import.meta.url),'utf8'));
await build({
  define:{BOARD_CAREER_OPTIONS:JSON.stringify(paths.map(({id,name})=>({id,name})))},
  entryPoints:['src/bootstrap/job-snapshot-client.ts'], outfile:'dist/job-snapshot-client.js',
  bundle:true, format:'iife', globalName:'GaojiuJobSnapshots', target:'es2022', minify:true, legalComments:'none'
});
