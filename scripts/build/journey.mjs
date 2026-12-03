import {build} from 'esbuild';
import {copyFile,mkdir} from 'node:fs/promises';
await build({entryPoints:['src/bootstrap/journey-v4.ts'],outfile:'dist/journey-v4.js',bundle:true,format:'iife',target:'es2022',minify:true,legalComments:'none'});
await copyFile('src/modules/journey-ui-v4/web/journey-v4.css','dist/journey-v4.css');
await mkdir('hosting/journey-api/dist/server',{recursive:true});
await build({entryPoints:['hosting/journey-api/worker.ts'],outfile:'hosting/journey-api/dist/server/index.js',bundle:true,format:'esm',platform:'browser',target:'es2022',minify:true,legalComments:'none'});
