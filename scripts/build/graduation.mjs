import {build} from 'esbuild';
await build({entryPoints:['src/bootstrap/v3-workbench.ts'],outfile:'dist/graduate.js',bundle:true,format:'iife',target:'es2022',minify:true,legalComments:'none'});
