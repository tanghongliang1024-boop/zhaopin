import {build} from 'esbuild';
await build({
  entryPoints:['src/bootstrap/job-snapshot-client.ts'], outfile:'dist/job-snapshot-client.js',
  bundle:true, format:'iife', globalName:'GaojiuJobSnapshots', target:'es2022', minify:true, legalComments:'none'
});
