import {buildSync} from 'esbuild';
import {copyFileSync} from 'node:fs';
buildSync({entryPoints:['src/modules/admissions/web/recommendations.ts'],bundle:true,minify:true,charset:'utf8',format:'iife',globalName:'GaojiuSimulation',target:'es2020',outfile:'simulation.js'});
copyFileSync('simulation.js','dist/simulation.js');
