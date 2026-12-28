import {buildSync} from 'esbuild';
import {copyFileSync} from 'node:fs';
buildSync({entryPoints:['src/modules/admissions/domain/exam-years.ts'],bundle:true,minify:true,charset:'utf8',format:'iife',globalName:'GaojiuExamYears',target:'es2020',outfile:'exam-years.js'});
copyFileSync('exam-years.js','dist/exam-years.js');
buildSync({entryPoints:['src/modules/admissions/web/recommendations.ts'],bundle:true,minify:true,charset:'utf8',format:'iife',globalName:'GaojiuSimulation',target:'es2020',outfile:'simulation.js'});
copyFileSync('simulation.js','dist/simulation.js');
buildSync({entryPoints:['src/modules/admissions/web/voluntary.ts'],bundle:true,minify:true,charset:'utf8',format:'iife',globalName:'GaojiuVoluntary',target:'es2020',outfile:'voluntary.js'});
copyFileSync('src/modules/admissions/web/voluntary.css','voluntary.css');
for(const file of ['voluntary.js','voluntary.css'])copyFileSync(file,'dist/'+file);
