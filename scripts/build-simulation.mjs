import {buildSync} from 'esbuild';
import {execFileSync} from 'node:child_process';
import {copyFileSync,readFileSync} from 'node:fs';
import {measureYear} from '../src/modules/admissions/adapters/major-layout.ts';

// The dialog can be opened before either historical response has arrived.
// Measure the published notes at build time so even two adjacent controls
// stay in place. The client still waits for each verified year to show data.
function noteLayout(){
  const base='dist/admissions-db/';
  const {version,provinces}=JSON.parse(readFileSync(base+'manifest.json','utf8'));
  const notes={},sizes={};
  for(const {files} of provinces){
    const byYear=new Map();
    for(const {type,year,file,records} of files){
      if(type!=='plan'&&type!=='admission'&&type!=='rank')continue;
      if(!/^province-\d+-(plan|admission|rank)-\d+-\d+\.json$/.test(file))throw Error(file);
      const rows=JSON.parse(readFileSync(base+file,'utf8')).records;
      if(rows.length!==records)throw Error(file);
      if(!byYear.has(year))byYear.set(year,[]);
      for(const row of rows)byYear.get(year).push(row);
    }
    for(const [year,rows] of byYear){
      const plans=rows.filter(r=>r.type==='plan');
      const groups=rows.filter(r=>r.level==='group'&&r.type==='admission');
      for(let y=year-1;y>=Math.max(2024,year-2);y--)
        Object.assign(notes,measureYear(plans,byYear.get(y)??[],y,sizes,groups));
    }
  }
  console.log('Historical note layouts',version,Object.keys(notes).length);
  return {version,notes,sizes};
}
buildSync({entryPoints:['src/bootstrap/exam-info.ts'],bundle:true,minify:true,charset:'utf8',format:'iife',globalName:'GaojiuExamYears',target:'es2020',outfile:'exam-years.js'});
copyFileSync('exam-years.js','dist/exam-years.js');
buildSync({entryPoints:['src/modules/admissions/web/recommendations.ts'],
  define:{__MAJOR_LAYOUT__:JSON.stringify(noteLayout())},bundle:true,minify:true,charset:'utf8',format:'iife',globalName:'GaojiuSimulation',target:'es2020',outfile:'simulation.js'});
copyFileSync('simulation.js','dist/simulation.js');
buildSync({entryPoints:['src/modules/admissions/web/voluntary.ts'],bundle:true,minify:true,charset:'utf8',format:'iife',globalName:'GaojiuVoluntary',target:'es2020',outfile:'voluntary.js'});
copyFileSync('src/modules/admissions/web/voluntary.css','voluntary.css');
for(const file of ['voluntary.js','voluntary.css'])copyFileSync(file,'dist/'+file);
// Choice reconciliation also imports the admissions domain. Its minified
// names can change even when the updated exports are removed by tree shaking.
execFileSync(process.execPath,['scripts/build/choices.mjs'],{stdio:'inherit'});
