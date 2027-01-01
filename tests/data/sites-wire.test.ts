import {describe,expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {encodeSiteShard, decodeTable} from '../../scripts/release/site-tables';

describe('Sites 位次校验与非位次传输',()=>{
  it('原样保留标准入口约束的每份位次文件，含末尾换行',()=>{
    const html=readFileSync('dist/index.html','utf8');
    const pins=html.match(/data-rank-integrity="([^"]+)"/)![1]!.split(' ');
    const manifest: {provinces:{files:{type:string,file:string}[]}[]}=
      JSON.parse(readFileSync('dist/admissions-db/manifest.json','utf8'));
    const parts=manifest.provinces.flatMap(p=>p.files).filter(f=>f.type==='rank');
    expect(parts.length).toBeGreaterThan(0);
    const calculated=parts.map(({file})=>{
      const input=readFileSync('dist/admissions-db/'+file);
      const output=Buffer.from(encodeSiteShard(input.toString('utf8'),'rank'));
      expect(output.equals(input),file).toBe(true);
      return file+':sha256-'+createHash('sha256').update(output).digest('base64');
    });
    expect(calculated.sort()).toEqual(pins.sort());
  });
  it('不重新序列化带空白与转义的位次原文',()=>{
    const source=' { "records" : [{"name":"\\u7269"}] }\r\n';
    expect(encodeSiteShard(source,'rank')).toBe(source);
  });
  it('按分片共享重复文本并转义标记字面量，保留混合类型和字段顺序',()=>{
    const source={records:[
      {name:'中外合作办学',label:'~0',value:0,extra:[1,'~0']},
      {name:'中外合作办学',label:'~',value:false,extra:{k:'~2'}},
      {label:'中外合作办学',value:null},
    ]};
    const raw=JSON.stringify(source);
    const packed=JSON.parse(encodeSiteShard(raw,'plan'));
    expect(packed).toStrictEqual({
      schema:'record-table-strings-1',strings:['中外合作办学','~0','~'],
      keys:[['name','label','value','extra'],['label','value']],
      rows:[[0,'~0','~1',0,[1,'~0']],[0,'~0','~2',false,{k:'~2'}],[1,'~0',null]],
    });
    expect(JSON.stringify(decodeTable(packed))).toBe(raw);
  });
  it('投档表内不同来源的长文本只引用当前表的字典',()=>{
    for(const text of ['甲校招生计划和投档记录','乙校招生计划和投档记录']){
      const raw=JSON.stringify({records:Array.from({length:100},(_,i)=>({title:text,n:i}))});
      const wire=encodeSiteShard(raw,'admission');
      expect(Buffer.byteLength(wire)).toBeLessThan(Buffer.byteLength(raw)/2);
      const packed=JSON.parse(wire);
      expect(packed.strings).toEqual([text]);
      expect(JSON.stringify(decodeTable(packed))).toBe(raw);
    }
  });
  it('旧表中的 ~0 按原值读取，不能按新格式解释',()=>{
    const table={schema:'record-table-1',keys:[['a']],rows:[[0,'~0']]};
    expect(decodeTable(table)).toEqual({records:[{a:'~0'}]});
  });
  it('拒绝缺失、越界、重复及混淆的字典或引用',()=>{
    const row={schema:'record-table-strings-1',keys:[['a']],rows:[[0,'~0']],strings:['物理']};
    expect(decodeTable(row)).toEqual({records:[{a:'物理'}]});
    for(const strings of [null,undefined,{},[],[1],['重复','重复']])
      expect(()=>decodeTable({...row,strings})).toThrow();
    for(const marker of ['~','~-1','~1','~00','~1.5','~0x0','~9007199254740993','~0\n'])
      expect(()=>decodeTable({...row,rows:[[0,marker]]})).toThrow();
    for(const patch of [{rows:[[0]]},{keys:[['__proto__']]},{rows:[[-1,'~0']]},{rows:[[0,'~0',3]]}])
      expect(()=>decodeTable({...row,...patch})).toThrow();
  });
});
