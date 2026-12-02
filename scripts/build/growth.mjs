import {build} from 'esbuild';
import {copyFile} from 'node:fs/promises';
// Legacy dist remains source until its separate equivalence migration. Never empty it.
await build({entryPoints:['src/bootstrap/web.ts'],outfile:'dist/growth.js',bundle:true,format:'iife',target:['es2022'],minify:true,sourcemap:false,legalComments:'none'});
await copyFile('src/modules/learning/web/growth.css','dist/growth.css');
console.log('Growth bundle built; legacy assets preserved.');
