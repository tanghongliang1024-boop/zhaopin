import {readdir,readFile} from 'node:fs/promises';
import path from 'node:path';
async function files(dir){const out=[];for(const e of await readdir(dir,{withFileTypes:true})){const p=path.join(dir,e.name);if(e.isDirectory())out.push(...await files(p));else if(p.endsWith('.ts'))out.push(p);}return out;}
const violations=[];
for(const file of await files('src')) {
  const source=await readFile(file,'utf8');const normalized=file.replaceAll('\\','/');
  if(normalized.includes('/domain/')) {
    for(const pattern of [/\b(?:window|document|localStorage|sessionStorage|fetch|process)\b/,/\bDate\.now\(/,/\bMath\.random\(/,/\bnew Date\(\)/,/from\s+['"][^'"]*\/(?:adapters|web|bootstrap)\//])if(pattern.test(source))violations.push(file+': domain depends on external state '+pattern);
  }
  if(normalized.includes('/application/') && /from\s+['"][^'"]*\/(?:adapters|web)\//.test(source))violations.push(file+': application imports implementation');
  if(!normalized.startsWith('src/bootstrap/') && /window\.(?:GAOJIU|POSITIONS|Gaojiu|ENTRIES|JOBS)/.test(source))violations.push(file+': legacy bridge outside composition root');
}
if(violations.length)throw new Error(violations.join('\n'));
console.log('Architecture boundaries passed');
