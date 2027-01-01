import {describe,expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {encodeTable,decodeTable,siteTablePage} from '../../scripts/release/site-tables';

describe('Sites admissions transport',()=>{
  const source={records:[
    {id:'a',planCount:0,majorName:'人工智能教育',limit:false,note:'',text:null},
    {id:'b',planCount:2,majorName:'人工智能教育',limit:true,note:'附注',text:'1'},
    {majorName:'高职',quotaScope:'全国不分省',id:'c',nested:{key:[0,'01']}}
  ]};
  const wire={schema:'record-table-1',
    keys:[['id','planCount','majorName','limit','note','text'],['majorName','quotaScope','id','nested']],
    rows:[[0,'a',0,'人工智能教育',false,'',null],[0,'b',2,'人工智能教育',true,'附注','1'],[1,'高职','全国不分省','c',{key:[0,'01']}]]};
  it('writes the explicit column and row contract without changing the source',()=>{
    const input=structuredClone(source);
    expect(encodeTable(input)).toStrictEqual(wire);
    expect(input).toStrictEqual(source);
  });
  it('preserves omitted, null, zero and false as distinct values, with ordered rows and fields',()=>{
    expect(decodeTable(wire)).toStrictEqual(source);
    expect(JSON.stringify(decodeTable(JSON.parse(JSON.stringify(wire))))).toBe(JSON.stringify(source));
    expect(decodeTable({schema:wire.schema,keys:[],rows:[]})).toStrictEqual({records:[]});
  });
  it('keeps the original manifest and uncompressed shard compatible',()=>{
    const m={version:'x',provinces:[],sources:[]};
    expect(decodeTable(m)).toBe(m);
    expect(decodeTable(source)).toBe(source);
  });
  it('rejects unrecognized shapes or extra top-level data before publication',()=>{
    for(const input of [{records:[null]},{records:[],extra:'x'},null,{records:'x'},{},[]])
      expect(()=>encodeTable(input)).toThrow();
  });
  it('fails closed for a damaged table or duplicate column instead of returning altered plans',()=>{
    for(const patch of [{schema:'record-table-2'},{keys:null},{rows:undefined},{rows:[[0,'incomplete']]},
      {keys:[['a','a']],rows:[[0,1,2]]},{rows:[[-1]]},{rows:[['0']]},{rows:[[9,'x']]},
      {keys:[[3]],rows:[[0,'a']]},{keys:[['__proto__']],rows:[[0,{}]]}])
      expect(()=>decodeTable({...wire,...patch})).toThrow();
  });
});

describe('同版网页与压缩表读取入口',()=>{
 for(const [page,file] of [['index','admissions-facts.js'],['journey','journey-v4.js']] as const){
   it(page+' 在真实 HTML 只修改对应读取脚本的缓存标记',()=>{
     const source=readFileSync('dist/'+page+'.html','utf8');
     const output=siteTablePage(source,page);
     const version=page==='index'?'439-'+createHash('sha256').update(readFileSync('dist/'+file)).digest('hex').slice(0,12):'20261227-special';
     expect(output).toContain(file+'?v='+version+'-table2"');
     expect(output.replace('-table2"','"')).toBe(source);
     if(page==='index'){
       const {version}=JSON.parse(readFileSync('dist/admissions-db/manifest.json','utf8'));
       expect(output).toContain('major-query.js?v='+version+'"');
     }
   });
   it(page+' 保留新版标记且拒绝缺省、歧义和重复转换',()=>{
     const script='<script src="./'+file+'?v=r2.1-new"></script>';
     expect(siteTablePage(script,page)).toBe(script.replace('r2.1-new','r2.1-new-table2'));
     for(const bad of ['',script+script,script.replace('?v=r2.1-new',''),script.replace('new','new-table1'),script.replace('new','new-table2')])
       expect(()=>siteTablePage(bad,page)).toThrow();
   });
 }
});
