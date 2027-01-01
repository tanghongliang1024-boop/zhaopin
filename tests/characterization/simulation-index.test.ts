import {describe,expect,it} from 'vitest';
import {loadLegacy,deferred} from './legacy-harness';

const integrity='sha256-'+'A'.repeat(43)+'=';
const manifestIntegrity='sha256-'+'B'.repeat(43)+'=';
const files=[
  {file:'hn-rank-2026.json',type:'rank',year:2026,records:1},
  {file:'hn-plan-2026.json',type:'plan',year:2026,records:1},
  {file:'hn-admission-2026.json',type:'admission',year:2026,records:1}
];
const source={id:'aa',title:'测试来源',url:'https://example.org/test'};
const current={version:'trial-1',provinces:[{province:'湖南',files}],sources:[source]};
const full={...current,sources:[{...source,notes:'large source note'}]};
const indexPath='/simulation-index.json';
const fullPath='/admissions-db/manifest.json';
const response=(data:unknown)=>({ok:true,json:async()=>data});
type Fetch=(url:URL,options:RequestInit)=>Promise<unknown>;
const rankDigest='sha256-'+'C'.repeat(43)+'=';
const rankPins='hn-rank-2026.json:'+rankDigest;
function loader(fetcher:Fetch,metadata=integrity,rankIntegrity=rankPins,
  dataset:Record<string,string>={simulationIndex:metadata,simulationManifest:manifestIntegrity,rankIntegrity}) {
  const requests:{path:string;options:RequestInit}[]=[];
  const document={baseURI:'https://fixture.invalid/zhaopin/',currentScript:{dataset}};
  const window=loadLegacy('admissions-facts.js',{document,location:{hash:'#admissions/data'},fetch:async (url:URL,options:RequestInit)=>{
    expect(url.origin).toBe('https://fixture.invalid');
    expect(url.pathname.startsWith('/zhaopin/')).toBe(true);
    requests.push({path:url.pathname.slice(8),options});
    return fetcher(url,options);
  }});
  const api=window.GaojiuAdmissionsFacts;
  const rank=()=>api.rankFiles('湖南') as Promise<typeof files>;
  const plan=()=>api.recommendationData('湖南','2026') as Promise<{records:{id:string}[];sources:typeof current.sources;version:string}>;
  const detail=()=>{
    const rendered=deferred<string>();
    const host={isConnected:true,addEventListener:()=>{},set innerHTML(value:string){rendered.resolve(value)}};
    api.mountSummary({querySelector:()=>host});
    return rendered.promise;
  };
  return {requests,rank,plan,detail,paths:()=>requests.map(x=>x.path)};
}
const shard=(url:URL)=>response({records:[{id:url.pathname.split('/').at(-1)}]});

describe('模拟填报轻量目录与完整清单',()=>{
  it.each(['compact','full'])('通过 %s 读取位次逐文件校验，首次内容不符时只重试位次文件',async source=>{
    let reads=0;
    const f=loader(async(u,opts)=>{
      if(u.pathname.endsWith('/simulation-index.json'))return source==='compact'?response(current):{ok:false,status:503};
      if(u.pathname.endsWith('/manifest.json'))return response(full);
      if(u.pathname.endsWith('hn-rank-2026.json')){
        reads++;
        if(reads===1)throw new TypeError('rank integrity mismatch');
      }else expect(opts.integrity).toBeUndefined();
      return shard(u);
    });
    await expect(f.plan()).rejects.toThrow('rank integrity mismatch');
    expect((await f.plan()).records).toHaveLength(3);
    expect((await f.plan()).records).toHaveLength(3);
    expect(f.requests.filter(r=>r.path.endsWith('hn-rank-2026.json')).map(r=>r.options.integrity))
      .toEqual([rankDigest,rankDigest]);
    expect(f.paths().filter(p=>p.endsWith('hn-plan-2026.json'))).toHaveLength(1);
    expect(f.paths().filter(p=>p===indexPath)).toHaveLength(1);
    expect(f.paths().filter(p=>p===fullPath)).toHaveLength(source==='full'?1:0);
  });
  it.each(['','other.json:'+rankDigest,'hn-rank-2026.json:invalid',rankPins+' '+rankPins])(
    '当前发布入口中摘要不完整或重复时不读取未经核对的位次文件 %s',async pins=>{
      const f=loader(async u=>u.pathname.endsWith('/simulation-index.json')?response(current):shard(u),integrity,pins);
      await expect(f.plan()).rejects.toThrow('位次文件校验');
      expect(f.paths()).not.toContain('/admissions-db/hn-rank-2026.json');
    });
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
    expect(f.requests[1]!.options).toMatchObject({cache:'no-cache',integrity:manifestIntegrity});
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
  it.each(['rank','plan'] as const)('详情仍在等待时 %s 优先从轻量目录出结果，不受稍后详情 503 影响',async action=>{
    const pending=deferred<unknown>();
    const f=loader(async u=>u.pathname.endsWith('/manifest.json')?pending.promise:
      u.pathname.endsWith('/simulation-index.json')?response(current):shard(u));
    const late=f.detail();
    const task=f[action]();
    expect(f.paths()).toEqual([fullPath,indexPath]);
    await task;
    pending.resolve({ok:false,status:503});
    expect(await late).toContain('503');
    expect(await f.rank()).toEqual([files[0]]);
    expect((await f.plan()).sources).toEqual(current.sources);
    expect(f.paths().filter(p=>[indexPath,fullPath].includes(p))).toEqual([fullPath,indexPath]);
  });
  it('完整目录已经解析时直接复用，保留完整来源',async()=>{
    const f=loader(async u=>u.pathname.endsWith('/manifest.json')?response(full):shard(u));
    expect(await f.detail()).toContain('真实招生数据');
    expect(await f.rank()).toEqual([files[0]]);
    expect((await f.plan()).sources).toEqual(full.sources);
    expect(f.paths().filter(p=>[indexPath,fullPath].includes(p))).toEqual([fullPath]);
  });
  it('两个并发查询的轻量目录失效时共用已在途的完整请求',async()=>{
    const pending=deferred<unknown>(),started=deferred<void>();
    const f=loader(async u=>{
      if(u.pathname.endsWith('/manifest.json'))return pending.promise;
      if(u.pathname.endsWith('/simulation-index.json'))return {ok:true,json:()=>{started.resolve();return null}};
      return shard(u);
    });
    const detail=f.detail(),rank=f.rank(),plan=f.plan();
    expect(f.paths()).toEqual([fullPath,indexPath]);
    await started.promise;
    pending.resolve(response(full));
    expect(await detail).toContain('真实招生数据');
    expect(await rank).toEqual([files[0]]);
    expect((await plan).sources).toEqual(full.sources);
    expect(f.paths().filter(p=>[indexPath,fullPath].includes(p))).toEqual([fullPath,indexPath]);
  });
  const invalid=[
    {provinces:[{province:'湖南',files:[{...files[0],type:['rank']}]}]},
    {provinces:[{province:'湖南',files:[...files,files[0]]}]},
    {provinces:[{province:'湖南',files:[...files,{...files[0],file:'./hn-rank-2026.json'}]}]},
    {provinces:[{province:'湖南',counts:{rank:1},files:[]},{province:'湖北',files}]},
    {provinces:[{province:'湖南',counts:{rank:2,plan:1,admission:1},files}]},
    {provinces:[]},{provinces:[null]},{provinces:[{province:'湖南',files:[]}]},
    {provinces:[{province:'湖南',files:{}}]},{provinces:[{province:'湖南',files:[null]}]},
    {provinces:[{province:'湖南',files:[{file:'',type:'rank',year:2026}]}]},
    {provinces:[{province:'湖南',files:[{file:'x',year:2026}]}]},
    {provinces:[{province:'湖南',files:[{file:'x',type:'rank',year:'bad'}]}]},
    {provinces:[{province:'',files}]},{provinces:[...current.provinces,...current.provinces]},
    {sources:[null]},{sources:undefined},{sources:[]},{sources:[{...source,url:''}]},
    {version:undefined},{version:' '},{provinces:[{province:'湖南',files:[{...files[0],type:'unexpected'}]}]},
    {provinces:[{province:'湖南',files:[{...files[0],records:'1'}]}]},
    {provinces:[{province:'湖南',files:[{...files[0],year:'2026'}]}]},
    {provinces:[{province:'湖南',files:[{...files[0],year:0}]}]},
    {provinces:[{province:'湖南',files:[{...files[0],file:'../outside.json'}]}]}
  ];
  it.each(invalid)('主目录损坏时回退到可用的完整目录 %#',async invalid=>{
    const f=loader(async u=>response(u.pathname.endsWith('/manifest.json')?full:{...current,...invalid}));
    await expect(f.rank()).resolves.toEqual([files[0]]);
    expect(f.paths()).toEqual([indexPath,fullPath]);
  });
  it.each(invalid)('完整目录也损坏时报告错误，恢复后可重新查位次 %#',async invalid=>{
    let ready=false;
    const f=loader(async u=>{
      if(u.pathname.endsWith('/manifest.json'))return response({...full,...invalid});
      return ready?response(current):{ok:false,status:503};
    });
    await expect(f.rank()).rejects.toThrow('目录格式异常');
    ready=true;
    await expect(f.rank()).resolves.toEqual([files[0]]);
    expect(f.paths()).toEqual([indexPath,fullPath,indexPath]);
  });
  it('详情缓存先遇到损坏的完整清单不会污染之后的查位次，重试详情也会重新加载',async()=>{
    let ready=false;
    const f=loader(async u=>u.pathname.endsWith('/manifest.json')?response(ready?full:{...full,provinces:[null]}):response(current));
    expect(await f.detail()).toContain('目录格式异常');
    ready=true;
    expect(await f.rank()).toEqual([files[0]]);
    expect(await f.detail()).toContain('真实招生数据');
    expect(f.paths()).toEqual([fullPath,indexPath,fullPath]);
  });
  it('完整清单合法记录某省暂无资料，保留其他生源地的位次表',async()=>{
    const f=loader(async u=>u.pathname.endsWith('/manifest.json')?
      response({...full,provinces:[{province:'湖南',files:[],counts:{rank:0}},{province:'湖北',files}]}):{ok:false,status:503});
    expect(await f.rank()).toEqual([]);
    expect(await f.rank()).toEqual([]);
    expect(f.paths()).toEqual([indexPath,fullPath]);
  });
  it('没有位次表的省份保留空结果，不能用其他省或年度补齐',async()=>{
    const f=loader(async()=>response({...current,provinces:[{province:'湖南',files:files.slice(1)},{province:'湖北',files}]}));
    expect(await f.rank()).toEqual([]);
    expect(await f.rank()).toEqual([]);
    expect(f.paths()).toEqual([indexPath]);
  });
  it('仅真正无摘要的旧入口可读取未绑定的旧版分片',async()=>{
    const f=loader(async u=>u.pathname.endsWith('/manifest.json')?response(full):shard(u),integrity,rankPins,{});
    expect((await f.plan()).records).toHaveLength(3);
    expect(f.paths()).not.toContain(indexPath);
    expect(f.requests.find(r=>r.path.endsWith('hn-rank-2026.json'))?.options.integrity).toBeUndefined();
  });
  // Even an internally consistent previous year can be stale. The rank
  // digest for that year would match, so reject the directory before fetch.
  const noFullPin:Record<string,string>[]=[
    {simulationIndex:integrity,rankIntegrity:rankPins},
    {simulationIndex:integrity,simulationManifest:'',rankIntegrity:rankPins},
    {simulationIndex:integrity,simulationManifest:'broken',rankIntegrity:rankPins},
    {simulationIndex:integrity,simulationManifest:manifestIntegrity+' invalid',rankIntegrity:rankPins},
    {simulationIndex:integrity,simulationManifest:'sha256-'+'A'.repeat(42)+'=',rankIntegrity:rankPins}
  ];
  const older={...full,provinces:[{province:'湖南',files:[{...files[0],year:2025,file:'hn-rank-2025.json'}]}]};
  it.each(noFullPin)('完整目录摘要缺失或错误时禁止无校验回退，恢复后仅使用轻量目录 %#',async dataset=>{
    let healthy=false;
    const f=loader(async u=>u.pathname.endsWith('/manifest.json')?response(older):
      healthy?response(current):{ok:false,status:503},integrity,rankPins,dataset);
    await expect(f.rank()).rejects.toThrow('完整目录校验');
    expect(f.paths()).toEqual([indexPath]);
    healthy=true;
    await expect(f.rank()).resolves.toEqual([files[0]]);
    expect(f.paths()).toEqual([indexPath,indexPath]);
  });
  it.each(noFullPin)('先打开详情但无法验证完整目录时不污染正常的轻量目录 %#',async dataset=>{
    const f=loader(async u=>response(u.pathname.endsWith('/manifest.json')?older:current),integrity,rankPins,dataset);
    expect(await f.detail()).toContain('完整目录校验');
    expect(f.paths()).toEqual([]);
    expect(await f.rank()).toEqual([files[0]]);
    expect(await f.detail()).toContain('完整目录校验');
    expect(f.paths()).toEqual([indexPath]);
  });
  it.each([{simulationIndex:'broken'},{rankIntegrity:''},{rankIntegrity:rankPins},{simulationManifest:''}])(
    '只剩部分入口标记且两个目录均无有效摘要时拒绝读取 %j',async dataset=>{
      const f=loader(async()=>response(full),integrity,rankPins,dataset);
      await expect(f.rank()).rejects.toThrow('完整目录校验');
      await expect(f.plan()).rejects.toThrow('完整目录校验');
      expect(f.paths()).toEqual([]);
    });
  it.each(['','broken'])('缺轻量标记 %s 的新版入口仍需校验完整目录的结构',async tag=>{
    const f=loader(async()=>response({...full,provinces:[{province:'湖南',file:'legacy.json'}]}),tag);
    await expect(f.rank()).rejects.toThrow('目录格式异常');
    expect(f.paths()).toEqual([fullPath]);
    expect(f.requests[0]?.options.integrity).toEqual(manifestIntegrity);
  });
  it.each([{simulationManifest:manifestIntegrity},{simulationIndex:'broken',simulationManifest:manifestIntegrity},
    {rankIntegrity:'',simulationManifest:manifestIntegrity}])(
    '部分元数据且缺位次摘要时拒绝无校验读取 %j',async metadata=>{
      const f=loader(async u=>u.pathname.endsWith('/manifest.json')?response(full):shard(u),integrity,rankPins,metadata);
      await expect(f.plan()).rejects.toThrow('位次文件校验');
      expect(f.paths()).not.toContain('/admissions-db/hn-rank-2026.json');
    });
  it.each(['','sha256-abc','https://invalid.example/foreign'])('旧入口或无效内嵌摘要 %s 仍读取完整清单',async tag=>{
    const f=loader(async u=>u.pathname.endsWith('/manifest.json')?response(full):shard(u),tag);
    await expect(f.rank()).resolves.toEqual([files[0]]);
    expect(f.paths()).toEqual([fullPath]);
    expect((await f.plan()).records).toHaveLength(3);
    expect(f.requests.filter(r=>r.path.endsWith('hn-rank-2026.json')).map(r=>r.options.integrity)).toEqual([rankDigest]);
  });
});
