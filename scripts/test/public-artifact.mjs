import {readdir,readFile,stat} from 'node:fs/promises';
import path from 'node:path';
const privatePatterns=[/local-growth-tests-only-signing-secret/,/isolated-real-auth-tests-signing-secret/,/synthetic-local-auth-only/,/synthetic-local-test-only/,/系统测试合成专业/,/00000000-0000-4000-8000-00000000000[12]/,/sb_secret_[A-Za-z0-9_-]{20,}/,/SUPABASE_SERVICE_ROLE_KEY\s*[:=]\s*['"][^'"]+/];
const problems=[];
async function inspect(dir){for(const e of await readdir(dir,{withFileTypes:true})){const file=path.join(dir,e.name);if(e.isDirectory()){if(['tests','node_modules','.test-db','.git'].includes(e.name))problems.push(file);else await inspect(file);}else if(/\.(?:html|js|css|json)$/.test(e.name)){const data=await readFile(file,'utf8');for(const p of privatePatterns)if(p.test(data))problems.push(file+': '+p);}}}
await inspect('dist');
const html=await readFile('dist/index.html','utf8');
for(const match of html.matchAll(/(?:src|href)="\.\/([^"?#]+)(?:[?#][^"]*)?"/g)){if(/\.(?:js|css)$/.test(match[1]))try{await stat(path.join('dist',match[1]));}catch{problems.push('Missing local asset '+match[1]);}}
if(problems.length)throw new Error(problems.join('\n'));
console.log('Public artifact contains referenced assets and no known test/private secrets');
