// Sites has a 256 MiB expanded archive limit. Build only under a new staging directory.
// Usage: node --import tsx scripts/release/build-sites.mjs [new-folder-name]
import {build} from 'esbuild';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';

function replaceOnce(text,original,updated){
  const parts=text.split(original);
  assert.equal(parts.length,2,'Unexpected reader or script reference: '+original);
  return parts.join(updated);
}
export async function siteReader(file){
  const journey=file==='journey-v4.js';
  assert.ok(journey||file==='admissions-facts.js');
  const entry=journey?'src/bootstrap/journey-v4.ts':'dist/admissions-facts.js';
  const target=path.resolve(journey?'src/modules/journey-match-v4/adapters/admission-library.ts':entry);
  let replacements=0;
  const result=await build({
    entryPoints:[entry],write:false,bundle:true,format:'iife',target:'es2022',minify:true,legalComments:'none',
    plugins:[{name:'sites-table-transport',setup(ctx){
      ctx.onLoad({filter:/(admission-library\.ts|admissions-facts\.js)$/},async args=>{
        if(args.path!==target)return;
        const source=await readFile(target,'utf8');
        const relative=path.relative(path.dirname(target),path.resolve('scripts/release/site-tables.ts')).split(path.sep).join('/');
        const contents=replaceOnce(source,'return response.json();','return decodeTable(await response.json());');
        replacements++;
        return {loader:journey?'ts':'js',contents:'import {decodeTable} from '+JSON.stringify(relative)+';\n'+contents};
      });
    }}],
  });
  assert.equal(replacements,1);
  return Buffer.from(result.outputFiles[0].contents);
}
function blobHash(bytes){
  return createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
}
async function publishFiles(folder){
  assert.match(folder,/^[a-zA-Z0-9_-]+$/);
  const {encodeSiteShard,decodeTable,siteTablePage}=await import('./site-tables.ts');
  const git=(...args)=>execFileSync('git',args,{encoding:'utf8'});
  const files=git('ls-tree','-rz','HEAD','--','dist').split('\0').filter(Boolean);
  assert.ok(files.length>0);
  const base=path.resolve('.test-artifacts',folder);
  await mkdir('.test-artifacts',{recursive:true});
  await mkdir(base); // refuse to overwrite an existing output
  const manifest=JSON.parse(await readFile('dist/admissions-db/manifest.json','utf8'));
  const shards=new Map(manifest.provinces.flatMap(p=>p.files.map(f=>['dist/admissions-db/'+f.file,f])));
  let rows=0,size=0;
  for(const item of files){
    const [meta,name]=item.split('\t');
    const id=meta.split(' ')[2];
    assert.ok(name.startsWith('dist/')&&!name.includes('..'));
    let bytes=await readFile(name);
    if(blobHash(bytes)!==id)bytes=Buffer.from(bytes.toString('utf8').replaceAll('\r\n','\n'));
    assert.equal(blobHash(bytes),id,name+' differs from HEAD');
    if(shards.has(name)){
      const {type,records}=shards.get(name);
      shards.delete(name);
      const source=JSON.parse(bytes);
      assert.equal(source.records.length,records,name);
      const packed=encodeSiteShard(bytes.toString('utf8'),type);
      if(type==='rank')assert.ok(bytes.equals(Buffer.from(packed)),name+' changed pinned rank bytes');
      assert.equal(JSON.stringify(decodeTable(JSON.parse(packed))),JSON.stringify(source),name);
      bytes=Buffer.from(packed);
      rows+=source.records.length;
    }else if(['dist/admissions-facts.js','dist/journey-v4.js'].includes(name)){
      bytes=await siteReader(path.basename(name));
    }else if(name==='dist/index.html'||name==='dist/journey.html'){
      bytes=Buffer.from(siteTablePage(bytes.toString('utf8'),name==='dist/index.html'?'index':'journey'));
    }
    size+=bytes.length;
    const dest=path.join(base,name);
    await mkdir(path.dirname(dest),{recursive:true});
    await writeFile(dest,bytes,{flag:'wx'});
  }
  assert.equal(shards.size,0);
  assert.equal(rows,manifest.totals.records);
  assert.ok(size<255*1024*1024,'Allow space for hosting configuration and archive headers');
  console.log({revision:git('rev-parse','HEAD').trim(),files:files.length,rows,size});
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  await publishFiles(process.argv[2]??'site');
}
