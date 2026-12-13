type PackedTable={schema:'record-table-1';keys:string[][];rows:unknown[][]};
function record(value:unknown):value is Record<string,unknown>{
  return typeof value==='object'&&value!==null&&!Array.isArray(value);
}
export function encodeTable(input:unknown):PackedTable{
  if(!record(input)||Object.keys(input).length!==1||!Array.isArray(input.records))throw Error('Expected a records shard');
  const keys:string[][]=[],indices=new Map<string,number>();
  const rows=input.records.map(item=>{
    if(!record(item))throw Error('Expected a data row');
    const names=Object.keys(item);
    const signature=JSON.stringify(names);
    let index=indices.get(signature);
    if(index===undefined){
      index=keys.length;
      keys.push(names);
      indices.set(signature,index);
    }
    return [index,...Object.values(item)];
  });
  return {schema:'record-table-1',keys,rows};
}

// The manifest and the standard publication stay readable during cache turnover.
export function decodeTable(input:unknown):unknown{
  if(!record(input)||!Object.hasOwn(input,'schema'))return input;
  const {keys,rows,schema}=input;
  if(schema!=='record-table-1'||!Array.isArray(keys)||!Array.isArray(rows))throw Error('招生资料版本无效');
  for(const names of keys){
    if(!Array.isArray(names)||new Set(names).size!==names.length||
       names.some(n=>typeof n!=='string'||n==='__proto__'))throw Error('招生表头无效');
  }
  return {records:rows.map(row=>{
    if(!Array.isArray(row)||!Number.isSafeInteger(row[0]))throw Error('招生表格行号无效');
    const names:string[]|undefined=keys[row[0]];
    if(!names||row.length!==names.length+1)throw Error('招生表格列数无效');
    return Object.fromEntries(names.map((n,i)=>[n,row[i+1]]));
  })};
}
