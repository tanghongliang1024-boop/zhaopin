import { build } from 'esbuild';
import { copyFile } from 'node:fs/promises';
import path from 'node:path';
const output=path.resolve(process.argv[2]||'.');
// Only these two generated assets are replaced; existing legacy sources stay intact.
await build({entryPoints:['src/bootstrap/school-profile.ts'],outfile:path.join(output,'school-profile.js'),bundle:true,format:'iife',target:['es2022'],minify:true,legalComments:'none'});
await copyFile('src/modules/admissions/web/school-profile.css',path.join(output,'school-profile.css'));
console.log('Built school-profile.js and school-profile.css');
