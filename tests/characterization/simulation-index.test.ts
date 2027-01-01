import {describe,expect,it} from 'vitest';
import {loadLegacy,deferred} from './legacy-harness';

const integrity='sha256-'+'A'.repeat(43)+'=';
const files=[
  {file:'hn-rank-2026.json',type:'rank',year:2026,records:1},
  {file:'hn-plan-2026.json',type:'plan',year:2026,records:1},
  {file:'hn-admission-2026.json',type:'admission',year:2026,records:1}
];
const source={id:'aa',title:'测试来源',url:'https://example.org/test'};
const current={version:'trial-1',provinces:[{province:'湖南',files}],sources:[source]};
const full={...current,sources:[{...source,notes:'large source note'}]};
const indexPath='/admissions-db/simulation-index.json';
const fullPath='/admissions-db/manifest.json';
const response=(data:unknown)=>({ok:true,json:async()=>data});
type Fetch=(url:URL,options:RequestInit)=>Promise<unknown>;
function loader(fetcher:Fetch,metadata=integrity) {
  const requests:{path:string;options:RequestInit}[]=[];
  const document={baseURI:'https://fixture.invalid/zhaopin/',currentScript:{dataset:{simulationIndex:metadata}}};
  const window=loadLegacy('admissions-facts.js',{document,fetch:async (url:URL,options:RequestInit)=>{
    expect(url.origin).toBe('https://fixture.invalid');
    expect(url.pathname.startsWith('/zhaopin/')).toBe(true);
    requests.push({path:url.pathname.slice(8),options});
    return fetcher(url,options);
  }});
  const api=window.GaojiuAdmissionsFacts;
  const rank=()=>api.rankFiles('湖南') as Promise<typeof files>;
  const plan=()=>api.recommendationData('湖南','2026') as Promise<{records:{id:string}[];sources:typeof current.sources;version:string}>;
  return {requests,rank,plan,paths:()=>requests.map(x=>x.path)};
}
const shard=(url:URL)=>response({records:[{id:url.pathname.split('/').at(-1)}]});

describe('模拟填报轻量目录与完整清单',()=>{
  it('同时估分、筛校和专业查询共用一个已固定摘要的目录，页面初始化不发请求',async()=>{
    const wait=deferred<unknown>();
    const f=loader(async u=>u.pathname.endsWith('/manifest.json')?response(full):
      u.pathname.endsWith('/simulation-index.json')?wait.promise:shard(u));
    expect(f.paths()).toEqual([]);
    const a=f.rank(),b=f.plan(),c=f.plan();
    expect(f.paths()).toEqual([indexPath]);
    expect(f.requests[0]!.options).toMatchObject({cache:'no-cache',integrity});
    wait.resolve(response(current));
    const [rank,first,second]=await Promise.all([a,b,c]);
    expect(rank).toEqual([files[0]]);
    expect(first).toEqual({version:'trial-1',sources:[source],records:[
      {id:'hn-plan-2026.json'},{id:'hn-admission-2026.json'},{id:'hn-rank-2026.json'}
    ]});
    expect(second).toEqual(first);
    expect(f.paths()).toEqual([indexPath,'/admissions-db/hn-plan-2026.json','/admissions-db/hn-admission-2026.json','/admissions-db/hn-rank-2026.json']);
  });
  it.each(['404','invalid','network','missing-version','missing-sources'] as const)('精简目录 %s 时合并回退，只读取一次原始清单',async mode=>{
    const f=loader(async u=>{
      if(u.pathname.endsWith('/manifest.json'))return response(full);
      if(!u.pathname.endsWith('/simulation-index.json'))return shard(u);
      if(mode==='404')return {ok:false,status:404};
      if(mode==='network')throw new TypeError('integrity mismatch');
      if(mode==='missing-version')return response({...current,version:undefined});
      if(mode==='missing-sources')return response({...current,sources:undefined});
      return response({provinces:null});
    });
    const [a,b]=await Promise.all([f.rank(),f.plan()]);
    expect(a).toEqual([files[0]]);
    expect(b.sources).toEqual(full.sources);
    expect(f.paths().slice(0,2)).toEqual([indexPath,fullPath]);
    await f.rank();
    expect(f.paths()).toHaveLength(5);
  });
  it('两种目录都失败后清除失败缓存，下一次恢复精简目录',async()=>{
    let retry=false;
    const f=loader(async u=>{
      if(u.pathname.endsWith('/simulation-index.json')&&retry)return response(current);
      throw new Error('offline');
    });
    await expect(f.rank()).rejects.toThrow('offline');
    retry=true;
    await expect(f.rank()).resolves.toEqual([files[0]]);
    expect(f.paths()).toEqual([indexPath,fullPath,indexPath]);
  });
  it('精简目录可用、单个录取分片失败时只重试失败的原始分片',async()=>{
    let retry=false;
    const f=loader(async u=>{
      if(u.pathname.endsWith('/manifest.json'))return response(full);
      if(u.pathname.endsWith('/simulation-index.json'))return response(current);
      if(!retry&&u.pathname.endsWith('hn-admission-2026.json'))return {ok:false,status:503};
      return shard(u);
    });
    await expect(f.plan()).rejects.toThrow('503');retry=true;
    expect((await f.plan()).records).toHaveLength(3);
    expect(f.paths()).toEqual([indexPath,'/admissions-db/hn-plan-2026.json','/admissions-db/hn-admission-2026.json','/admissions-db/hn-rank-2026.json','/admissions-db/hn-admission-2026.json']);
  });
  it.each(['','sha256-abc','https://invalid.example/foreign'])('旧入口或无效内嵌摘要 %s 仍读取完整清单',async tag=>{
    const f=loader(async()=>response(full),tag);
    await expect(f.rank()).resolves.toEqual([files[0]]);
    expect(f.paths()).toEqual([fullPath]);
  });
});
