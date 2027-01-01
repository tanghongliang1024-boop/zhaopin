import {createHash} from 'node:crypto';
import {existsSync,readFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {describe,expect,it} from 'vitest';

const file='simulation-index.json';
const read=(path:string)=>readFileSync('dist/'+path);
const original=read('admissions-db/manifest.json');
const manifest: {
  version:string;
  provinces: {province:string; files:{file:string;type:string;year:number;records:number}[]}[];
  sources: {id:string; title:string; url:string}[];
}=JSON.parse(original.toString());

describe('模拟填报在两个发布目录中的轻量索引',()=>{
  it('逐省逐文件逐来源与原始清单一致，保留顺序和版本',()=>{
    const index=JSON.parse(read(file).toString());
    expect(manifest.provinces).toHaveLength(31);
    expect(manifest.sources.length).toBeGreaterThan(0);
    expect(new Set(manifest.sources.map(s=>s.id)).size).toBe(manifest.sources.length);
    expect(index.version).toBe(manifest.version);
    expect(index.provinces).toHaveLength(manifest.provinces.length);
    for(const [i,entry] of manifest.provinces.entries()){
      expect(index.provinces[i]).toEqual({province:entry.province,files:entry.files});
    }
    expect(index.sources).toHaveLength(manifest.sources.length);
    for(const [i,source] of manifest.sources.entries()){
      expect(index.sources[i]).toEqual({id:source.id,title:source.title,url:source.url});
    }
  });
  it('压缩后不超过原清单的四分之一，原始大小也至少减半',()=>{
    const bytes=read(file);
    expect(bytes.length).toBeLessThan(original.length/2);
    expect(gzipSync(bytes).length).toBeLessThanOrEqual(gzipSync(original).length/4);
  });
  it('两个部署入口固定索引字节摘要，脚本变化也刷新缓存',()=>{
    const page=read('index.html').toString();
    const sum=createHash('sha256').update(read(file)).digest('base64');
    const originalSum=createHash('sha256').update(original).digest('base64');
    const tag=createHash('sha256').update(read('admissions-facts.js')).digest('hex').slice(0,12);
    const ranks=manifest.provinces.flatMap(p=>p.files).filter(f=>f.type==='rank');
    expect(ranks.some(f=>f.file==='province-43-rank-2026-01.json')).toBe(true);
    const rankPins=ranks.map(({file})=>{
      const path='admissions-db/'+file;
      expect(readFileSync(path).equals(read(path)),path).toBe(true);
      return file+':sha256-'+createHash('sha256').update(read(path)).digest('base64');
    });
    expect(new Set(rankPins).size).toBe(ranks.length);
    const scripts=page.match(/<script [^>]*admissions-facts\.js[^>]*>/g);
    expect(scripts).toEqual(['<script src="./admissions-facts.js?v=439-'+tag+'" data-simulation-index="sha256-'+sum+'" data-simulation-manifest="sha256-'+originalSum+'" data-rank-integrity="'+rankPins.join(' ')+'">']);
    for(const path of ['index.html',file,'admissions-facts.js','admissions-db/manifest.json']){
      expect(readFileSync(path).equals(read(path)),path).toBe(true);
    }
    const files=JSON.parse(readFileSync('scripts/build/public-mirror-files.json','utf8'));
    expect(files).toContain(file);
    expect(files).not.toContain('admissions-db/'+file);
    for(const prefix of ['','dist/'])expect(existsSync(prefix+'admissions-db/'+file)).toBe(false);
  });
});
