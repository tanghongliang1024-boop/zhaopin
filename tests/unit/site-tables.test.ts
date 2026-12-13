import {describe,expect,it} from 'vitest';
import {encodeTable,decodeTable} from '../../scripts/release/site-tables';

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
